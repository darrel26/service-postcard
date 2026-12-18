## Context

See `proposal.md` for motivation and scope. Currently, `web/src/lib/themes.ts` hardcodes 6 presets, 6 surfaces, 6 envelopes, 4 typography CSS variables, and 8 text-badge accents, while `PostcardCardFaces.tsx` and `EnvelopeScene.tsx` branch on specific layout/envelope IDs. The Go API (`api/`) stores `theme_json` as opaque JSON in SQLite/libSQL and authenticates host management solely via per-postcard SHA-256 `host_token_hash`. There is no user authentication, no backoffice, and `internal/media/sanitize.go` re-encodes WebP uploads to opaque JPEG (stripping transparency).

## Goals / Non-Goals

**Goals:**
- Introduce Clerk authentication + stateless Go JWKS JWT verification with 3-persona RBAC (`admin`, `partyholder`, anonymous `attender`).
- Move Fonts, Sticker Packs, and Theme Worlds into SQLite/libSQL + Cloudflare R2 managed via `/admin` and served live via `GET /api/v1/catalog`.
- Make all stationery components (card faces, envelope liner, wax seal emblem, typography, ambient atmosphere, audio) data-driven so new Theme Worlds (Christmas, Valentine, Space, Hong Kong, Japanese, etc.) require zero code changes or redeploys.
- Upgrade Studio and Reveal to support both-sides (`front` / `back`) free-placement stickers mixed across any published pack using normalized `%` coordinates.
- Persist an immutable resolved snapshot in `postcards.theme_json` on publish so sent postcards never break when catalog items are edited or archived.

**Non-Goals:**
- Multi-tenant Clerk Organizations or third-party creator marketplaces (internal admin backoffice only for now).
- Custom React/CSS/JS code injection from the backoffice (strictly typed JSON tokens + validated media assets only).
- Real-time collaborative editing of a postcard by multiple partyholders.
- Bypassing Spotify's iframe autoplay/30s-preview rules (Spotify embeds follow Spotify's official player behavior; wax-seal auto-play is provided by R2-hosted audio tracks).

## Decisions

### 1. Authentication & RBAC: Clerk + Stateless Go JWKS Verification
- **Decision**: Use `@clerk/nextjs` on `web/` (`clerkMiddleware`, `<ClerkProvider>`, `/sign-in`, `/sign-up`) and verify Clerk session JWTs directly in `api/internal/http/auth.go` using cached Clerk JWKS (RS256) with `issuer` and `exp`/`nbf` checks. Store roles in Clerk `publicMetadata.role` (`"admin"` or omitted/default `"partyholder"`) surfaced in a Clerk session JWT custom claim (`role`).
- **Rationale**: Zero per-request network call to Clerk from Go; free-tier friendly; no user table synchronization needed. Partyholders own postcards via `postcards.owner_user_id` (Clerk `sub`), while legacy `host_token_hash` remains accepted on `GET /api/v1/postcards/{slug}/manage` for backward compatibility.
- **Alternatives considered**:
  - *Custom password auth in Go*: Extra security surface (password resets, email verification, brute-force handling) with no benefit over Clerk.
  - *Clerk Organizations*: Overkill when only one admin/team manages the global catalog.

### 2. Data Model: Normalized Catalog Tables + Immutable Postcard Snapshot
- **Decision**: Add 4 catalog tables in SQLite/libSQL (`fonts`, `sticker_packs`, `stickers`, `theme_worlds`) plus `owner_user_id TEXT NOT NULL DEFAULT ''` on `postcards`:
  - `fonts (id, slug, name, source CHECK(source IN ('google','woff2')), css_family, google_weights_json, file_url, status, sort_order, created_at, updated_at)`
  - `sticker_packs (id, slug, name, description, cover_url, status, sort_order, created_at, updated_at)`
  - `stickers (id, pack_id REFERENCES sticker_packs(id) ON DELETE CASCADE, label, image_url, width, height, default_scale, default_tilt_deg, sort_order, created_at)`
  - `theme_worlds (id, slug, name, tagline, status, sort_order, config_json, created_at, updated_at)`
- **Snapshot Contract (`postcards.theme_json`)**: At publish time, the Studio sends (and the backend validates/stores) a self-contained `PostcardThemeSnapshot` containing resolved `surface`, `envelope` (including `linerImageUrl`, `waxSealIconUrl`), `layoutConfig`, `font` (source, `cssFamily`, `googleWeights`/`fileUrl`), `labels` (`airMail`, `correspondence`, `stampLabel`, `frontBadge`), `ambientEffect` (`none` | `falling-particles` | `twinkling-field` | `soft-glow` + params), `audio` (`none` | `spotify` | `uploaded`), `motionMood`, and `placedStickers[]`.
- **Rationale**: Sent postcards stay permanently faithful to what the partyholder crafted even if an admin edits or archives a seasonal Theme World or Sticker Pack.

