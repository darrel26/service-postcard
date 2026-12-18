## 1. PostgreSQL Store Implementation

- [x] 1.1 Add `github.com/jackc/pgx/v5` and remove `modernc.org/sqlite` from `api/go.mod` / `api/go.sum`
- [x] 1.2 Replace `api/internal/store/sqlite.go` with `api/internal/store/postgres.go`: validate `postgres://` / `postgresql://` `DATABASE_URL`, open via `pgx/v5/stdlib` with `QueryExecModeSimpleProtocol` and bounded pool settings, ping on startup, execute idempotent DDL for all 6 tables + indexes + `ENABLE ROW LEVEL SECURITY` on all 6 tables, and convert postcard/RSVP queries to `$1..$N` placeholders
- [x] 1.3 Update `api/internal/store/catalog.go` to use PostgreSQL `$1..$N` placeholders, `ON CONFLICT DO NOTHING` in `seedDefaultCatalog`, and `pgconn.PgError` SQLSTATE `23505` detection in `isUniqueConstraintErr`
- [x] 1.4 Update `api/cmd/server/main.go` to require `DATABASE_URL` (removing the `./data/postcards.db` fallback) and fail fast with a clear error when unset or invalid

## 2. Schema-Isolated Test Harness & Verification

- [x] 2.1 Add `api/internal/store/testing.go` with `OpenTest(t *testing.T)` using `TEST_DATABASE_URL` (defaulting to local Supabase Postgres `postgres://postgres:postgres@127.0.0.1:54322/postgres?sslmode=disable`), isolated `test_<hex>` schema via `search_path`, and `DROP SCHEMA ... CASCADE` cleanup
- [x] 2.2 Replace `api/internal/store/sqlite_test.go` with `api/internal/store/postgres_test.go` (using `OpenTest`, plus tests for `DATABASE_URL` validation, idempotent re-open, and `pg_tables.rowsecurity = true` on all 6 tables)
- [x] 2.3 Update `api/internal/store/catalog_test.go` and `api/internal/http/router_test.go` to use `store.OpenTest(t)` instead of `store.Open(ctx, ":memory:")`
- [x] 2.4 Run `go vet ./...`, `go build ./cmd/server`, and `go test -race ./...` in `api/` (against a running local Postgres instance) to verify all store, media, and HTTP tests pass

## 3. Configuration, Makefile & Documentation

- [x] 3.1 Update `api/.env.example` to document PostgreSQL `DATABASE_URL` (local Supabase / Docker Postgres and Supabase Supavisor pooler examples) and `TEST_DATABASE_URL`
- [x] 3.2 Update `Makefile` (`clean-data` description) and `openspec/config.yaml` storage context to reflect Supabase Storage + Supabase Postgres
- [x] 3.3 Update `README.md`, `docs/setup.md`, `docs/development.md`, `docs/testing.md`, and `docs/production.md` to document Supabase Postgres setup (Supavisor pooler, RLS verification, local `supabase start` / Docker Postgres for dev & tests) and remove SQLite setup and single-instance persistent-disk caveats
