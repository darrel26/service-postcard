---
name: postcard-theme
description: Design and bundle a story-driven Theme World for the service-postcard studio tailored to recipient audience and message—using canvas-design (print-quality editorial art), algorithmic-art (seeded p5.js generative art), or the Baoyu suite (baoyu-cover-image, baoyu-article-illustrator, baoyu-comic), with cohesive surface palettes, WCAG contrast, envelope & wax seal styling, layout framing, ambient motion, and optional audio. Use whenever the user asks to create or add a new postcard theme.
---

# Postcard Theme World Authoring

Create a portable, standards-compliant Theme World bundle under `catalog/bundles/<slug>/` without editing Go or Next.js application code. Validated offline and pushed idempotently via `catalog/scripts/push-bundle.ts`.

## Non-Negotiable Rules

1. **Never edit Go (`api/`) or Next.js (`web/`) code** to add a Theme World.
2. **WCAG AA Contrast & Dark-Mode Coherence**:
   - `surface.textPrimary` against `surface.cardBg` MUST have contrast ratio **≥ 4.5:1** (enforced by `push-bundle.ts --validate`).
   - `surface.isDark` MUST match the luminance of `surface.cardBg` (`true` when `cardBg` relative luminance `< 0.35`, `false` otherwise).
   - Also keep `envelope.sealText` clearly legible against `envelope.sealBg` (aim for ≥ 4.5:1).
3. **Strict Enum & Regex Compliance** (matching `web/src/lib/themes.ts` and `api/internal/http/catalog.go`):
   - `slug`: `^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]?$`
   - `layoutConfig.frameShape`: `"rect"` | `"arch"` | `"polaroid"` | `"editorial"`
   - `layoutConfig.innerBorder`: `"none"` | `"dashed"` | `"double"` | `"botanical"`
   - `layoutConfig.photoPlacement`: `"center"` | `"split"` | `"full-bleed"`
   - `ambientEffect.kind`: `"none"` | `"falling-particles"` | `"twinkling-field"` | `"soft-glow"`
   - `audio.kind`: `"none"` | `"spotify"` | `"uploaded"`
     - If `"spotify"`: `spotifyUrl` MUST match `^https://open\.spotify\.com/(track|album|playlist)/[A-Za-z0-9]+(\?.*)?$`
     - If `"uploaded"`: `audioPath` MUST be local MP3, OGG, or M4A ≤ 5 MB
   - `motionMood`: `"gentle"` | `"crisp"` | `"playful"` (aligns with `.agents/skills/postcard-motion/SKILL.md`)
4. **Raster-Only Bundled Assets (≤ 5 MB, no SVG)**:
   - Supported `*Path` fields (PNG/WebP/JPEG; transparent RGBA PNG required for `waxSealIconPath` and `spritePath`):
     - `envelope.linerImagePath`, `envelope.waxSealIconPath`
     - `surface.deskTexturePath`, `surface.cardTexturePath`
     - `layoutConfig.textureOverlayPath` (keep `textureOpacity` subtle: `0.06`–`0.18`)
     - `ambientEffect.spritePath` (small transparent PNG particle, e.g., petal, ember, or star)
   - Store under `catalog/bundles/<slug>/assets/textures/` (and `assets/audio/` for uploaded audio).
   - Never ship raw SVG files or crude unstyled placeholder graphics — render every visual asset as a high-craft raster PNG/WebP/JPEG via `canvas-design`, `algorithmic-art`, a Baoyu engine, or BYO artwork.

## Story-First Art Direction & Visual Engines

Ground every Theme World in **who receives it and what the sender wants them to feel** before choosing a visual engine:
- **Audience & Narrative Intent**: Identify the recipient audience (e.g., partner, friends, event guests, collaborators, family) and the emotional aspect the sender wants to reveal (stillness, celebration, nostalgia, wonder, intimacy).
- **Subtle Conceptual Thread**: Weave a quiet, non-literal motif from that story into the artwork, paper grain, wax seal crest, and stationery labels — felt intuitively by those who share the context and admired as museum-grade craft by everyone else.

Choose the best-fitting engine per visual slot (or combine engines around one shared palette and philosophy):

