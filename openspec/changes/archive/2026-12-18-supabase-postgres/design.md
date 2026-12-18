## Context

See `proposal.md` for motivation and scope.

All persistence in `api/` lives behind `*store.Store` in `api/internal/store/`:
- `sqlite.go` — connection setup, schema DDL (6 tables: `postcards`, `rsvps`, `fonts`, `sticker_packs`, `stickers`, `theme_worlds`), postcard & RSVP CRUD
- `catalog.go` — fonts, sticker packs, stickers, theme worlds CRUD, and starter catalog seeding
- `models.go` — domain structs, sentinel errors (`ErrNotFound`, `ErrConflict`), slug/token generators, RSVP summarization (driver-agnostic, unchanged)

`api/cmd/server/main.go` opens `*store.Store` via `store.Open(ctx, dbURL)` and injects it into `httpapi.NewRouter`. Three test suites (`sqlite_test.go`, `catalog_test.go`, `http/router_test.go`) currently call `store.Open(ctx, ":memory:")`.

## Goals / Non-Goals

**Goals:**
- Replace SQLite (`modernc.org/sqlite`) completely with Supabase PostgreSQL using `github.com/jackc/pgx/v5` (`pgx/v5/stdlib`).
- Keep the exported `*store.Store` method signatures unchanged so `api/internal/http/` handlers require zero business-logic edits.
- Work seamlessly with both Supabase's **Supavisor Transaction Pooler (`:6543`)** and **Session Pooler / Direct (`:5432`)** connections.
- Lock down all 6 tables with `ENABLE ROW LEVEL SECURITY` (default-deny for PostgREST `anon`/`authenticated` roles).
- Provide clean, isolated Postgres test execution via temporary schemas (`TEST_DATABASE_URL`).

**Non-Goals:**
- Introducing an ORM, query builder, or external migration CLI tool (startup DDL stays simple and idempotent in Go for these 6 tables).
- Maintaining dual SQLite/Postgres support or offline SQLite test doubles (per the pure-Supabase decision).
- Migrating existing SQLite data files (none in production).
- Changing Clerk authentication or Supabase Storage (`supabase-storage` is already complete).

## Decisions

### 1. Driver: `github.com/jackc/pgx/v5/stdlib` via `database/sql`
- **Decision:** Register `pgx/v5/stdlib` (`"pgx"`) and keep `*sql.DB` inside `*store.Store`, configuring `pgx.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol` via `stdlib.OpenDB(*connConfig)`.
- **Rationale:**
  - Keeps minimal diff across `postgres.go` and `catalog.go` (`QueryRowContext`, `QueryContext`, `ExecContext`, `sql.ErrNoRows` stay familiar).
  - `QueryExecModeSimpleProtocol` prevents prepared-statement cache collisions on Supabase's **Supavisor Transaction Pooler (`:6543`)**, while also working identically on Session Pooler (`:5432`) and local Supabase/Docker Postgres.
  - Pool settings tuned for free-tier Supabase: `SetMaxOpenConns(10)`, `SetMaxIdleConns(5)`, `SetConnMaxLifetime(30 * time.Minute)`, `SetConnMaxIdleTime(5 * time.Minute)`, plus startup `PingContext` with a bounded timeout.
- **Alternative considered:** Native `pgxpool.Pool`. Slightly faster at very high concurrency, but unnecessary for this workload and would require rewriting every scan/error check in `catalog.go`.

