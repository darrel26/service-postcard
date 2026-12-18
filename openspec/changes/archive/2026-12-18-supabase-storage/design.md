## Context

See `proposal.md` for motivation and scope.

In the Go API (`api/`), all media persistence flows through the single-method `media.ObjectStore` interface in `api/internal/media/storage.go`:

```go
type ObjectStore interface {
    Put(ctx context.Context, key string, data []byte, contentType string) (string, error)
}
```

Four handlers call `s.mediaStore.Put(...)`:
- `handleUpload` (`api/internal/http/router.go`) — postcard photos (`image/jpeg`, `image/png`, `image/webp`)
- `handleAdminUploadImage` (`api/internal/http/catalog.go`) — stickers and textures (`image/jpeg`, `image/png`, `image/webp`)
- `handleAdminUploadFont` (`api/internal/http/catalog.go`) — custom fonts (`font/woff2`)
- `handleAdminUploadAudio` (`api/internal/http/catalog.go`) — theme audio (`audio/mpeg`, `audio/ogg`, `audio/mp4`)

`api/cmd/server/main.go` selects between the cloud store and `LocalDiskStore`. The Next.js frontend (`web/`) renders returned URLs agnostically (`images: { unoptimized: true }`).

## Goals / Non-Goals

**Goals:**
- Replace `R2Store` with `SupabaseStore` behind the existing `media.ObjectStore` interface with zero changes to upload handlers or frontend code.
- Remove all `aws-sdk-go-v2` dependencies from `api/go.mod` / `api/go.sum`.
- Keep local development zero-config via `LocalDiskStore` when Supabase Storage env vars are unset, while failing fast on partial/invalid configuration.
- Preserve all security invariants from `secure-media-upload` (UUID keys, explicit `Content-Type`, immutable `Cache-Control`, `X-Content-Type-Options: nosniff`, isolated media origin, server-only writes).

**Non-Goals:**
- Migrating SQLite to Supabase Postgres (deferred to sequential Change 2: `supabase-postgres`).
- Replacing Clerk authentication (Clerk is intentionally kept).
- Migrating existing R2 objects (none exist in production).
- Supporting client-side direct uploads to Supabase Storage (all uploads continue to pass through Go API sanitization).

## Decisions

### 1. Native Supabase Storage REST API (`net/http`) over S3-Compatible Protocol
- **Decision:** Implement `SupabaseStore` directly against `POST {SUPABASE_URL}/storage/v1/object/{bucket}/{key}` using Go's stdlib `net/http`.
- **Rationale:** Removes 18 `github.com/aws/aws-sdk-go-v2/*` packages, uses the standard Supabase project URL and secret/service-role key (no separate S3 access keys or region config), and derives the public object URL automatically as `{SUPABASE_URL}/storage/v1/object/public/{bucket}/{key}`.
- **Alternative considered:** Reusing `aws-sdk-go-v2/service/s3` against Supabase's S3-compatible endpoint (`*.storage.supabase.co/storage/v1/s3`). Rejected because we are committing exclusively to Supabase and the AWS SDK adds substantial dependency weight for a single `Put` operation.

### 2. Environment Variable Contract & Fail-Fast Startup
- **Decision:** Use:
  - `SUPABASE_URL` — Supabase project base URL (e.g. `https://<project-ref>.supabase.co`)
  - `SUPABASE_SECRET_KEY` — Supabase secret API key (`sb_secret_...`) or legacy `service_role` JWT, used server-side only
  - `SUPABASE_STORAGE_BUCKET` — bucket name (defaults to `service-postcard-media`)
  - `SUPABASE_PUBLIC_BASE_URL` — optional override for custom domains/CDNs; defaults to `{SUPABASE_URL}/storage/v1/object/public/{bucket}`
- **Startup behavior:**
  - Both `SUPABASE_URL` and `SUPABASE_SECRET_KEY` set → initialize `SupabaseStore`.
  - Neither set → fall back to `LocalDiskStore` (preserving zero-config local dev).
  - Only one set → fail fast at startup so production misconfiguration never silently writes to ephemeral local disk.
- **Rationale:** Matches the naming that sequential Change 2 (`supabase-postgres`) can share (`SUPABASE_*`), while preventing silent fallback bugs.

### 3. Request Headers, Security & Error Handling
- **Decision:**
  - Send `Authorization: Bearer <key>` and `apikey: <key>` (compatible with both legacy `service_role` JWTs and new `sb_secret_*` keys).
  - Send `Content-Type: <sanitized contentType>`, `Cache-Control: public, max-age=31536000, immutable`, and `x-upsert: false` (UUID keys are unique).
  - Validate and clean the object key (reject empty keys or `..` traversal) and URL-escape each path segment when building the request and public URLs.
  - Use a dedicated `*http.Client` with a 30s timeout (injectable in `SupabaseConfig` for `httptest` unit tests).
  - Treat any non-2xx response as an error, reading at most 4 KB of the error response body for diagnostic context without leaking secrets.
- **Bucket security:** The Supabase bucket is configured as **public** for `GET` (so `/storage/v1/object/public/...` serves assets with `X-Content-Type-Options: nosniff` and `Access-Control-Allow-Origin: *`, which is also required for cross-origin `@font-face` `.woff2` loading) with **no public/anon `INSERT`/`UPDATE`/`DELETE` RLS policies** so only the Go API can write.

## Risks / Trade-offs

- **Supabase free-tier limits (1 GB storage, 5 GB egress/month, 7-day inactivity pause)** → Mitigation: Send immutable `Cache-Control` headers so repeat views hit CDN cache; document free-tier caveats in `docs/production.md` and `docs/setup.md`.
- **Bucket MIME allowlist rejecting `.woff2` or audio uploads** → Mitigation: Document all 7 required MIME types (`image/jpeg`, `image/png`, `image/webp`, `font/woff2`, `audio/mpeg`, `audio/ogg`, `audio/mp4`) in `docs/setup.md`.
- **Breaking env var removal (`R2_*`)** → Mitigation: No existing production R2 data to migrate; update `api/.env.example`, `docs/setup.md`, `docs/production.md`, and `docs/development.md` in the same change.

## Migration Plan

1. Create a public Supabase Storage bucket (default name `service-postcard-media`) with no public write RLS policies and allowed MIME types covering images, `.woff2`, and audio (or unrestricted since the Go API enforces magic-byte validation).
2. Configure `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and optionally `SUPABASE_STORAGE_BUCKET` / `SUPABASE_PUBLIC_BASE_URL` in the API deployment environment; remove legacy `R2_*` variables.
3. Deploy the updated Go API and verify startup logs report `configured Supabase Storage media store`.
4. Smoke-test photo upload (`/create`), custom `.woff2` font upload (`/admin`), audio upload (`/admin`), and public postcard reveal (`/p/<slug>`).
