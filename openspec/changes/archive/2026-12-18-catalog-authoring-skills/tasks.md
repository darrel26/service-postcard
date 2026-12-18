## 1. Bundle Schema & CLI Validator/Pusher

- [x] 1.1 Create `catalog/scripts/push-bundle.ts` defining the unified `BundleManifest` TypeScript types (`schemaVersion: 1`, `fonts`, `stickerPacks`, `themes`) and CLI argument parser (`<bundle-dir>`, `--validate`, `--dry-run`, `--api-url`, `--status`, `--prune-stickers`)
- [x] 1.2 Implement offline bundle validation in `catalog/scripts/push-bundle.ts`: slug regex, enum checks (`frameShape`, `innerBorder`, `photoPlacement`, `motionMood`, `ambientEffect.kind`, `audio.kind`), Spotify URL regex, sticker scale/tilt bounds, path-traversal guard for `*Path` fields, magic-byte + size-cap checks (JPEG/PNG/WebP ≤ 5 MB, WOFF2 ≤ 2 MB, MP3/OGG/M4A ≤ 5 MB, rejecting SVG), WCAG AA contrast (`>= 4.5:1`) and `isDark` luminance check, and internal reference checks
- [x] 1.3 Implement idempotent Admin API publishing in `catalog/scripts/push-bundle.ts`: fail-fast `POSTCARD_ADMIN_TOKEN` check, local asset upload via `/api/v1/admin/uploads/{image|font|audio}` mapping `*Path` → `*Url` (plus sticker `width`/`height`), dependency-ordered upsert (Fonts → Sticker Packs + Stickers matched by `label` → Theme Worlds), `--status` override, and opt-in `--prune-stickers`
- [x] 1.4 Write unit tests in `catalog/scripts/push-bundle.test.ts` covering valid/invalid manifests, path traversal rejection, magic-byte & size validation, WCAG contrast/luminance checks, missing token fail-fast, and mocked HTTP first-push + re-push idempotency (runnable via `bun test catalog/scripts/push-bundle.test.ts`)

## 2. Authoring Skills

- [x] 2.1 Create `.agents/skills/postcard-font/SKILL.md` covering Google Fonts family/weight verification, custom `.woff2` checks (magic bytes, ≤ 2 MB, licensing), bundle generation under `catalog/bundles/<slug>/bundle.json`, and offline validation + push commands
- [x] 2.2 Create `.agents/skills/postcard-sticker-pack/SKILL.md` covering both BYO asset normalization and generated transparent PNG/WebP cutouts (SVG→PNG and AI image generation + alpha-transparency verification), `defaultScale` / `defaultTiltDeg` calibration, `coverPath` selection, bundle generation, and offline validation + push commands
- [x] 2.3 Create `.agents/skills/postcard-theme/SKILL.md` covering cohesive art direction (`surface` + WCAG contrast + `isDark`, `envelope` + wax seal, `layoutConfig`, `labels`, `ambientEffect`, `audio`, `motionMood`), optional texture/liner/wax/sprite/audio assets (BYO or generated), bundle generation, and offline validation + push commands
- [x] 2.4 Create `.agents/skills/postcard-world-builder/SKILL.md` orchestrating `postcard-font`, `postcard-sticker-pack`, and `postcard-theme` from a single theme prompt into one unified cross-referenced `catalog/bundles/<slug>/` bundle, ending with full offline validation and push instructions

## 3. Repository Integration & Verification

- [x] 3.1 Create `catalog/bundles/README.md` documenting the portable bundle layout, example `bundle.json`, and `POSTCARD_ADMIN_TOKEN` usage
- [x] 3.2 Update `openspec/config.yaml` to reference the four new catalog authoring skills and update `Makefile` with `bundle-validate` and `bundle-push` convenience targets
- [x] 3.3 Run `bun test catalog/scripts/push-bundle.test.ts` and validate a sample bundle offline with `bun catalog/scripts/push-bundle.ts <sample> --validate` to verify end-to-end correctness
