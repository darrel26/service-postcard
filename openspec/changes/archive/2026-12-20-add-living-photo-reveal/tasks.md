# Tasks

## 1. Database Persistence & Postcard Model

- [x] 1.1 Extend `store.Postcard` in `api/internal/store/models.go` with `VideoURL`, `VideoDownloadURL`, and `LivingPhotoMode` fields (`LivingPhotoModeNone`, `LivingPhotoModeVideo`, `LivingPhotoModeFallback` constants) and update `api/internal/store/postgres.go` `schemaStatements` to idempotently add `video_url`, `video_download_url`, and `living_photo_mode` columns with empty-string defaults and check constraint; verify with `cd api && go test ./internal/store/...`.
- [x] 1.2 Update postcard `SELECT` / `SCAN` queries in `api/internal/store/postgres.go` and add `UpdatePostcardLivingPhoto(ctx, slug, mode, videoURL, videoDownloadURL)` with unit tests in `api/internal/store/postgres_test.go` covering fresh schema init, existing-row upgrade idempotency, attaching video, switching to fallback, clearing, and not-found handling; verify `cd api && go test ./internal/store/...` passes.

## 2. Secure MP4 Video Upload & Admin Fulfillment API

- [x] 2.1 Add `MaxVideoBytes` (20 MB), `ErrVideoTooLarge`, `ErrUnsupportedVideoType`, and `ReadAndValidateVideo(io.Reader)` in `api/internal/media/sanitize.go` verifying ISO BMFF / MP4 `ftyp` magic bytes and allowed MP4 brands, with unit tests in `api/internal/media/sanitize_test.go` covering valid MP4, oversized (>20 MB), HTML/SVG/WebM disguised as `.mp4`, and truncated inputs; verify `cd api && go test ./internal/media/...` passes.
- [x] 2.2 Wire `POST /api/v1/admin/uploads/video` in `api/internal/http/router.go` (guarded by `requireAdmin`) storing accepted MP4s under `videos/<uuid>.mp4` with `Content-Type: video/mp4` and `X-Content-Type-Options: nosniff`, and add HTTP tests verifying 201 on valid MP4, 413 on oversized, 415 on disguised non-MP4, and 401/403 for non-admin callers; verify `cd api && go test ./internal/http/...` passes.
- [x] 2.3 Wire `GET /api/v1/admin/postcards/{slug}` and `PUT /api/v1/admin/postcards/{slug}/living-photo` in `api/internal/http/router.go` (guarded by `requireAdmin`) enforcing mode/URL validation (`video` requires `videoUrl`; `fallback` requires existing `photoUrl` and clears video URLs; `""` clears all fields), and add HTTP tests verifying admin attach/fallback/clear, 400 validation errors, 404 on unknown slug, and 401/403 for non-admin callers; verify `cd api && go test ./internal/http/...` passes.

## 3. Recipient Reveal Living Photo Player & Accessibility

- [x] 3.1 Update `PostcardRecord` and add `adminUploadVideo`, `adminGetPostcard`, and `adminUpdatePostcardLivingPhoto` client helpers in `web/src/lib/api.ts`; verify TypeScript compiles cleanly with `cd web && bun run typecheck` (or `bunx tsc --noEmit`).
- [x] 3.2 Create `web/src/components/stationery/LivingPhotoFrame.tsx` implementing: (a) in-frame `<video>` (`playsInline`, `muted`, `loop`, `preload="auto"`, `poster={photoUrl}`) with smooth poster-to-video opacity crossfade once playing, silent fallback to static `<img>` on error or rejected `play()`, and `"Animated with AI"` pill in `"video"` mode; (b) `motion.img` slow pan-and-zoom loop in `"fallback"` mode without the AI pill; (c) `prefers-reduced-motion` support (poster + explicit Play button, no autoplay); and (d) keyboard-operable WCAG 2.2.2 Pause/Play control calling `e.stopPropagation()` with visible focus state. Verify with unit/component tests in `web/src/components/stationery/LivingPhotoFrame.test.tsx` running `cd web && bun test`.
- [x] 3.3 Integrate `LivingPhotoFrame` into `PostcardFrontFace` (`web/src/components/stationery/PostcardCardFaces.tsx`) across all frame shapes (polaroid, arch, split, editorial, full-bleed) and wire `PostcardRevealClient.tsx` to: (a) preload the video while sealed (when `!prefersReduced`), (b) pause on card flip and resume on flip back (respecting manual pause), and (c) show the `"Save video"` action button (`videoDownloadUrl || videoUrl`) below the card when unsealed in `"video"` mode while keeping OpenGraph image generation photo-based. Verify with component tests and `cd web && bun test`.

## 4. Admin Backoffice Living Photo Tab

- [x] 4.1 Create `web/src/components/admin/LivingPhotoManager.tsx` and add the `"Living Photo"` tab to `web/src/components/admin/AdminBackofficeClient.tsx`, allowing admins to look up a postcard by slug, inspect its existing photo/title, upload 720p playback and optional 1080p download MP4s, switch between `None`, `AI Video`, and `Pan & Zoom Fallback`, preview the frame live, and save changes with inline status/error feedback. Verify `cd web && bun run build` succeeds without errors.

## 5. Operator Media Prep Script & Product Documentation

- [x] 5.1 Add executable `scripts/prep-living-photo.sh` using local `ffmpeg` to strip audio (`-an`) and metadata (`-map_metadata -1`) and produce silent 720p web (`+faststart`, H.264 `yuv420p`) and 1080p download MP4 outputs, with usage output on missing arguments; verify syntax with `bash -n scripts/prep-living-photo.sh` and dry-run/help output.
- [x] 5.2 Update `PRODUCT.md` to document **Living Photo** as a paid, done-for-you add-on separate from the three complimentary enhancements (stickers, audio, ambient effects) and verify `PRODUCT.md` remains consistent with existing product principles.

## 6. Full-Stack Verification

- [x] 6.1 Run the full backend test suite (`cd api && go test ./...`), frontend tests and production build (`cd web && bun test && bun run build`), and `openspec validate add-living-photo-reveal --strict` to verify all checks pass cleanly.
