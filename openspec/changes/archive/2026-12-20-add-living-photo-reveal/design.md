# Design: Living Photo in Reveal (P0 + P1)

## Context

See [proposal.md](file:///Users/dionisiusdarrel/Documents/Portfolio/service-postcard/openspec/changes/add-living-photo-reveal/proposal.md) for product motivation and scope, and the delta specs under `specs/` for behavioral requirements.

Current architecture constraints that shape this design:
- **Minimal Go API image**: `api/Dockerfile` builds a static `CGO_ENABLED=0` Go 1.26 binary on `gcr.io/distroless/static-debian13:nonroot` (~15–20 MB) with no shell or `ffmpeg` binary.
- **Media storage**: `api/internal/media` uploads validated assets to Supabase Storage (or local disk in dev) under random UUID keys with explicit `Content-Type`, immutable `Cache-Control`, and `X-Content-Type-Options: nosniff`. Admin uploads already exist for images, `.woff2` fonts, and audio (`POST /api/v1/admin/uploads/{image,font,audio}`).
- **Database migrations**: `api/internal/store/postgres.go` runs idempotent DDL statements in `schemaStatements` on startup (`CREATE TABLE IF NOT EXISTS ...`, `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`).
- **Recipient reveal**: `PostcardRevealClient.tsx` renders `EnvelopeScene` (which unmounts its children until `isUnsealed === true`), `FlippablePostcard` (front/back 3D flip; clicking the front container flips the card unless text is selected), `PostcardFrontFace` (which renders the photo inside polaroid, arch, split, editorial, or full-bleed frames with `object-cover`), and `ThemeAudioPlayer`.

## Goals / Non-Goals

**Goals:**
- Keep the production Go API container on `distroless/static` with zero new OS dependencies.
- Deliver smooth, zero-jump Living Photo playback inside all existing `PostcardFrontFace` frame shapes on mobile webviews (WhatsApp, Instagram, iOS Safari, Android Chrome).
- Guarantee strict admin-only RBAC for video uploads and postcard attachment, strict MP4 magic-byte validation, and zero broken-video states for recipients.
- Meet WCAG 2.2.2 (pause/stop/hide) and `prefers-reduced-motion` without interfering with card-flip interactions or Theme World audio.

**Non-Goals:**
- Server-side video transcoding or re-encoding inside the Go API container.
- Automated host order intake, payment webhooks, private source-photo storage, or Flow credit tracking (deferred to P2/P3).
- Modifying OpenGraph image generation (`opengraph-image.tsx` stays photo-based).

## Decisions

### 1. Operator-Side `ffmpeg` Prep + Strict Go MP4 Validation
- **Decision**: Provide a local shell script `scripts/prep-living-photo.sh` using `ffmpeg` to strip all audio (`-an`) and container metadata (`-map_metadata -1`), encode H.264 (`libx264`, `yuv420p`, `+faststart`) into a 720p web MP4 (target 1–3 MB) and a 1080p download MP4. In the Go API (`api/internal/media`), add `ReadAndValidateVideo` enforcing a 20 MB cap (`MaxVideoBytes = 20 << 20`) and ISO BMFF / MP4 `ftyp` header verification: bytes `[4:8] == "ftyp"` with an allowed MP4 major/compatible brand (`isom`, `iso2`, `mp41`, `mp42`, `avc1`, `M4V `). Store under `videos/<uuid>.mp4` with `Content-Type: video/mp4`.
- **Rationale**: Preserves the 15 MB distroless security posture and avoids CPU/memory spikes on small API instances while guaranteeing that only valid MP4 files enter object storage.
- **Alternatives considered**:
  - *Bundle `ffmpeg` in `api/Dockerfile`*: Rejected; balloons image size, expands CVE surface, and risks OOM on concurrent transcodes.
  - *Pure-Go MP4 box stripper*: Rejected for P1; writing and fuzzing a custom MP4 box rewriter is high complexity when only the operator uploads videos.

### 2. Idempotent Additive Columns on `postcards`
- **Decision**: Append idempotent `ALTER TABLE postcards ADD COLUMN IF NOT EXISTS ...` statements to `schemaStatements` in `api/internal/store/postgres.go`:
  - `video_url TEXT NOT NULL DEFAULT ''`
  - `video_download_url TEXT NOT NULL DEFAULT ''`
  - `living_photo_mode TEXT NOT NULL DEFAULT ''` (validated in Go and constrained via `CHECK (living_photo_mode IN ('', 'video', 'fallback'))` when creating the table or via an idempotent constraint block).
  Expose as `videoUrl`, `videoDownloadUrl`, and `livingPhotoMode` (`omitempty`) on `store.Postcard` and `web/src/lib/api.ts` `PostcardRecord`.
- **Rationale**: Zero-downtime additive schema change that keeps existing postcards intact and ensures Living Photo state is automatically part of the postcard record read by `/p/[slug]`.
- **Alternatives considered**:
  - *Separate `postcard_media` table*: Rejected; adds an unnecessary join for a 1-to-1 field set (and P2 `orders` will reference `postcard_id` cleanly later).

### 3. Admin Concierge Routes and `/admin` Tab
- **Decision**: Add two admin-only routes in `api/internal/http/router.go` guarded by `s.requireAdmin`:
  - `GET /api/v1/admin/postcards/{slug}` — fetches postcard summary (slug, title, senderName, photoUrl, videoUrl, videoDownloadUrl, livingPhotoMode, createdAt) so the admin can verify they are editing the right card.
  - `PUT /api/v1/admin/postcards/{slug}/living-photo` — validates mode/URL invariants (`"video"` requires non-empty `videoUrl`; `"fallback"` requires existing `photoUrl` on the postcard and clears video URLs; `""` clears all three fields) and persists via `Store.UpdatePostcardLivingPhoto`.
  - Add a fourth tab `"Living Photo"` (`LivingPhotoManager.tsx`) to `AdminBackofficeClient.tsx` with slug lookup, 720p playback MP4 upload, optional 1080p download MP4 upload, mode selector (`None` / `AI Video` / `Pan & Zoom Fallback`), inline preview, and save button.
- **Rationale**: Reuses the exact `requireAdmin` RBAC and tab pattern already established in `/admin` (`FontsManager`, `StickerPacksManager`, `ThemeWorldsManager`), keeping host endpoints untouched.

### 4. Background Video Preloading and Poster Crossfade in Reveal
- **Decision**:
  - Extract a dedicated `LivingPhotoFrame` component (`web/src/components/stationery/LivingPhotoFrame.tsx`) used by `PostcardFrontFace` whenever `photoUrl` is present.
  - While the envelope is sealed (`!isUnsealed`), `PostcardRevealClient` renders a lightweight hidden `<video preload="auto" muted playsInline src={videoUrl} aria-hidden="true" className="hidden" />` (only when `livingPhotoMode === "video"` and `!prefersReduced`) so the browser warms the cache and first frame before the wax seal is tapped.
  - Once unsealed (`isUnsealed === true`), `LivingPhotoFrame` layers the static `<img>` poster underneath the `<video>` element (`playsInline`, `muted`, `loop`, `preload="auto"`, `poster={photoUrl}`). When `onCanPlay` / `onPlaying` fires and playback is active, the `<video>` transitions from `opacity-0` to `opacity-100` over `300ms` so there is no black flash or layout shift.
  - **Lifecycle**:
    - Track `userPaused` state (initialized to `true` when `prefersReduced`, `false` otherwise).
    - Effective `shouldPlay = isUnsealed && !isFlipped && !userPaused && !hasError`.
    - When `shouldPlay` transitions to `true`, call `video.play().catch(() => { /* wait for user tap or keep poster */ })`; when `false`, call `video.pause()`.
    - On `<video onError>`, set `hasError = true` and unmount/hide the `<video>`, leaving the underlying `<img>` cleanly visible.
  - **Event isolation**: The Pause/Play button inside `LivingPhotoFrame` calls `e.stopPropagation()` on click so toggling playback never triggers the parent card-flip `onClick` handler.
- **Rationale**: Mobile in-app browsers (WhatsApp/Instagram WebViews) allow `muted` + `playsInline` autoplay reliably, especially after the user's wax-seal tap gesture; layering the `<img>` underneath eliminates black frames and guarantees a seamless fallback if autoplay is blocked or decoding fails.

### 5. In-App Pan-and-Zoom Fallback (`motion/react`)
- **Decision**: When `livingPhotoMode === "fallback"`, `LivingPhotoFrame` animates the `<img>` inside an `overflow-hidden` wrapper using `motion.img` with a slow, subtle scale/translate loop (`scale: [1, 1.06, 1]`, `x: ["0%", "-1.5%", "1%", "0%"]`, `duration: 14`, `ease: "easeInOut"`, `repeat: Infinity`) whenever `shouldPlay` is true, and smoothly settles to `scale: 1, x: "0%"` when paused or when `prefersReduced` is enabled.
- **Rationale**: Zero external dependencies, GPU-composited (`transform` only per `.agents/skills/animate/SKILL.md`), honors `<MotionConfig reducedMotion="user">`, and shares the exact same Pause/Play control as video mode.

### 6. Keepsake Download & AI Disclosure Placement
- **Decision**:
  - Render the subtle `"Animated with AI"` pill (low-contrast translucent chip, `text-[10px]`, non-interactive) in the bottom-left corner of the photo frame only when `livingPhotoMode === "video"`.
  - Render the `"Save video"` action button next to the `"Flip to Read Back"` button below the card in `PostcardRevealClient` (visible when `isUnsealed && livingPhotoMode === "video" && (videoDownloadUrl || videoUrl)`), using an `<a href={downloadUrl} download={`living-photo-${postcard.slug}.mp4`} target="_blank" rel="noopener noreferrer">` so cross-origin Supabase Storage URLs either download directly or open cleanly in mobile browsers without navigating away from the postcard.
- **Rationale**: Keeps the card face uncluttered (only the minimal pause/play button and tiny AI label sit inside the frame) while placing the secondary keepsake action in the existing action bar below the card.

## Risks / Trade-offs

- **[Cross-origin `download` attribute on Supabase Storage]** → Browsers ignore the HTML `download` attribute for cross-origin URLs unless `Content-Disposition: attachment` is set. Mitigation: include `target="_blank" rel="noopener noreferrer"` on the Save Video link so iOS Safari and Android Chrome open the native MP4 player/share sheet where users can tap "Save to Files / Photos" cleanly without losing the postcard tab.
- **[Mobile WebView autoplay quirk on muted video]** → Some aggressive power-saving modes (e.g., iOS Low Power Mode) reject `video.play()` even when muted. Mitigation: catch the rejected promise silently, flip `userPaused` to `true`, keep the crisp `<img>` poster visible, and show the Play button so the recipient can tap to play.
- **[Aspect-ratio cropping across frame shapes]** → Polaroid, arch, split, and full-bleed frames crop with `object-cover`. Mitigation: the Flow production recipe keeps faces in the center safe area, and `LivingPhotoFrame` uses `object-cover object-center` identically to the existing `<img>`.

## Migration Plan

1. Deploy backend first: `schemaStatements` idempotently adds `video_url`, `video_download_url`, and `living_photo_mode` with `''` defaults; existing postcards and frontend builds continue working without modification.
2. Deploy frontend: `PostcardRevealClient`, `PostcardCardFaces`, and `/admin` Living Photo tab go live. Existing static postcards render identically (`livingPhotoMode` is empty).
3. Rollback: Frontend can be rolled back independently (unknown JSON fields are ignored); additive DB columns require no destructive down-migration.