### 2. Schema & SQL Dialect Translation
- **Decision:**
  - Keep `TEXT` for JSON columns (`theme_json`, `content_json`, `google_weights_json`, `config_json`) and RFC3339Nano timestamps (`created_at`, `updated_at`) for zero-friction compatibility with existing Go scan/parse logic and deterministic `ORDER BY created_at DESC` sorting.
  - Change `REAL` on `stickers.default_scale` and `stickers.default_tilt_deg` to `DOUBLE PRECISION` (Postgres `REAL` is 32-bit float4; `DOUBLE PRECISION` matches Go `float64`).
  - Replace all `?` placeholders with positional `$1, $2, ...`.
  - Replace `INSERT OR IGNORE` in `seedDefaultCatalog` with `INSERT ... ON CONFLICT DO NOTHING`.
  - Remove SQLite `PRAGMA` calls and `migratePostcardOwnerColumn` (since `owner_user_id` and `idx_postcards_owner_user_id` are part of the base `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS` DDL).
  - Execute each DDL statement (tables, indexes, `ALTER TABLE <t> ENABLE ROW LEVEL SECURITY`) in an ordered slice for clear error attribution.
  - Replace string-matching `isUniqueConstraintErr` with `errors.As(err, &pgErr)` checking `pgErr.Code == "23505"` (`pgconn.PgError`).

### 3. Startup Validation (`DATABASE_URL`)
- **Decision:** `store.Open(ctx, dsn)` trims `dsn`, requires non-empty `postgres://` or `postgresql://` scheme, parses via `pgx.ParseConfig(dsn)`, pings the database, runs schema DDL + RLS enablement, and seeds the default catalog. `main.go` no longer defaults `DATABASE_URL` to `./data/postcards.db`.
- **Rationale:** Fails fast on misconfiguration instead of silently creating a local file or connecting to an unintended target.

### 4. Schema-Isolated Test Helper (`OpenTest`)
- **Decision:** Export a test helper `store.OpenTest(t *testing.T)` (in `api/internal/store/testing.go`) used by `postgres_test.go`, `catalog_test.go`, and `http/router_test.go`:
  - Reads `TEST_DATABASE_URL` (defaulting to local Supabase Postgres `postgres://postgres:postgres@127.0.0.1:54322/postgres?sslmode=disable` if unset).
  - Generates a unique schema name `test_<hex>` and runs `CREATE SCHEMA <name>`.
  - Opens a `*Store` pinned to that schema via `search_path=<name>` (appended cleanly to the `pgx.ConnConfig.RuntimeParams["search_path"]` so all pooled connections use the test schema!).
  - Registers `t.Cleanup` to close the store and run `DROP SCHEMA IF EXISTS <name> CASCADE`.
- **Rationale:** Every test (including `go test -race ./...` across packages) gets a clean, isolated database without needing separate databases or manual truncation, and `RuntimeParams["search_path"]` ensures every connection in the pool sees the same isolated schema.

## Risks / Trade-offs

- **`go test ./...` requires a running Postgres instance** → Mitigation: Document single-command local setup via `supabase start` or `docker run postgres:16` in `docs/setup.md` and `docs/testing.md`, and emit a clear error message in `OpenTest` pointing to `TEST_DATABASE_URL` if Postgres is unreachable.
- **Supabase free-tier connection limits & 7-day auto-pause** → Mitigation: Cap `MaxOpenConns(10)`, support Supavisor Transaction Pooler (`:6543`) via `QueryExecModeSimpleProtocol`, and document connection string selection in `docs/setup.md` and `docs/production.md`.
- **PostgREST Data API exposure of sensitive tables** → Mitigation: Enable `ROW LEVEL SECURITY` on all 6 tables automatically during schema initialization with zero public/anon policies, and verify `rowsecurity = true` in `postgres_test.go`.

## Migration Plan

1. Provision a Supabase project (or reuse the project from `supabase-storage`).
2. Copy the Supabase **Transaction Pooler** (`:6543`) or **Session Pooler** (`:5432`) connection string into `DATABASE_URL` on the API host (ensuring `sslmode=require`).
3. Remove persistent-disk volume requirements from the Go API deployment (the API is now stateless!).
4. Deploy the updated Go API; verify startup logs confirm database connection and `GET /api/v1/catalog` returns the seeded starter Theme Worlds and Fonts.
5. Verify in Supabase Dashboard → **Database** → **Tables** that all 6 tables exist with **RLS enabled**.
