## Why

This is Change 2 of 2 in consolidating `service-postcard`'s backend infrastructure onto Supabase (following `supabase-storage`, while keeping Clerk for authentication). Replacing local SQLite (`modernc.org/sqlite`) with Supabase Postgres removes the single-instance persistent-disk limitation, eliminates manual `sqlite3` backups, and unifies database and media storage under a single Supabase project with no existing SQLite data requiring migration.

## What Changes

- **BREAKING**: Remove `modernc.org/sqlite` and all SQLite-specific code (`PRAGMA`s, file-path DB creation, `:memory:` mode, `INSERT OR IGNORE`) from `api/internal/store/`.
- **BREAKING**: Require `DATABASE_URL` to be a valid PostgreSQL connection string (`postgres://` or `postgresql://`) at startup; fail fast when missing or invalid instead of defaulting to `./data/postcards.db`.
- Replace `api/internal/store/sqlite.go` with `api/internal/store/postgres.go` using `github.com/jackc/pgx/v5` (`pgx/v5/stdlib`), converting all queries in `postgres.go` and `catalog.go` to PostgreSQL syntax (`$1..$N` placeholders, `DOUBLE PRECISION`, `ON CONFLICT DO NOTHING`, SQLSTATE `23505` conflict detection) and Supavisor-compatible connection pooling (`simple_protocol` mode).
- Enable PostgreSQL Row-Level Security (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`) with no public/anon policies on all 6 tables (`postcards`, `rsvps`, `fonts`, `sticker_packs`, `stickers`, `theme_worlds`) during schema initialization so Supabase's PostgREST Data API cannot expose `postcards.host_token_hash`, `rsvps`, or catalog tables.
- Update backend tests (`api/internal/store/postgres_test.go`, `catalog_test.go`, `api/internal/http/router_test.go`) to use a schema-isolated Postgres test helper (`TEST_DATABASE_URL`, compatible with local Supabase CLI `supabase start` or Docker Postgres).
- Update `api/go.mod`, `api/go.sum`, `api/.env.example`, `Makefile`, `openspec/config.yaml`, `README.md`, and `docs/` (`setup.md`, `development.md`, `testing.md`, `production.md`) to reflect Supabase Postgres and remove SQLite setup/backup instructions.
- **Out of scope**: Clerk authentication remains unchanged. No data migration from existing SQLite files is required.

## Capabilities

### New Capabilities

- `database-persistence`: PostgreSQL persistence layer on Supabase with required `DATABASE_URL` validation, idempotent schema initialization and starter catalog seeding, Supavisor pooler compatibility, SQLSTATE conflict handling, and default-deny RLS on all tables.

### Modified Capabilities

_(none)_

## Impact

- **Backend (`api/`)**: `internal/store/postgres.go` (replaces `sqlite.go`), `internal/store/catalog.go`, `internal/store/postgres_test.go` (replaces `sqlite_test.go`), `internal/store/catalog_test.go`, `internal/http/router_test.go`, `cmd/server/main.go`, `go.mod`, `go.sum`, `.env.example`.
- **Frontend (`web/`)**: No code changes required.
- **Dev & CI Workflow**: `Makefile` (`clean-data`, test/dev docs) and `go test ./...` now require a local Postgres instance (via `supabase start` or Docker Postgres) configured via `TEST_DATABASE_URL`.
- **Docs & Config**: `openspec/config.yaml`, `README.md`, `docs/setup.md`, `docs/development.md`, `docs/testing.md`, `docs/production.md`.