### 3. Both-Sides Free-Placement Sticker Canvas
- **Decision**: Render front and back faces inside a consistent responsive aspect container (`min-h-[380px]` / fixed coordinate box) and store each placed sticker as `{ id, stickerId, imageUrl, label, face: "front" | "back", xPct, yPct, scale, rotationDeg, zIndex }` with bounds `xPct, yPct ∈ [0, 100]`, `scale ∈ [0.4, 2.2]`, `rotationDeg ∈ [-180, 180]`, and a hard cap of `12` stickers per postcard (enforced in both Studio UI and `POST /api/v1/postcards`).
- **Interaction**: In Studio, users click any sticker from any published pack (active Theme World's featured packs listed first) to drop it onto the currently visible face, drag it with `motion/react` pointer drag, and adjust scale, rotation, z-order, or delete via a floating selection toolbar. On Reveal, stickers render read-only at their exact `%` coordinates with a staggered `stampThud` entrance (disabled under `prefers-reduced-motion`).

### 4. Data-Driven Layout, Ambient Effects & Audio Engine
- **Decision**:
  - **Layouts**: Replace hardcoded `isPolaroid` / `isArch` / `isBotanical` checks in `PostcardCardFaces.tsx` with a `LayoutConfig` object (`frameShape`: `"rect" | "arch" | "polaroid" | "editorial"`, `innerBorder`: `"none" | "dashed" | "double" | "botanical"`, `photoPlacement`: `"center" | "split" | "full-bleed"`, `textureOverlayUrl?`, `textureOpacity?`).
  - **Dynamic Fonts**: Load Google Fonts via deduplicated `<link rel="stylesheet">` tags and `.woff2` fonts via injected `@font-face` rules scoped to the active postcard/studio.
  - **Ambient Effects**: Implement a lightweight, canvas/CSS-free-of-heavy-deps `AmbientLayer` supporting `falling-particles` (snow, sakura petals, hearts using optional sprite URL), `twinkling-field` (space stars), and `soft-glow` (neon/candlelight aura). Always short-circuit to `null` when `useReducedMotion()` is true.
  - **Audio**: Polymorphic `ThemeAudio`:
    - `spotify`: Strictly validate against `^https://open\.spotify\.com/(track|album|playlist)/[A-Za-z0-9]+(\?.*)?$`, extract canonical embed URL `https://open.spotify.com/embed/{type}/{id}?utm_source=generator&theme=0`, render in a sandboxed compact `<iframe>` (`height="80"`).
    - `uploaded`: Native `<audio loop>` element whose `.play()` is invoked synchronously inside the wax-seal click handler (satisfying browser autoplay policies), paired with a floating mute/unmute button.

### 5. Alpha-Safe Image Sanitization & Admin Asset Uploads
- **Decision**:
  - Update `api/internal/media/sanitize.go` so WebP inputs (which may carry alpha transparency) are re-encoded to **PNG** instead of JPEG, preserving transparency while still performing full pixel decode/re-encode to strip metadata and polyglots. Keep JPEG → JPEG and PNG → PNG.
  - Add admin-only upload endpoints:
    - `POST /api/v1/admin/uploads/image` (reuses alpha-safe image sanitizer, 5 MB cap, for stickers, textures, liners, wax emblems)
    - `POST /api/v1/admin/uploads/font` (2 MB cap, validates `wOF2` magic header `0x774F4632`, stores with `Content-Type: font/woff2`)
    - `POST /api/v1/admin/uploads/audio` (5 MB cap, validates `ID3`/`0xFF 0xFB`/`0xFF 0xF3`/`0xFF 0xF2` for MP3, `OggS` for OGG, or `ftyp` ISO-BMFF for M4A, stores with explicit audio `Content-Type`)
  - All stored objects use random UUID keys and `X-Content-Type-Options: nosniff`.

## Risks / Trade-offs

- **[Risk] Existing MVP postcards have old `ThemeRecipe` JSON (no resolved snapshot)** → **Mitigation**: Keep a backward-compatible normalizer in `web/src/lib/themes.ts` that resolves legacy `{ surface, envelope, layout, accents, typography, motionMood }` recipes against the seeded starter Theme Worlds / fallback tokens so zero existing links break.
- **[Risk] Breaking change for anonymous Studio users** → **Mitigation**: Clear sign-in prompt on `/create` explaining partyholders get a personal invitations dashboard; attenders on `/p/[slug]` remain 100% anonymous.
- **[Risk] Clerk JWKS unavailable during local dev / automated tests** → **Mitigation**: Support an injectable `TokenVerifier` interface in `api/internal/http` so unit/integration tests use a deterministic test verifier without hitting Clerk's live network, and document `.env.example` setup clearly.
- **[Risk] Spotify embed does not auto-play on wax seal tap** → **Mitigation**: Label Spotify tracks clearly in Backoffice as "Embedded Player (manual play)" and uploaded R2 audio as "Auto-play on Wax Seal".

## Migration Plan

1. Add idempotent SQLite schema migrations (`CREATE TABLE IF NOT EXISTS` for `fonts`, `sticker_packs`, `stickers`, `theme_worlds`, and `ALTER TABLE postcards ADD COLUMN owner_user_id TEXT NOT NULL DEFAULT ''` guarded by `PRAGMA table_info`).
2. Seed the 6 existing starter Theme Worlds and 4 default system Fonts on backend startup when the catalog tables are empty (`INSERT OR IGNORE`).
3. Deploy updated Go API with `CLERK_JWKS_URL` and `CLERK_ISSUER` configured, then deploy Next.js with `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`.
4. Set `publicMetadata: { "role": "admin" }` on the owner's Clerk user and configure Clerk's session JWT template to include `"role": "{{user.public_metadata.role}}"`.