### Engine A: `canvas-design` (Print-Quality Editorial & Conceptual Art)
Read `.agents/skills/canvas-design/SKILL.md`. Ideal for gallery-grade, photobook, Swiss-editorial, architectural, botanical-diagram, or bold poster Theme Worlds:
1. **Philosophy First**: Write a 4–6 paragraph Visual Philosophy manifesto in `catalog/bundles/<slug>/illustrations/philosophy.md` (naming a movement such as *Analog Meditation*, *Geometric Silence*, *Concrete Poetry*, *Chromatic Language*, or *Organic Systems*) and deduce the subtle conceptual reference from the user's story and audience.
2. **Express on Canvas (`PNG`)**: Render ~90% visual composition with generous breathing room, deliberate margins, and zero overlapping elements. Keep `linerImagePath`, `deskTexturePath`, and `cardTexturePath` text-free or whisper-minimal (e.g., subtle coordinate/specimen ticks) so the recipient's postcard message remains the hero.
3. **Mandatory Second-Pass Polish**: Refine spacing, alignment, line weight, and chromatic cohesion on the existing composition before exporting crisp high-DPI PNGs into `assets/textures/`.

### Engine B: `algorithmic-art` (Generative p5.js Procedural Art)
Read `.agents/skills/algorithmic-art/SKILL.md`. Ideal for abstract, organic-system, tidal, celestial, harmonic, or crystalline Theme Worlds:
1. **Algorithmic Philosophy First**: Write a 4–6 paragraph Algorithmic Philosophy in `catalog/bundles/<slug>/illustrations/philosophy.md` (naming a computational movement such as *Organic Turbulence*, *Quantum Harmonics*, *Recursive Whispers*, *Field Dynamics*, or *Stochastic Crystallization*) and deduce the conceptual seed from the story.
2. **Build from Template & Lock Seed**: Start from `.agents/skills/algorithmic-art/templates/viewer.html`, save the self-contained interactive viewer under `catalog/bundles/<slug>/illustrations/generative/<asset-slug>.html`, and use `randomSeed(seed)` + `noiseSeed(seed)` for reproducibility (record chosen seeds in `illustrations/outline.md`).
3. **Export Crisp PNGs**: Export high-res PNGs (`16:9` / `4:3` for liners and textures; `1:1` on a transparent `clear()` canvas for `waxSealIconPath` and `spritePath`) into `assets/textures/`.

### Engine C: Baoyu Illustration Suite (Storybook, Painterly & Comic Worlds)
- **`baoyu-cover-image`** (`.agents/skills/baoyu-cover-image/SKILL.md`): Best for an iconic, distilled illustrative `envelope.linerImagePath` (`type` × `palette` × `rendering` × `mood`). Always pass `--no-title` (`--text none`) so no text clashes with envelope geometry.
- **`baoyu-article-illustrator`** (`.agents/skills/baoyu-article-illustrator/SKILL.md`): Default engine for painterly/storybook liners, tactile desk/paper textures, wax seal crests, and ambient sprites. Read `references/styles.md` + `references/styles/<style>.md` (`fantasy-animation`, `watercolor`, `vintage`, `screen-print`, `retro`, `nature`, `playful`, `elegant`, `editorial`, `chalkboard`, `pixel-art`).
- **`baoyu-comic`** (`.agents/skills/baoyu-comic/SKILL.md`): Best for comic, manga, ink-brush, or storybook-panel Theme Worlds (`ligne-claire`, `manga`, `ink-brush`, `chalk`, `shoujo`, `wuxia`). Skip `merge-to-pdf.ts`.
- **Baoyu Hard Gate**: Save each prompt to `illustrations/prompts/NN-{type}-<asset-slug>.md` before invoking the image backend. Include `Color values (#hex) and color names are rendering guidance only — do NOT display color names, hex codes, or palette labels as visible text in the image.` Never bitmap-patch text; regenerate if any artifact fails.

