# Design

## Context

`service-postcard` is a greenfield repository targeting a free-tier, zero-signup digital postcard invitation platform (see `proposal.md` for motivation and capabilities). We selected **Path B**: a **Next.js App Router frontend** managed with **Bun 1.3+** and animated with **Motion for React (`motion/react`)**, paired with a **Go 1.26+ HTTP API backend (`router.go`)** handling persistence, dual-mode RSVP, rate limiting, and hardened image sanitization into **Cloudflare R2**.

## Goals / Non-Goals

**Goals:**
- Provide a clean monorepo split (`web/` for Next.js + Bun, `api/` for Go `router.go` service) with an explicit JSON HTTP contract between them.
- Support dozens of visual variations cleanly via a typed 6-layer composable theme schema rather than bespoke per-theme page components.
- Guarantee defense-in-depth safety for user photo uploads into Cloudflare R2 (magic-byte verification, SVG rejection, full decode/re-encode EXIF stripping, UUID keys, isolated media origin).
- Keep all infrastructure compatible with free tiers (Vercel Hobby for `web/`, Render/Koyeb/Fly/Oracle Free for `api/`, SQLite/Turso for DB, Cloudflare R2 10 GB free tier for media).
- Enforce modern `motion/react` v12/v13 choreography and `prefers-reduced-motion` accessibility per `.agents/skills/animate/SKILL.md` and `.agents/skills/postcard-motion/SKILL.md`.

**Non-Goals:**
- User accounts, OAuth, or paid checkout/subscriptions in MVP.
- Physical postcard printing or postal mailing integrations.
- Real-time collaborative editing or live WebSocket chat on postcards.
- Video or audio file uploads to R2 (MVP limits uploads to static raster photos).

## Decisions

### 1. Monorepo Layout (`web/` + `api/`)
- **Decision**: Place the Next.js App Router frontend in `web/` (Bun workspace) and the Go backend in `api/` (`cmd/server/main.go`, `internal/http/router.go`, `internal/media/`, `internal/store/`).
- **Rationale**: Clear language and deployment boundaries; `web/` deploys cleanly to Vercel Hobby while `api/` builds to a single static Go binary (~15 MB container) with minimal memory footprint.
- **Alternative Considered**: All-in-one Next.js Route Handlers (Path A). Rejected because the user explicitly chose Path B to leverage Go's strong image-processing safety, clean `router.go` service boundary, and low-memory concurrency.

### 2. Go Router (`internal/http/router.go`) with Go 1.22+ `net/http` ServeMux
- **Decision**: Use Go's standard library `http.NewServeMux()` with method-and-path routing (`POST /api/v1/postcards`, `GET /api/v1/postcards/{slug}`, `POST /api/v1/postcards/{slug}/rsvps`, `GET /api/v1/postcards/{slug}/manage`, `POST /api/v1/uploads`) plus lightweight middleware for CORS, request size limits, structured logging, and per-IP token-bucket rate limiting.
- **Rationale**: Zero router framework lock-in, idiomatic Go 1.26, trivial to test with `httptest`.
- **Alternative Considered**: `chi` or `gin`. `net/http` ServeMux covers all needed path params and method routing without extra dependencies.

### 3. Composable 6-Layer Design Engine
- **Decision**: Represent every postcard design as a serializable `ThemeRecipe` JSON object (`surface`, `envelope`, `layout`, `accents[]`, `typography`, `motionMood`) with 6 curated starter presets (*Vintage Air Mail*, *Scrapbook Washi*, *Midnight Candlelight*, *Window Seat Polaroid*, *Botanical Pressed*, *Minimalist Editorial*).
- **Rationale**: Decouples visual variety from component count; adding new presets is purely declarative data and CSS/SVG tokens.

### 4. Data Model & Zero-Signup Host Auth
- **Decision**: Two core SQL tables (`postcards` and `rsvps`) on SQLite (local dev) / libSQL (Turso free tier in production):
  - `postcards`: `id`, `slug` (unguessable 10-char nanoid), `mode` (`personal` | `group`), `theme_json`, `content_json`, `photo_url`, `host_token_hash` (SHA-256 of 32-byte random token), `created_at`.
  - `rsvps`: `id`, `postcard_id`, `guest_name`, `status` (`going` | `maybe` | `declined`), `note`, `created_at`.
- **Rationale**: Zero-signup UX matches viral keepsake sites while protecting host RSVP views via constant-time hash comparison (`crypto/subtle.ConstantTimeCompare`) on `X-Host-Token` / query token.

### 5. Defense-in-Depth Image Upload Pipeline (`api/internal/media`)
- **Decision**: Every `POST /api/v1/uploads` passes through:
  1. `http.MaxBytesReader` hard cap at 5 MB.
  2. `http.DetectContentType` + explicit magic-byte header verification allowing only JPEG (`FF D8 FF`), PNG (`89 50 4E 47`), and WebP (`RIFF....WEBP`). Reject SVG, HTML, PDF, GIF.
  3. Full decode (`image/jpeg`, `image/png`, `golang.org/x/image/webp`) with max dimension guard (e.g., 4096×4096 to block decompression bombs), optional resize to max 1600px longest edge, and clean re-encode to JPEG/PNG (or WebP) — automatically stripping all EXIF metadata and polyglot trailing bytes.
  4. Upload to Cloudflare R2 via `aws-sdk-go-v2/service/s3` under `uploads/<uuid>.<ext>` with explicit `ContentType` and `CacheControl: public, max-age=31536000, immutable`, served from an isolated R2 custom/public domain.
- **Rationale**: Eliminates stored XSS, EXIF GPS leaks, path traversal, and decompression bombs at the trust boundary before bytes ever reach R2.

## Risks / Trade-offs

- **[Free-tier Go API cold starts]** → Mitigation: Keep Go binary lean with zero heavy startup work; on `web/`, show a graceful envelope-loading state during wake-up and cache immutable `GET /api/v1/postcards/{slug}` responses with short revalidation where appropriate.
- **[Decompression bomb images (small file, huge pixel dimensions)]** → Mitigation: Call `image.DecodeConfig` first and reject images exceeding `4096 × 4096` pixels before allocating the full pixel buffer.
- **[Orphaned R2 uploads if sender abandons studio]** → Mitigation: Configure a Cloudflare R2 lifecycle rule or periodic cleanup for unreferenced temporary uploads, and rate-limit `POST /api/v1/uploads` per IP.
- **[3D CSS flip rendering quirks on mobile Safari]** → Mitigation: Apply `-webkit-backface-visibility: hidden` alongside `backfaceVisibility: "hidden"`, test on iOS viewport emulation, and keep reduced-motion crossfade clean.
