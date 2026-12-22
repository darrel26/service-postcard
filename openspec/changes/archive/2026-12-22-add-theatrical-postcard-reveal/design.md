# Design

## Context

See [proposal.md](proposal.md) for motivation and scope.

Today, [EnvelopeScene.tsx](../../../web/src/components/stationery/EnvelopeScene.tsx) renders a single ~0.7s wax-seal break + flap-open choreography whose visual personality is inferred from hardcoded slug string matching in [motion-presets.ts](../../../web/src/lib/motion-presets.ts). Published postcards store a frozen `theme_json` snapshot in `postcards`, and `handleGetPostcard` in [router.go](../../../api/internal/http/router.go) returns only that row without consulting `theme_worlds`. Existing catalog bundles under `catalog/bundles/` contain `textures/`, `stickers/`, and optional `audio/`, but none currently ship multi-layer scene art or 3–4s reveal sound effects.

Constraints from `PRODUCT.md` and the theatrical reveal brief:
- The postcard is always the destination (~4 seconds total); zero-signup Attender flow; part of the core postcard (not a paid/complimentary add-on).
- Already-published `/p/[slug]` links must pick up Theme World reveal upgrades without rewriting stored postcard rows or altering any host-frozen fields.
- Mobile portrait & in-app browsers first: animate `transform` and `opacity` via `motion/react` (no WebGL).
- Strict accessibility: visible keyboard-accessible `Skip` from beat 1, explicit `prefers-reduced-motion` crossfade branch, `<= 3` flashes/sec cap, gesture-started audio that works muted and never talks over host audio.
- Catalog-configurable so future Theme Worlds need no redeploy; supply/license assets cleanly and document missing assets rather than inventing placeholders.

## Goals / Non-Goals

**Goals:**
- Define a compact, declarative `RevealSceneConfig` schema inside `ThemeWorldConfig` (and `bundle.json`) that expresses a 5-beat (~4s) directed reveal using reusable `motion/react` primitives.
- Resolve live `revealScene` from `theme_worlds` at read time on `GET /api/v1/postcards/{slug}` so published postcards upgrade automatically with zero DB migration.
- Build a compositor-only (`transform`, `opacity`) `TheatricalRevealScene` orchestrator with non-blocking preloading, instant Skip, explicit `prefers-reduced-motion` crossfade, flash-rate clamping, audio crossfade handoff, and automatic fallback to `EnvelopeScene` on missing config or failed asset loads.
- Extend `catalog/scripts/push-bundle.ts` and `/admin` (`ThemeWorldsManager`) to validate, upload, and manage `revealScene` assets and metadata.
- Document exact scene directions and missing-asset inventories for all 7 existing bundles (`cozy-christmas`, `cozy-christmas-cats`, `hong-kong`, `hong-kong-neon`, `stillness-and-warmth`, plus `midnight-champagne` and `late-december-table`).

**Non-Goals:**
- Rewriting or migrating existing rows in `postcards`.
- Adding WebGL, Three.js, or video-based reveal cutscenes.
- Modifying `frameShape`, `innerBorder`, or `motionMood` card-face craft (tracked as a separate follow-up change).
- Inventing or fabricating unlicensed art or SFX files in `catalog/bundles/`.

## Decisions

### 1. Read-Time Theme World `revealScene` Overlay on `GET /api/v1/postcards/{slug}`
- **Decision:** Keep `postcards.theme_json` completely untouched in Postgres. In `handleGetPostcard` (Go API), extract `themeWorldSlug` from `card.ThemeJSON`, query `theme_worlds` by slug for a published/existing row, extract only `config.revealScene` (if present), and attach it as an optional top-level `revealScene` field on the public postcard JSON response.
- **Rationale:** Satisfies "upgrade published `/p/[slug]` links through the Theme World without regenerating or rewriting stored postcard records" while preserving the invariant that host-frozen text, photo, stickers, surface palette, envelope, audio, and ambient effect never drift.
- **Alternatives considered:**
  - *Mutating `postcards.theme_json` via SQL migration*: Rejected — violates the explicit no-migration rule and creates drift risk on host-frozen fields.
  - *Fetching `/api/v1/catalog` on the client for every `/p/[slug]` visit*: Rejected — wastes mobile bandwidth downloading all published themes/fonts/stickers just to get one `revealScene`.