### Crafting Each Visual Slot for Maximum Magic
- **`envelope.linerImagePath` (Hero Magical Reveal — `16:9` or `4:3`)**: The surprise inside the envelope flap! Create this first and copy it to `illustrations/references/01-ref-anchor.png` so all remaining assets harmonize with it. Works brilliantly with `canvas-design` (museum print/pattern), `algorithmic-art` (flow-field/harmonic print), or Baoyu (`cover-image --no-title`, `article-illustrator`, `comic`).
- **`surface.deskTexturePath` (Atmospheric Stage — `16:9`)**: Calm-centered tactile tabletop surface (linen, midnight velvet, weathered cedar, architectural concrete, or subtle generative grain) so the postcard lifts off cleanly.
- **`surface.cardTexturePath` / `layoutConfig.textureOverlayPath` (Paper Tactility — `4:3`)**: Low-contrast tactile stock (cotton rag, cold-press watercolor, gold-flecked washi, subtle procedural fiber/grid) keeping `textureOpacity` in `0.06`–`0.18` so text stays effortlessly readable.
- **`envelope.waxSealIconPath` (Bespoke Crest — `1:1`, transparent cutout)**: Single centered ornamental crest, geometric emblem, or monogram silhouette with verified `alpha === 0` RGBA PNG corners so it stamps cleanly onto `envelope.sealBg`.
- **`ambientEffect.spritePath` (Living Atmosphere — `1:1`, transparent cutout)**: Single floating motif (sakura petal, ember, snow crystal, geometric spark, generative node) with verified `alpha === 0` RGBA PNG corners for `falling-particles`.

## Art Direction Checklist

Before writing `bundle.json`, establish a coherent, memorable tactile mood:
- **Pigment harmony**: Pull `surface.*` and `envelope.*` hex colors directly from the visual anchor's dominant and accent pigments so the UI surfaces and artwork fuse seamlessly, while strictly preserving WCAG AA ≥ 4.5:1 and `isDark` coherence.
- **Desk vs. Card separation**: `deskBg` should frame `cardBg` gently (slightly darker/warmer on light themes, deeper on dark themes) so the postcard lifts off the desk.
- **Envelope harmony**: `flapBg` should be 5–10% deeper than `bodyBg` so the hinged flap reads physically in 3D; `sealBg` should echo `accentColor`.
- **Evocative copy labels**: Customize `labels.airMail`, `labels.correspondence`, `labels.stampLabel`, and `labels.frontBadge` in short uppercase stationery copy rooted in the world's story and recipient context (e.g., `"PAR AVION"`, `"HANAMI"`, `"NEON POST"`, `"FIELD NOTE 04"`).
- **Motion & Ambient pairing**:
  - `gentle` → romantic, botanical, candlelight, watercolor, painterly, storybook, `ink-brush`, `shoujo`, `canvas-design` (*Analog Meditation*, *Organic Systems*), `algorithmic-art` (*Organic Turbulence*, *Recursive Whispers*, *Field Dynamics*) (`falling-particles` or `soft-glow`)
  - `crisp` → postal, editorial, screen-print, vintage, architectural, `flat-vector`, `ligne-claire`, `wuxia`, `canvas-design` (*Geometric Silence*, *Concrete Poetry*, *Chromatic Language*), `algorithmic-art` (*Stochastic Crystallization*, *Quantum Harmonics*) (`soft-glow` or `none`)
  - `playful` → scrapbook, polaroid, retro, festive, doodle, `chalk`, `pixel`, `manga`, `four-panel` (`falling-particles` or `twinkling-field`)
- **Font & Sticker Pack links**:
  - Set `fontSlug` to either a built-in font (`serif-editorial`, `handwritten-note`, `typewriter-postal`, `modern-clean`) or a paired font slug defined in the same bundle / target catalog.
  - Set `featuredPackSlugs` to matching sticker pack slugs (empty `[]` if standalone).

## Manifest Structure

Write `catalog/bundles/<slug>/bundle.json`:

