# Tasks

## 1. Backend Reveal Scene Schema, Validation, and Live Read-Time Overlay

- [x] 1.1 Extend `api/internal/store/models.go` and `api/internal/http/catalog.go` to parse and validate optional `config.revealScene` on Theme World create/update (enum checks for `breakEffect`, `cameraMove`, `signatureMoment`; `1..4` layers; safe HTTPS/relative asset URLs; `durationMs` and beat timing bounds enforcing `<= 3` flashes/sec), and verify unit tests in `api/internal/http/router_test.go` cover valid and rejected `revealScene` payloads
- [x] 1.2 Update `handleGetPostcard` in `api/internal/http/router.go` (and helper lookup in `api/internal/store/catalog.go`) to resolve live `theme_worlds.config.revealScene` by `theme_json.themeWorldSlug` at read time and attach it as an optional `revealScene` field without modifying stored `postcards` rows or any host-frozen fields, and verify `go test ./...` passes a test confirming an already-published postcard picks up a newly updated Theme World `revealScene` while keeping text, photo, stickers, audio, ambient effect, and slug intact

## 2. Frontend Types, Normalization, and Theatrical Reveal Engine

- [x] 2.1 Add `RevealSceneConfig`, `RevealSceneLayer`, and primitive union types plus a defensive `normalizeRevealScene` parser in `web/src/lib/themes.ts` and `PostcardRecord.revealScene` in `web/src/lib/api.ts`, and verify `bun test web/src/lib/themes.test.ts web/src/lib/api.test.ts` passes for valid, partial, and invalid scene payloads
- [x] 2.2 Build `web/src/components/stationery/TheatricalRevealScene.tsx` using `motion/react` (`transform` and `opacity` only, mobile portrait-first) implementing the ordered 5-beat state machine (`close-up` → `break` → `crossing` → `establishing` → `landing` → `revealed`), non-blocking background preloading of layer images while sealed, all 5 break/camera/signature primitives (`staggered-glow` hard-clamped to `<= 2.5` transitions/sec), an always-visible keyboard-accessible `Skip` button, an explicit `prefers-reduced-motion` short crossfade branch, and automatic fallback to `EnvelopeScene` when `revealScene` is absent or any layer image fails to load; verify component tests in `web/src/components/stationery/TheatricalRevealScene.test.tsx` cover all 5 beats, Skip (click + keyboard), reduced motion, and failed-asset fallback
- [x] 2.3 Update `web/src/components/stationery/ThemeAudioPlayer.tsx` and `web/src/components/reveal/PostcardRevealClient.tsx` to integrate `TheatricalRevealScene`, start optional `sfxAudioUrl` strictly from the wax-seal tap gesture, pre-unlock any attached host/theme audio on the same tap, crossfade SFX out into host audio at Landing (and on Skip), and fail silently when muted or autoplay-blocked; verify `bun test web/src/components/reveal/PostcardRevealClient.test.tsx` covers reveal handoff, muted playback, and audio coexistence

## 3. Admin Backoffice & Portable Bundle Authoring CLI

- [x] 3.1 Update `web/src/components/admin/ThemeWorldsManager.tsx` so admins can view, edit, upload layer images and optional reveal SFX for `config.revealScene`, and save without redeploys; verify `bun run typecheck` and `bun run lint` pass in `web/`
- [x] 3.2 Extend `catalog/scripts/push-bundle.ts` to support `config.revealScene` in `bundle.json` (local `imagePath` under `./assets/scene/` and optional `sfxAudioPath` under `./assets/audio/`), validate path safety, image/audio magic bytes, byte caps, primitive enums, `<= 4` layers, and flash-rate bounds offline, and upload assets idempotently during push; verify `bun test catalog/scripts/push-bundle.test.ts` covers valid and invalid `revealScene` bundles
- [x] 3.3 Document the `revealScene` bundle schema and authoring rules in `.agents/skills/postcard-theme/SKILL.md` and `.agents/skills/postcard-world-builder/SKILL.md`, and run `bun catalog/scripts/push-bundle.ts <bundle> --validate` across all 7 existing bundles in `catalog/bundles/` to verify zero regressions

## 4. Integration & End-to-End Verification

- [x] 4.1 Run `make verify` (Go tests, web tests, bundle CLI tests, lint, and production builds) and confirm all checks exit 0
- [x] 4.2 Verify all 7 existing bundles (`cozy-christmas`, `cozy-christmas-cats`, `hong-kong`, `hong-kong-neon`, `stillness-and-warmth`, `midnight-champagne`, `late-december-table`), Skip, `prefers-reduced-motion`, muted playback, failed-asset fallback, and an already-published `/p/[slug]` postcard, and report what changed, which scene/SFX assets remain missing per bundle, and anything that could not be tested
