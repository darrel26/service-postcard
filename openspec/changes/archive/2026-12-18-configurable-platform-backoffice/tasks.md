## 1. Backend Auth, RBAC & Catalog Schema (`api/`)

- [x] 1.1 Add Clerk JWKS JWT verifier and RBAC middleware (`api/internal/http/auth.go`) supporting `admin`, `partyholder`, and anonymous personas with an injectable `TokenVerifier` interface for tests, and verify unit tests cover missing, expired, invalid, partyholder, and admin tokens
- [x] 1.2 Extend SQLite/libSQL migrations (`api/internal/store/`) to add `owner_user_id` on `postcards` and create `fonts`, `sticker_packs`, `stickers`, and `theme_worlds` tables plus idempotent startup seeding of the 6 starter Theme Worlds and 4 default fonts, and verify `go test ./internal/store/...` passes
- [x] 1.3 Implement repository CRUD methods for Fonts, Sticker Packs, Stickers, Theme Worlds, and owner-scoped postcard listing (`ListPostcardsByOwner`, `ListAllPostcards`) with unit tests

## 2. Backend Media Sanitization & Catalog/Admin Endpoints (`api/`)

- [x] 2.1 Update `api/internal/media/sanitize.go` to preserve alpha transparency for WebP and PNG uploads (re-encoding WebP to PNG) and add magic-byte validators for `.woff2` fonts (2 MB cap) and `MP3`/`OGG`/`M4A` audio tracks (5 MB cap), with unit tests verifying alpha preservation and disguised file rejection
- [x] 2.2 Implement public catalog endpoint (`GET /api/v1/catalog`), authenticated partyholder endpoints (`POST /api/v1/postcards` enforcing auth + owner assignment + 12-sticker limit, `GET /api/v1/me/postcards`), and updated `GET /api/v1/postcards/{slug}/manage` (allowing owner/admin JWT or legacy `hostToken`)
- [x] 2.3 Implement admin-only backoffice endpoints (`/api/v1/admin/fonts`, `/api/v1/admin/sticker-packs`, `/api/v1/admin/sticker-packs/{id}/stickers`, `/api/v1/admin/themes`, `/api/v1/admin/uploads/{image|font|audio}`) including strict Spotify URL validation, and verify `go test ./internal/http/...` covers RBAC (`401`/`403`) and CRUD flows

## 3. Frontend Clerk Auth, RBAC & Partyholder Dashboard (`web/`)

- [x] 3.1 Install and configure `@clerk/nextjs` (`<ClerkProvider>`, `middleware.ts` protecting `/create`, `/dashboard`, `/manage`, and `/admin` with admin role check, plus `/sign-in` and `/sign-up` routes and `.env.example` updates)
- [x] 3.2 Update `web/src/lib/api.ts` to attach Clerk bearer tokens to protected API calls and add typed catalog, admin, and dashboard API client methods
- [x] 3.3 Build the Partyholder Invitations Dashboard (`/dashboard`) and update `/manage/[slug]` so signed-in owners and admins view RSVPs directly while legacy `?token=` links continue working

## 4. Data-Driven Theme World Engine, Dynamic Fonts, Ambient Effects & Audio (`web/`)

- [x] 4.1 Replace hardcoded theme constants with the catalog-backed `PostcardThemeSnapshot` schema and legacy normalizer in `web/src/lib/themes.ts`, plus a dynamic font loader supporting both Google Fonts (`<link>`) and R2 `.woff2` (`@font-face`)
- [x] 4.2 Refactor `PostcardCardFaces.tsx`, `EnvelopeScene.tsx`, `WaxSeal.tsx`, and `opengraph-image.tsx` to render purely from `PostcardThemeSnapshot` (colors, paper/desk textures, envelope liners, wax seal emblems, layout config, and custom copy labels)
- [x] 4.3 Implement `AmbientLayer` (`falling-particles`, `twinkling-field`, `soft-glow`, disabled under `prefers-reduced-motion`) and `ThemeAudioPlayer` (wax-seal-triggered R2 `<audio>` with mute/unmute toggle + validated compact Spotify embed player)

## 5. Both-Sides Free-Placement Sticker Canvas & Studio Upgrade (`web/`)

- [x] 5.1 Build the interactive both-sides sticker canvas overlay (`StickerCanvas.tsx`) supporting drag, scale, rotate, z-order, delete, normalized `%` coordinates, and 12-sticker cap on both front and back faces
- [x] 5.2 Upgrade `PostcardStudio.tsx` (`/create`) to load live Theme Worlds, Fonts, and Sticker Packs from `GET /api/v1/catalog`, allow cross-pack sticker mixing on both faces, and publish immutable `PostcardThemeSnapshot` payloads
- [x] 5.3 Update `PostcardRevealClient.tsx` (`/p/[slug]`) to render frozen Theme World snapshots, both-sides normalized stickers with staggered `stampThud` entrance (reduced-motion safe), ambient effects, and theme audio

## 6. Admin Backoffice UI (`web/src/app/admin/`)

- [x] 6.1 Build the `/admin` backoffice shell with navigation tabs for **Theme Worlds**, **Sticker Packs**, and **Fonts** (gated to `admin` role)
- [x] 6.2 Build the **Fonts** manager (Google Fonts form + `.woff2` upload with live preview) and **Sticker Packs** manager (pack CRUD + multi-image transparent sticker upload, label/tilt/scale editing, publish/archive toggle)
- [x] 6.3 Build the **Theme Worlds** editor (surface/envelope colors, texture/liner/wax emblem uploads, layout config, font & featured pack selectors, custom copy labels, ambient effect selector, Spotify/R2 audio config, live preview, and publish/archive toggle)

## 7. Integration & Verification

- [x] 7.1 Run full test and build suites (`go test ./...` in `api/`, `bun test` and `bun run build` in `web/`) and verify end-to-end: admin creates a Font, Sticker Pack, and Theme World → partyholder signs in, mixes stickers on both faces, and publishes → anonymous attender unseals, flips, listens to audio, and RSVPs → admin archives the theme while the sent postcard remains intact