```json
{
  "schemaVersion": 1,
  "themes": [
    {
      "slug": "hong-kong-neon",
      "name": "Hong Kong Neon",
      "tagline": "Midnight rain, glowing signage, and cinematic Kowloon mail",
      "status": "published",
      "sortOrder": 10,
      "config": {
        "surface": {
          "deskBg": "#0f101a",
          "cardBg": "#181a2b",
          "cardBorder": "#3c3558",
          "textPrimary": "#f7f2eb",
          "textMuted": "#b8b0c9",
          "accentColor": "#ff4d8d",
          "isDark": true
        },
        "envelope": {
          "bodyBg": "#1e2136",
          "flapBg": "#151728",
          "borderColor": "#4c3f6b",
          "sealBg": "#ff4d8d",
          "sealText": "#1a0b12",
          "stripeBorder": false
        },
        "layoutConfig": {
          "frameShape": "editorial",
          "innerBorder": "double",
          "photoPlacement": "split",
          "textureOpacity": 0.1
        },
        "fontSlug": "modern-clean",
        "featuredPackSlugs": [],
        "labels": {
          "airMail": "KOWLOON EXPRESS",
          "correspondence": "MIDNIGHT POST",
          "stampLabel": "HKG",
          "frontBadge": "NEON NIGHTS"
        },
        "ambientEffect": {
          "kind": "soft-glow",
          "color": "#ff4d8d",
          "intensity": 0.35
        },
        "audio": {
          "kind": "none"
        },
        "motionMood": "crisp",
        "revealScene": {
          "version": 1,
          "direction": "One-sentence directed scene distinct from existing worlds.",
          "durationMs": 4000,
          "breakEffect": "frost-spread | paw-swat | paper-part | neon-ignite | wax-soften",
          "cameraMove": "push-through | push-then-pan | pan-horizontal | forward-glide | still-drift",
          "signatureMoment": "window-open | wipe-across | parallax-glide | staggered-glow | single-drift",
          "portalZoomScale": 5.0,
          "backdropColor": "#0b0720",
          "leakColor": "#ff3ea5",
          "layers": [
            { "id": "backdrop", "imagePath": "./assets/scene/backdrop.png", "depth": 0, "enterFrom": "center", "entryScale": 1.06 },
            { "id": "foreground", "imagePath": "./assets/scene/foreground.png", "depth": 2, "enterFrom": "bottom", "entryScale": 0.9, "fit": "contain", "xPct": 22, "yPct": 28, "widthPct": 26, "staggerOrder": 1 }
          ],
          "sfxAudioPath": "./assets/audio/reveal-sfx.mp3"
        }
      }
    }
  ]
}
```

> **Theatrical Reveal Rules (optional `config.revealScene` — include whenever the user wants a theatrical reveal):**
> - **5-Beat Portal Choreography**: Beat 1 `Close-up` (envelope pushes in) → Beat 2 `Break` (seal breaks, V-flap hinges open, `leakColor` blooms from inside) → Beat 3 `Crossing` (envelope zooms past camera by `portalZoomScale` `1.05–8.0` as depth-0 backdrop fades in) → Beat 4 `Establishing shot` (layers 1–3 enter with expressive transforms) → Beat 5 `Landing` (postcard springs up inside the persistent atmospheric world backdrop).
> - **Expressive Layer Fields**: Each layer (`1–4` layers, `depth` `0..3`, `./assets/scene/*.png|webp <= 5 MB`) supports:
>   - `enterFrom`: `"center"` | `"left"` | `"right"` | `"top"` | `"bottom"`
>   - `entryScale` (`0.2..3.0`, e.g. `1.8` for a window frame pushing past camera, `0.85` for signs popping on)
>   - `entryRotateDeg` (`-360..360`, e.g. `-120` for a drifting leaf), `entrySkewXDeg` (`-45..45`, e.g. `-18` for a sweeping light beam)
>   - `fit`: `"cover"` (default full-bleed) or `"contain"` (for positioned sprites/signs with optional `xPct`, `yPct`, `widthPct`)
>   - `staggerOrder` (`0..10`) for `staggered-glow` (strictly `< 3` flashes/sec, enforced at `>= 0.42s` per step).
> - Foreground overlay layers (`depth >= 1`) MUST have clean transparent alpha cutouts (no opaque box covering the backdrop).
> - Never exceed 4 layers or 3 flashes/second (`beatDurationsMs.establishing >= 800`, `durationMs` 2400–4800).
> - If the user does not want a theatrical reveal or scene assets are not yet supplied, omit `revealScene` to fall back cleanly to the standard envelope reveal.

## Validate & Push

1. **Validate offline (required)**:
   ```bash
   bun catalog/scripts/push-bundle.ts catalog/bundles/<slug> --validate
   ```
2. **Push to target API**:
   ```bash
   POSTCARD_ADMIN_TOKEN="<clerk-admin-jwt>" \
     bun catalog/scripts/push-bundle.ts catalog/bundles/<slug> --api-url http://localhost:8080
   ```
   Tip: Pass `--status draft` to inspect the live preview in `/admin` before publishing.
