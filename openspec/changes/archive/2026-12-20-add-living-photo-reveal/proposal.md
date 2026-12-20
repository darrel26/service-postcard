# Proposal: Living Photo in Reveal (P0 + P1)

## Why

A postcard photo of family or loved ones is deeply meaningful, but static. **Living Photo** introduces a paid, done-for-you add-on (≈ $27 / Rp 450k) where an operator faithfully animates a host's real photo in Google Flow—subtle natural motion only (a blink, breath, gentle breeze, warm light flicker, or slow camera drift)—and delivers it silently inside the postcard's existing photo frame while the Theme World's audio sets the mood. Shipping the P0/P1 foundation (admin-only MP4 upload, postcard attachment, reliable mobile reveal playback, accessibility, pan-and-zoom fallback, and keepsake download) lets us validate paid concierge demand manually via WhatsApp/QRIS before investing in self-serve order intake (P2) and automated checkout (P3).

## What Changes

- **Admin-only MP4 video upload**: Add `POST /api/v1/admin/uploads/video` with strict ISO BMFF / MP4 `ftyp` magic-byte validation, a 20 MB size cap, random UUID object keys, `Content-Type: video/mp4`, immutable `Cache-Control`, and `X-Content-Type-Options: nosniff`.
- **Operator media prep script**: Add a local `ffmpeg` helper script (`scripts/prep-living-photo.sh`) that strips audio and container metadata and outputs a web-optimized 720p MP4 (faststart, H.264, target 1–3 MB) and a 1080p MP4 for keepsake download, keeping the production Go API container on its minimal `distroless/static` image.
- **Postcard persistence for Living Photo**: Idempotently add `video_url`, `video_download_url`, and `living_photo_mode` (`""` | `"video"` | `"fallback"`) columns to the `postcards` table, exposed in public and host postcard responses.
- **Admin concierge attachment workflow**: Add admin-only endpoints (`GET /api/v1/admin/postcards/{slug}`, `PUT /api/v1/admin/postcards/{slug}/living-photo`) and a "Living Photo" tab in `/admin` so operators can look up a postcard by slug, upload 720p/1080p MP4s (or enable the non-AI pan-and-zoom fallback for safety-blocked photos), preview the result, and attach or clear it. Hosts never upload video directly.
- **Recipient reveal playback & accessibility**:
  - Render `<video>` in-frame on the postcard front face (`playsInline`, `muted`, `loop`, `preload="auto"`, `poster={photoUrl}`) with background preloading while sealed, smooth poster-to-video crossfade upon unseal, pause on card flip, resume on flip back, and silent fallback to the still photo on any media error.
  - Render an in-app `motion/react` slow pan-and-zoom fallback when `livingPhotoMode === "fallback"`.
  - Respect `prefers-reduced-motion` (show poster with explicit tap-to-play; never autoplay video or pan-and-zoom) and always provide a keyboard-operable Pause/Play control (WCAG 2.2.2) with visible focus state that does not trigger card flip.
  - Add a "Save video" download action (targeting the 1080p download URL, falling back to playback URL) and an unobtrusive "Animated with AI" disclosure badge when `livingPhotoMode === "video"`. OpenGraph previews continue to use the still photo.
- **Product boundary documentation**: Update `PRODUCT.md` to clarify that Living Photo is a paid done-for-you add-on separate from the three complimentary enhancements (stickers, audio, ambient effects).

## Capabilities

### New Capabilities
- `living-photo-fulfillment`: Admin-only concierge workflow for looking up postcards, attaching or clearing Living Photo video renditions or non-AI pan-and-zoom fallback mode, and preparing clean silent MP4 renditions via an operator script.

### Modified Capabilities
- `secure-media-upload`: Add admin-only MP4 video upload validation (`ftyp` magic bytes, 20 MB cap, UUID storage, `video/mp4` + `nosniff` headers).
- `database-persistence`: Idempotently extend the `postcards` table schema with `video_url`, `video_download_url`, and `living_photo_mode` columns while preserving default-deny RLS and existing rows.
- `postcard-reveal`: Add in-frame muted-loop Living Photo playback, non-AI pan-and-zoom fallback, WCAG 2.2.2 pause/play and `prefers-reduced-motion` controls, keepsake video download action, and AI disclosure badge.

## Impact

- **Backend (`api/`)**: `internal/media` (MP4 validator + size cap), `internal/store` (`postcards` schema migration + `UpdatePostcardLivingPhoto` + model fields), `internal/http` (admin video upload, admin postcard lookup & living-photo attach routes, tests).
- **Frontend (`web/`)**: `src/lib/api.ts` (types + admin client functions), `src/components/stationery/LivingPhotoFrame.tsx` (new in-frame video/fallback player), `src/components/stationery/PostcardCardFaces.tsx`, `src/components/reveal/PostcardRevealClient.tsx`, `src/components/admin/AdminBackofficeClient.tsx` + `src/components/admin/LivingPhotoManager.tsx`.
- **Tooling & Docs**: `scripts/prep-living-photo.sh` (local `ffmpeg` prep script), `PRODUCT.md` (paid add-on positioning note).
- **Out of Scope (deferred to P2/P3)**: Host intake form, `orders` table/lifecycle, private source-photo storage & 30-day retention job, Flow credit budget tracking, Midtrans/Xendit/Lemon Squeezy checkout, self-serve Veo generation, and host video uploads.
