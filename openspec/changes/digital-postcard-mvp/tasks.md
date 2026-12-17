# Tasks

## 1. Monorepo & Project Scaffolding

- [x] 1.1 Initialize the Go backend module under `api/` (`go.mod`, `cmd/server/main.go`, `internal/http/router.go`, `.env.example`) and verify `go build ./...` succeeds
- [x] 1.2 Initialize the Next.js App Router frontend under `web/` using Bun (`bun install`, Tailwind CSS, `motion`, TypeScript) with root `<MotionConfig reducedMotion="user">` and verify `bun run build` succeeds

## 2. Go Backend: Store, Postcard CRUD & Dual-Mode RSVP (`api/`)

- [x] 2.1 Implement SQLite/libSQL schema migrations and repository in `api/internal/store/` for `postcards` and `rsvps` tables (including SHA-256 hashed host tokens) and verify `go test ./internal/store/...` passes
- [x] 2.2 Implement `api/internal/http/router.go` endpoints (`POST /api/v1/postcards`, `GET /api/v1/postcards/{slug}`, `POST /api/v1/postcards/{slug}/rsvps`, `GET /api/v1/postcards/{slug}/manage`) with input validation, CORS, and constant-time host token auth, and verify `go test ./internal/http/...` covers personal, group, validation-error, and unauthorized-token scenarios

## 3. Go Backend: Hardened Cloudflare R2 Image Upload (`api/internal/media/`)

- [x] 3.1 Implement image validator and sanitizer (`http.MaxBytesReader` 5 MB cap, JPEG/PNG/WebP magic-byte verification, SVG/HTML/PDF/GIF rejection, `DecodeConfig` max-4096px bomb guard, full decode/re-encode EXIF strip) and verify unit tests in `api/internal/media/` confirm EXIF stripping, SVG rejection, and oversized-file rejection
- [x] 3.2 Implement Cloudflare R2 uploader (`aws-sdk-go-v2/service/s3`, random UUID object keys, explicit `Content-Type` and `Cache-Control`, isolated media origin URL) plus `POST /api/v1/uploads` with per-IP rate limiting, and verify handler tests pass with a mock R2 store and rate-limit exhaustion test

## 4. Frontend: Composable Design Engine & Motion Presets (`web/`)

- [x] 4.1 Define the typed 6-layer `ThemeRecipe` schema and 6 curated starter presets (*Vintage Air Mail*, *Scrapbook Washi*, *Midnight Candlelight*, *Window Seat Polaroid*, *Botanical Pressed*, *Minimalist Editorial*) in `web/src/lib/themes.ts` and verify unit tests (`bun test`) validate all preset definitions
- [x] 4.2 Implement `web/src/lib/motion-presets.ts` and reusable stationery motion primitives (`EnvelopeScene`, `WaxSeal`, `FlippablePostcard`, `AccentSticker`) following `.agents/skills/animate/SKILL.md` and `.agents/skills/postcard-motion/SKILL.md`, and verify component tests confirm reduced-motion crossfade fallback

## 5. Frontend: Postcard Studio, Reveal & Host Management (`web/`)

- [x] 5.1 Build the Postcard Studio (`/create`) with preset picker, individual layer overrides, dual-mode (`personal` / `group`) editor, photo upload via `POST /api/v1/uploads`, live preview, and publish flow returning share link + QR code + private host link, and verify end-to-end creation flow against the local Go API
- [x] 5.2 Build the shareable recipient reveal page (`/p/[slug]`) with tactile unsealing, 3D front/back flip, personal/group RSVP submission, friendly 404 state, and dynamic OpenGraph metadata (`opengraph-image.tsx` / `generateMetadata`), and verify link metadata and RSVP submission in browser
- [x] 5.3 Build the token-authenticated Host Management page (`/manage/[slug]`) displaying response summary and guest notes for valid tokens and an unauthorized state for invalid tokens, and verify against the Go backend

## 6. End-to-End Integration & Security Verification

- [x] 6.1 Run full test suites (`go test ./...` in `api/`, `bun test` and `bun run build` in `web/`) and verify a complete manual flow: upload photo (confirming EXIF stripped and SVG rejected) → publish personal & group postcards → unseal & flip with normal and reduced motion → submit RSVPs → inspect host management view
