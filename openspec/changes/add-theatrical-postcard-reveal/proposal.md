# Proposal

## Why

Breaking the wax seal on a digital postcard currently plays a brief, uniform envelope opening with hardcoded slug-based particle tweaks rather than transporting the recipient into the Theme World's atmosphere. Making the wax-seal unseal a catalog-configurable, ~4-second directed theatrical reveal turns every shared link into a memorable portal into the theme's world — ending with the postcard in the guest's hands — while automatically upgrading already-published `/p/[slug]` postcards through their Theme World without migrating stored records or requiring redeploys for future worlds.

## What Changes

- **Catalog-configurable `revealScene` schema on Theme Worlds**: Add an optional `revealScene` configuration to `ThemeWorldConfig` (camera move primitive, break effect, up to 4 parallax art layers, signature moment primitive, optional reveal SFX, and per-beat timing overrides) managed through `/admin` and `catalog/bundles/<slug>/bundle.json` so new worlds need no code deploy.
- **Read-time Theme World reveal overlay for published postcards**: Update `GET /api/v1/postcards/{slug}` to look up the live Theme World's `revealScene` by `theme_json.themeWorldSlug` and attach it to the public postcard response without mutating stored postcard records or altering any host-frozen fields (text, photo, stickers, audio, ambient effect, RSVP data, slug, or host links).
- **5-beat theatrical reveal engine (`web/`)**: Implement a reusable `motion/react` reveal choreography (~4 seconds: Close-up → Break → Crossing → Establishing shot → Landing) optimized for mobile portrait and in-app browsers (`transform` and `opacity` only), with:
  - Non-blocking background preloading of scene assets while the envelope is sealed.
  - Visible, keyboard-accessible **Skip** control available from the start of the sequence.
  - Explicit `prefers-reduced-motion` branch that performs a short crossfade from seal to postcard (not relying solely on `<MotionConfig>`).
  - Hard photosensitive safety cap (`<= 3` flashes/second, especially for neon sign sequences).
  - Gesture-started reveal SFX that works silently when muted and crossfades cleanly into any host/theme attached audio at Landing without talking over it.
  - Automatic graceful fallback to the current `EnvelopeScene` whenever a Theme World has no `revealScene` or any scene asset fails to load.
- **Portable bundle CLI & Theme World direction**: Extend `catalog/scripts/push-bundle.ts` offline validation and upload pipeline for `revealScene` local layer images (`./assets/scene/...`) and reveal SFX (`./assets/audio/...`), and define distinct scene directions for existing Theme Worlds (`cozy-christmas`, `cozy-christmas-cats`, `hong-kong`, `hong-kong-neon`, `stillness-and-warmth`, plus `midnight-champagne` and `late-december-table`), documenting any missing art/SFX assets rather than inventing placeholders.

## Capabilities

### New Capabilities

*(None — this change extends existing reveal, backoffice catalog, and bundle authoring capabilities.)*

### Modified Capabilities

- `postcard-reveal`: Add catalog-driven 5-beat theatrical reveal choreography, live Theme World `revealScene` read-time resolution for already-published `/p/[slug]` postcards, Skip control, explicit `prefers-reduced-motion` crossfade branch, `< 3` flashes/sec cap, audio crossfade handoff with host audio, non-blocking asset preloading, and graceful fallback to the current envelope reveal.
- `backoffice-catalog`: Extend Theme World configuration schema and `/admin` management to support optional `revealScene` definitions (camera move, break effect, up to 4 layers, signature moment, optional reveal SFX) without code deploys.
- `catalog-authoring-bundles`: Extend `bundle.json` schema, offline validation (image/audio magic-byte, byte-cap, path-safety, and flash-rate/layer-count bounds), and idempotent Admin API push support for `revealScene` layer images and reveal SFX audio.

## Impact

- **Backend (`api/`)**: `api/internal/store/models.go`, `api/internal/store/postgres.go` / `catalog.go` (read-time lookup of `theme_worlds.config_json` by `themeWorldSlug`), `api/internal/http/router.go` (`handleGetPostcard` attaches live `revealScene` without rewriting DB rows), and `api/internal/http/catalog.go` (validate `revealScene` fields on admin Theme World create/update). No database schema migration required.
- **Frontend (`web/`)**: `web/src/lib/themes.ts` (TypeScript types & normalizer for `RevealSceneConfig`), `web/src/lib/api.ts` (`PostcardRecord.revealScene`), `web/src/components/stationery/TheatricalRevealScene.tsx` (new 5-beat `motion/react` primitive engine), `web/src/components/stationery/EnvelopeScene.tsx`, `web/src/components/stationery/ThemeAudioPlayer.tsx` (gesture unlock + Landing crossfade handoff), `web/src/components/reveal/PostcardRevealClient.tsx`, and `web/src/components/admin/ThemeWorldsManager.tsx`.
- **Catalog & Skills (`catalog/`, `.agents/skills/`)**: `catalog/scripts/push-bundle.ts`, `catalog/scripts/push-bundle.test.ts`, existing `catalog/bundles/*/bundle.json` manifests (where supplied/licensed assets exist), and `.agents/skills/postcard-theme/SKILL.md` / `.agents/skills/postcard-world-builder/SKILL.md`.
- **Non-breaking & invariant-preserving**: Zero-signup Attender flow unchanged; theatrical reveal is part of the core postcard (not a paid/complimentary add-on); existing `/p/[slug]` postcards without scene data or with failed assets fall back seamlessly to the current envelope reveal.
