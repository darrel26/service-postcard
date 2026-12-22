# Testing & Verification Guide

Automated test suites, `Makefile` verification commands, and manual RBAC, E2E, and upload security checklists for `service-postcard`.

## 1. Quick Verification via Makefile

Run the full automated suite (Go tests, Bun tests, `go vet`, ESLint, and both production builds) from the repository root:

```bash
make verify
```

Or run individual stages:

```bash
make test   # go test ./... && bun test
make lint   # go vet ./... && bun run lint
make build  # go build ./cmd/server && bun run build
```

## 2. Automated Backend Tests (`backend/`)

Go backend tests run against a real PostgreSQL instance configured via `TEST_DATABASE_URL` (defaulting to local Supabase Postgres at `postgres://postgres:postgres@127.0.0.1:54322/postgres?sslmode=disable`), using an isolated temporary schema per test that is dropped automatically on cleanup. No external Clerk or Supabase Storage services are required.

```bash
# Start local Postgres if not already running (or use `supabase start`)
docker run --name postcard-pg -e POSTGRES_PASSWORD=postgres -p 54322:5432 -d postgres:16

cd api
go test ./...

# With race detector (requires a C compiler / CGO_ENABLED=1)
go test -race -v ./...
```

| Package | Coverage |
| --- | --- |
| `internal/store` | PostgreSQL schema initialization & RLS verification (`rowsecurity = true`), starter theme/font seeding, postcard CRUD, RSVP summaries, SHA-256 legacy host tokens, catalog CRUD, SQLSTATE `23505` conflict mapping |
| `internal/media` | 5 MB image cap, JPEG/PNG/WebP magic-byte checks, alpha preservation for PNG/WebP, SVG/HTML/PDF/GIF rejection, 4096px bomb guard, EXIF stripping, `.woff2` (2 MB) and `MP3/OGG/M4A` (5 MB) validation |
| `internal/http` | `router.go` endpoints, Clerk JWKS verification & role extraction (`401`/`403`), `personal` & `group` modes, hybrid owner/admin/legacy-token management auth, Spotify URL validation, admin catalog CRUD, `429` upload rate limiting |

## 3. Automated Frontend Tests & Checks (`frontend/`)

Frontend tests run with Bun (`happy-dom` + `@testing-library/react`).

```bash
cd web
bun test          # theme snapshot normalization (themes.test.ts) + 3D flip & reduced-motion fallback (FlippablePostcard.test.tsx)
bun run lint      # Next.js ESLint checks
bun run build     # TypeScript + production Next.js build verification
```

## 4. Manual End-to-End, RBAC & Security Verification

Start the stack locally with `make dev` (see [Local Development Guide](./development.md)), then verify:

### A. RBAC & Authentication
- [ ] **Anonymous redirect:** In an incognito window, visiting `/create`, `/dashboard`, or `/admin` redirects to `/sign-in`.
- [ ] **Anonymous public access:** Opening `/p/<slug>` and submitting an RSVP succeeds without signing in.
- [ ] **Partyholder denied admin (`403`):** A signed-in non-admin user visiting `/admin` receives `403 Forbidden`, and calling `GET /api/v1/admin/themes` with their bearer token returns `403`.
- [ ] **Owner / admin / legacy manage auth:** The creator and an admin can view `/manage/<slug>` while signed in; another partyholder without `?token=` is denied; a legacy `/manage/<slug>?token=<hostToken>` link works while a tampered token fails with `401`.

### B. Upload Security (Authenticated Partyholder & Admin)
Acquire a valid bearer token (`TOKEN`) from an active Clerk session (or test via the studio/`/admin` UI):

- [ ] **Disguised SVG rejected (`415`):**
  ```bash
  printf '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>' > /tmp/fake.png
  curl -i -H "Authorization: Bearer $TOKEN" -F "file=@/tmp/fake.png;type=image/png" http://localhost:8080/api/v1/uploads
  # Expect: HTTP 415 Unsupported Media Type
  rm -f /tmp/fake.png
  ```
- [ ] **Oversized image rejected (`413`):**
  ```bash
  dd if=/dev/zero of=/tmp/big.jpg bs=1048576 count=6 2>/dev/null
  curl -i -H "Authorization: Bearer $TOKEN" -F "file=@/tmp/big.jpg" http://localhost:8080/api/v1/uploads
  # Expect: HTTP 413 Request Entity Too Large
  rm -f /tmp/big.jpg
  ```
- [ ] **EXIF stripped & alpha preserved:** Upload a GPS-tagged JPEG photo (verify `exiftool` shows zero EXIF tags on the stored URL) and a transparent PNG sticker in `/admin` (verify transparency is preserved).
- [ ] **Disguised font/audio rejected (`415`):** Submitting an HTML/text payload renamed to `.woff2` or `.mp3` to `/api/v1/admin/uploads/font` or `/api/v1/admin/uploads/audio` returns `415 Unsupported Media Type`.
- [ ] **Rate limiting (`429`):** Exceeding `UPLOAD_RATE_LIMIT_PER_MIN` (default `10`) on `POST /api/v1/uploads` within 1 minute returns `429 Too Many Requests`.

### C. Full User, Admin & Accessibility Flow
- [ ] **Backoffice live sync:** In `/admin`, publish a new Font, Sticker Pack, or Theme World and confirm it appears immediately in `/create` without restarting or redeploying.
- [ ] **Studio & both-sides stickers:** In `/create`, pick a Theme World, place stickers on both front and back faces (verify 12-sticker cap), and publish in both `personal` and `group` modes.
- [ ] **Reveal, 3D flip & audio:** Open `/p/<slug>`, tap the wax seal (confirm uploaded audio starts with mute toggle, or Spotify embed renders), flip to the back face (verify no front-face bleed-through and back stickers render cleanly), and submit an RSVP.
- [ ] **Reduced motion:** Enable `prefers-reduced-motion: reduce` in OS/DevTools, reload `/p/<slug>`, and verify opacity crossfades replace 3D flips and ambient particle effects do not animate.
