## 1. Supabase Storage Implementation

- [x] 1.1 Replace `R2Config` and `R2Store` in `api/internal/media/storage.go` with `SupabaseConfig` and `SupabaseStore` implementing `media.ObjectStore` via stdlib `net/http` (`POST {SUPABASE_URL}/storage/v1/object/{bucket}/{key}`)
- [x] 1.2 Validate `SupabaseConfig` (require `ProjectURL`, `SecretKey`, `BucketName`, valid `http(s)` URL; default `PublicBaseURL` to `{ProjectURL}/storage/v1/object/public/{bucket}`; default `*http.Client` timeout to 30s)
- [x] 1.3 In `SupabaseStore.Put`, sanitize/validate object key (reject empty or `..` segments), URL-escape path segments, send `Authorization: Bearer`, `apikey`, `Content-Type`, `Cache-Control: public, max-age=31536000, immutable`, and `x-upsert: false`, and handle non-2xx responses with a bounded (4 KB) error body read
- [x] 1.4 Update `api/cmd/server/main.go` to wire `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET` (default `service-postcard-media`), and `SUPABASE_PUBLIC_BASE_URL`, failing fast on partial config and falling back to `LocalDiskStore` only when both `SUPABASE_URL` and `SUPABASE_SECRET_KEY` are unset

## 2. Dependencies & Unit Tests

- [x] 2.1 Run `go mod tidy` in `api/` to remove all `github.com/aws/aws-sdk-go-v2/*` dependencies from `api/go.mod` and `api/go.sum`
- [x] 2.2 Add `api/internal/media/storage_test.go` covering `NewSupabaseStore` validation, `Put` request path/headers/body via `httptest.Server`, default and custom `PublicBaseURL` return values, key traversal rejection, and non-2xx error handling
- [x] 2.3 Run `go test ./...` and `go build ./cmd/server` in `api/` to verify all media, store, and HTTP tests pass with zero AWS SDK dependencies

## 3. Configuration, Specs & Documentation

- [x] 3.1 Update `api/.env.example` to replace `R2_*` variables with `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET`, and optional `SUPABASE_PUBLIC_BASE_URL`
- [x] 3.2 Update `openspec/config.yaml` storage context from Cloudflare R2 to Supabase Storage
- [x] 3.3 Update `README.md`, `docs/setup.md`, `docs/production.md`, `docs/development.md`, `docs/testing.md`, and `docs/admin-guide.md` to document Supabase Storage setup (public bucket, server-only writes with no anon write RLS, 7 allowed MIME types, free-tier caveats) and remove Cloudflare R2 instructions
