# database-persistence Specification

## Purpose

Persists postcards, RSVPs, and admin catalog resources (fonts, sticker packs, stickers, and theme worlds) in Supabase PostgreSQL with idempotent startup schema initialization, Supavisor connection pooler compatibility, and default-deny Row-Level Security.

## Requirements

### Requirement: Required PostgreSQL Connection Configuration
The API server SHALL require `DATABASE_URL` to be a valid PostgreSQL connection URL (`postgres://` or `postgresql://`) at startup and SHALL fail fast with a clear error when it is missing, malformed, or unreachable.

#### Scenario: Startup fails when DATABASE_URL is missing
- **WHEN** the API server starts with `DATABASE_URL` unset or empty
- **THEN** the server logs a configuration error and exits with a non-zero status without creating any local database file

#### Scenario: Startup connects successfully with a valid Supabase PostgreSQL URL
- **WHEN** the API server starts with a reachable `DATABASE_URL` (direct or Supavisor pooler connection string)
- **THEN** the server verifies connectivity, runs idempotent schema initialization and starter catalog seeding, and begins serving requests

### Requirement: Idempotent Schema Initialization and Starter Catalog Seeding
On startup, the persistence layer SHALL idempotently create all six relational tables (`postcards`, `rsvps`, `fonts`, `sticker_packs`, `stickers`, `theme_worlds`), their indexes, and foreign-key cascades, SHALL idempotently ensure the `postcards` table includes the Living Photo columns (`video_url`, `video_download_url`, and `living_photo_mode` with a check constraint allowing `''`, `'video'`, or `'fallback'`), and SHALL seed default fonts and starter theme worlds without overwriting existing rows or failing on repeated startups.

#### Scenario: Fresh database receives schema and starter catalog
- **WHEN** the store opens against an empty PostgreSQL schema
- **THEN** all six tables (including Living Photo columns on `postcards`) and indexes are created and the default fonts and starter theme worlds are seeded

#### Scenario: Existing database upgrades idempotently without data loss
- **WHEN** the store opens against an existing PostgreSQL schema whose `postcards` table predates Living Photo columns
- **THEN** schema initialization adds `video_url`, `video_download_url`, and `living_photo_mode` with empty-string defaults without errors and preserves all existing postcards and catalog rows

#### Scenario: Repeated startup preserves existing records
- **WHEN** the store opens against a PostgreSQL schema that already contains postcards (with or without Living Photo URLs) and customized catalog rows
- **THEN** schema initialization and seeding succeed without errors and existing records remain intact

### Requirement: Default-Deny Row-Level Security on All Tables
Schema initialization SHALL enable PostgreSQL Row-Level Security (`ENABLE ROW LEVEL SECURITY`) on all six tables without granting public or anonymous PostgREST access policies, ensuring only the API server's database role can read or mutate sensitive columns such as `postcards.host_token_hash` and guest `rsvps`.

#### Scenario: RLS is enabled on all application tables after initialization
- **WHEN** schema initialization completes
- **THEN** PostgreSQL catalog metadata reports Row-Level Security enabled (`rowsecurity = true`) for `postcards`, `rsvps`, `fonts`, `sticker_packs`, `stickers`, and `theme_worlds`

### Requirement: PostgreSQL Unique Constraint Conflict Mapping
When creating or updating catalog resources whose unique `slug` collides with an existing record, the persistence layer SHALL detect PostgreSQL unique-violation errors (`SQLSTATE 23505`) and return the domain conflict error so HTTP handlers respond with `409 Conflict`.

#### Scenario: Duplicate catalog slug returns conflict error
- **WHEN** an admin creates a font, sticker pack, or theme world with a `slug` that already exists
- **THEN** the persistence layer returns `ErrConflict` and the API responds with `409 Conflict`

### Requirement: Schema-Isolated PostgreSQL Test Harness
Automated backend tests SHALL execute against a real PostgreSQL instance configured via `TEST_DATABASE_URL` (defaulting to local Supabase PostgreSQL when unset) using an isolated temporary schema per test that is dropped on cleanup.

#### Scenario: Concurrent test suites run without cross-test interference
- **WHEN** backend store and HTTP tests run against PostgreSQL via the test helper
- **THEN** each test initializes and operates within its own unique schema and drops that schema automatically when the test finishes
