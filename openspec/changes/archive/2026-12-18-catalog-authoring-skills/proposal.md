## Why

`service-postcard` now supports a database-backed backoffice catalog for Theme Worlds, Sticker Packs, and Fonts, but authoring new content manually through forms or by editing Go seed code is error-prone and risks drifting from the postcard studio's visual, typography, contrast, and asset-safety standards. Introducing a portable bundle format, an idempotent validation/push script, and four focused agent skills lets creators author cohesive fonts, sticker packs, themes, and full theme worlds repeatably without modifying application code.

## What Changes

- Define a unified portable bundle layout under `catalog/bundles/<slug>/` (`bundle.json` + `./assets/...`) supporting standalone fonts, sticker packs, theme worlds, or combined multi-asset worlds.
- Add a Bun-based validation and idempotent push CLI (`catalog/scripts/push-bundle.ts`) with offline validation (`--validate` / `--dry-run`) and idempotent Admin API publishing (upload local assets, upsert Fonts → Sticker Packs + Stickers → Theme Worlds, optional `--status` override, optional `--prune-stickers`, env-based `POSTCARD_ADMIN_TOKEN`).
- Add four agent skills under `.agents/skills/`:
  - `postcard-font`: Author Google Fonts or custom `.woff2` font bundles with family/weight verification and binary checks.
  - `postcard-sticker-pack`: Author sticker pack bundles supporting both user-supplied assets and generated transparent PNG/WebP cutouts with scale/tilt calibration.
  - `postcard-theme`: Author Theme World bundles with cohesive art direction, WCAG contrast checks, envelope/wax/layout/ambient/audio/motion configuration, and optional texture/liner/emblem/sprite assets.
  - `postcard-world-builder`: Umbrella orchestrator that takes a theme concept and coordinates `postcard-font`, `postcard-sticker-pack`, and `postcard-theme` into one cross-referenced portable bundle.
- Register the new skills in `openspec/config.yaml` and add convenience `Makefile` targets for validating and pushing bundles.

## Capabilities

### New Capabilities
- `catalog-authoring-bundles`: Portable catalog bundle manifest format, offline validation rules, idempotent Admin API push CLI, and four repo agent skills for authoring fonts, sticker packs, theme worlds, and complete themed kits.

### Modified Capabilities
<!-- None: existing backoffice-catalog, postcard-studio, and secure-media-upload requirements remain unchanged. -->

## Impact

- **New directories/files**:
  - `catalog/scripts/push-bundle.ts` and `catalog/scripts/push-bundle.test.ts`
  - `catalog/bundles/` (directory + schema/example reference)
  - `.agents/skills/postcard-font/SKILL.md`
  - `.agents/skills/postcard-sticker-pack/SKILL.md`
  - `.agents/skills/postcard-theme/SKILL.md`
  - `.agents/skills/postcard-world-builder/SKILL.md`
- **Modified files**:
  - `openspec/config.yaml` (document the 4 new skills)
  - `Makefile` (add `bundle-validate` and `bundle-push` targets)
- **Untouched**: No changes to `api/` Go code or `web/` Next.js application code; all publishing goes through existing `/api/v1/admin/*` endpoints.
