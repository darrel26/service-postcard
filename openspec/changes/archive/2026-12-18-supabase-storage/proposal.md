## Why

We are consolidating `service-postcard`'s backend infrastructure onto Supabase (while keeping Clerk for authentication) in two sequential changes. Replacing Cloudflare R2 with Supabase Storage first removes a separate cloud vendor and eliminates 18 `aws-sdk-go-v2` packages from the Go API in favor of a lightweight `net/http` client against Supabase Storage's native REST API, with no existing R2 media requiring data migration.

## What Changes

- **BREAKING**: Remove `R2Store`, `R2Config`, and all `R2_*` environment variables (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_BASE_URL`).
- Add `SupabaseStore` and `SupabaseConfig` implementing `media.ObjectStore` using Go's stdlib `net/http` client against the Supabase Storage REST API (`POST {SUPABASE_URL}/storage/v1/object/{bucket}/{key}`).
- Configure `api/cmd/server/main.go` to initialize `SupabaseStore` from `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET` (default `service-postcard-media`), and optional `SUPABASE_PUBLIC_BASE_URL`, falling back to `LocalDiskStore` when Supabase Storage credentials are unset.
- Add unit tests for `SupabaseStore` covering upload requests, headers (`Authorization`, `apikey`, `Content-Type`, `Cache-Control`, `x-upsert`), public URL construction, custom public base URL override, and error handling.
- Remove all `github.com/aws/aws-sdk-go-v2/*` dependencies from `api/go.mod` and `api/go.sum`.
- Update `api/.env.example`, `openspec/config.yaml`, `README.md`, and `docs/` (`setup.md`, `production.md`, `development.md`, `testing.md`, `admin-guide.md`) to document Supabase Storage setup (public bucket, server-only writes, allowed MIME types) instead of Cloudflare R2.
- **Out of scope** (handled in sequential Change 2): Migrating SQLite to Supabase Postgres. Clerk authentication remains unchanged.

## Capabilities

### New Capabilities

_(none)_

### Modified Capabilities

- `secure-media-upload`: Replace Cloudflare R2 storage requirement with Supabase Storage, preserving random UUID keys, explicit `Content-Type` and immutable `Cache-Control` headers, `X-Content-Type-Options: nosniff` delivery, and isolated media origin URLs.

## Impact

- **Backend (`api/`)**: `internal/media/storage.go`, new `internal/media/storage_test.go`, `cmd/server/main.go`, `go.mod`, `go.sum`, `.env.example`. All four upload call sites (`router.go` and `catalog.go`) remain unchanged because they depend only on `media.ObjectStore`.
- **Frontend (`web/`)**: No code changes required (`next.config.ts` uses `images: { unoptimized: true }` and renders returned URLs agnostically).
- **Docs & Config**: `openspec/config.yaml`, `README.md`, `docs/setup.md`, `docs/production.md`, `docs/development.md`, `docs/testing.md`, `docs/admin-guide.md`.
- **Operations**: Production deployments must configure a public Supabase Storage bucket with no anonymous/public write RLS policies and supply `SUPABASE_URL` + `SUPABASE_SECRET_KEY` (service role or secret API key) to the Go API.