### 2. Declarative `RevealSceneConfig` Schema (Composable Primitives, No Hardcoded Slug Branches)
- **Decision:** Add optional `revealScene` to `ThemeWorldConfig`:
  ```ts
  export type RevealBreakEffect =
    | "frost-spread"
    | "paw-swat"
    | "paper-part"
    | "neon-ignite"
    | "wax-soften";

  export type RevealCameraMove =
    | "push-through"
    | "push-then-pan"
    | "pan-horizontal"
    | "forward-glide"
    | "still-drift";

  export type RevealSignatureMoment =
    | "window-open"
    | "wipe-across"
    | "parallax-glide"
    | "staggered-glow"
    | "single-drift";

  export interface RevealSceneLayer {
    id: string;
    imageUrl: string;          // bundle.json uses imagePath -> uploaded to imageUrl
    depth: number;             // 0 (far backdrop) .. 3 (foreground)
    enterFrom?: "center" | "left" | "right" | "top" | "bottom";
    opacity?: number;          // 0..1
    staggerOrder?: number;     // used by staggered-glow (enforced >= 400ms step)
  }

  export interface RevealSceneConfig {
    version: 1;
    direction: string;         // 1-sentence creative direction
    durationMs?: number;       // default 4000, clamped [2400, 4800]
    breakEffect: RevealBreakEffect;
    cameraMove: RevealCameraMove;
    signatureMoment: RevealSignatureMoment;
    backdropColor?: string;    // dim/vignette tint during Close-up & Crossing
    leakColor?: string;        // world light/weather leak color during Break
    layers: RevealSceneLayer[]; // 1..4 layers (validated <= 4)
    sfxAudioUrl?: string;      // bundle.json uses sfxAudioPath -> uploaded to sfxAudioUrl
    sfxTitle?: string;
    beatDurationsMs?: {        // optional per-beat tuning; order is fixed
      closeUp?: number;        // default 600
      break?: number;          // default 600
      crossing?: number;       // default 800
      establishing?: number;   // default 1200
      landing?: number;        // default 800
    };
  }
  ```
- **Rationale:** Any future Theme World can compose its own 1-sentence idea, camera move, break effect, signature moment, up to 4 art layers, and optional SFX purely through catalog data (`bundle.json` or `/admin`) with zero app redeploy. Adding a brand-new primitive later only requires adding one enum case in `TheatricalRevealScene.tsx` + backend/CLI enum lists.
- **Alternatives considered:**
  - *Per-theme bespoke React components keyed by slug*: Rejected — requires code deploys for every new Theme World.
  - *Lottie / Rive / Canvas / WebGL*: Rejected — heavier mobile bundle, harder to author in catalog bundles, and WebGL is explicitly out of scope.

### 3. Five-Beat State Machine, Preloading, and Graceful Fallback
- **Decision:** Maintain an explicit beat state machine in `TheatricalRevealScene`:
  `sealed` → `close-up` → `break` → `crossing` → `establishing` → `landing` → `revealed` (plus `skipped` / `reduced-crossfade`).
  - While `sealed`, preload all `revealScene.layers[].imageUrl` using `new Image()` in a non-blocking `useEffect`. Track status: `loading | ready | failed`.
  - If the user taps the seal while `status === "failed"` (or `revealScene` is absent, or `layers.length === 0`), immediately delegate to the existing `EnvelopeScene` unseal path.
  - If the user taps the seal while `status === "loading"`, wait at most a short grace window (e.g., during the 600ms Close-up beat); if layers are still not ready before `crossing`, gracefully fall back to `EnvelopeScene` so the reveal never stalls or shows broken images.
  - When `prefersReduced` is `true`, branch explicitly on tap to a 250ms opacity crossfade directly from sealed envelope to the revealed postcard — never entering the 5-beat timeline.
  - Render a visible, keyboard-accessible `<button>Skip</button>` (`min-h-11`, high-contrast pill, `aria-label="Skip reveal animation"`) from beat 1 (`close-up`) through `landing`. Activating Skip clears pending beat timers, stops/fades reveal SFX, triggers host audio handoff, and jumps directly to `revealed`.
- **Rationale:** Guarantees the envelope is never blocked on slow networks, reduced motion is deterministic regardless of `<MotionConfig>`, and Skip works instantaneously for repeat viewers and keyboard users.

### 4. Photosensitive Flash-Rate Safety (`<= 3` flashes/second)
- **Decision:** Enforce flash-rate safety at two layers:
  1. **Runtime engine (`staggered-glow` & `neon-ignite`)**: Every neon sign/layer transition uses a smooth monotonic fade-in (`duration >= 380ms`, `stagger >= 400ms` between layers) with zero rapid strobe/flicker keyframes, guaranteeing at most 2.5 state changes/second (strictly `< 3` flashes/sec).
  2. **Validation (`api/internal/http/catalog.go` & `catalog/scripts/push-bundle.ts`)**: Clamp `beatDurationsMs` and `durationMs` to safe minimums (`durationMs >= 2400`, `establishing >= 800`) so no catalog config can compress transitions above 3 flashes/sec.

### 5. Gesture-Started Audio & Host Audio Crossfade Handoff
- **Decision:** On the wax-seal tap gesture:
  - If `revealScene.sfxAudioUrl` is configured, start an internal `<audio>` element synchronously inside the tap handler (`volume = 0.7`, non-looping).
  - If the postcard also has `audio.kind === "uploaded"` (`ThemeAudioPlayer`), pre-unlock `ThemeAudioPlayer` synchronously inside the same tap gesture at `volume = 0` (so iOS Safari / WhatsApp / Instagram in-app browsers grant playback permission), then ramp `sfx` down (`0.7 → 0`) and `ThemeAudioPlayer` up (`0 → targetVolume`) over ~500ms at Beat 5 (`landing`) — or immediately on `Skip`.
  - If `sfxAudioUrl` fails, is absent, or audio is muted/blocked, swallow errors silently and proceed without stalling the visual scene.
- **Rationale:** Satisfies mobile autoplay policies ("start sound only from the seal tap") while guaranteeing reveal SFX never talks over the host's attached music.

### 6. Scene Directions & Asset Status for Existing 7 Bundles

| Bundle | 1-Sentence Direction | Break / Camera / Signature | Asset Status (as of proposal) |
| --- | --- | --- | --- |
| `cozy-christmas` | Frost spreads across the seal, then a window opens onto a firelit room. | `frost-spread` / `push-through` / `window-open` | **Missing:** 3–4 scene layers (frost vignette, window frame, firelit hearth) + fire crackle SFX. |
| `cozy-christmas-cats` | A playful paw swats the seal and a cat walks across to wipe in the warm room. | `paw-swat` / `push-then-pan` / `wipe-across` | **Missing:** 3–4 scene layers (paw swat, walking cat wipe, cozy room) + soft meow SFX. |
| `hong-kong` | A harbour crossing glides sideways past a paper-layer Victoria skyline. | `paper-part` / `pan-horizontal` / `parallax-glide` | **Missing:** 3–4 paper-cut skyline/harbour layers + ferry horn SFX. |
| `hong-kong-neon` | Neon signs switch on one by one along a rain-slick Kowloon street. | `neon-ignite` / `forward-glide` / `staggered-glow` | **Missing:** wet street backdrop + 2–3 isolated neon sign layers + electric hum SFX. |
| `stillness-and-warmth` | Wax softens as warm light crosses cotton paper and a single leaf drifts down. | `wax-soften` / `still-drift` / `single-drift` | **Missing:** warm light-wash layer + single leaf sprite + quiet room tone SFX. |
| `midnight-champagne` | Midnight velvet parts to reveal rising golden bubbles and a starlit toast. | `paper-part` / `forward-glide` / `parallax-glide` | **Missing:** velvet curtain/starlit layers + glass-clink/effervescence SFX *(falls back cleanly to current reveal until supplied)*. |
| `late-december-table` | Candlelight warms the linen edge and opens onto a quiet winter supper table. | `wax-soften` / `push-through` / `window-open` | **Missing:** candle-glow & winter table layers + soft room/hearth SFX *(falls back cleanly to current reveal until supplied)*. |

*(Per policy, no placeholder/unlicensed art or SFX will be invented during implementation; bundles without supplied scene assets continue falling back cleanly to `EnvelopeScene` until licensed/authored assets are added.)*

## Risks / Trade-offs

- **iOS/in-app browser dual-audio volume ramping** → On iOS Safari, `HTMLMediaElement.volume` is read-only (always 1.0). Mitigation: use Web Audio API `GainNode` (resumed inside the seal tap gesture) for smooth crossfading when supported, with a clean sequential fallback (stop SFX → start host audio, or skip SFX when host audio is attached) if Web Audio is unavailable.
- **Large PNG scene layers slowing mobile reveal** → Mitigation: enforce existing 5 MB image cap in upload/CLI, recommend WebP <= 300 KB per layer in authoring skills, preload non-blockingly while sealed, and fall back to `EnvelopeScene` if layers aren't ready before Crossing.
- **Extra DB query on `GET /api/v1/postcards/{slug}`** → Mitigation: single indexed lookup on `theme_worlds(slug)` (already `UNIQUE` indexed), optional and fail-open (if theme lookup fails or returns not found, return the postcard with `revealScene: undefined` rather than failing the request).
- **Bundle authoring ergonomics** → Mitigation: update `.agents/skills/postcard-theme/SKILL.md` and `postcard-world-builder/SKILL.md` with the `revealScene` contract so future worlds author scene assets and validate them offline in one pass.

## Migration Plan

1. **Zero-downtime deploy**: No SQL schema migration needed (`theme_worlds.config_json` is already JSON text; `postcards` is untouched).
2. **Backend first (or simultaneous)**: Deploy Go API returning optional `revealScene` on `GET /api/v1/postcards/{slug}` and validating `revealScene` on admin Theme World writes. Older frontends ignore the extra JSON field.
3. **Frontend & CLI**: Deploy `TheatricalRevealScene` + `ThemeWorldsManager` + `push-bundle.ts`. Existing postcards without `revealScene` continue using `EnvelopeScene`.
4. **Catalog rollout**: As supplied/licensed scene layers & SFX are added to each bundle, push via `bun catalog/scripts/push-bundle.ts` — already-published `/p/[slug]` links immediately pick up the upgrade.
5. **Rollback**: Removing `revealScene` from a Theme World in `/admin` (or reverting the frontend) instantaneously restores `EnvelopeScene` with zero data loss.
