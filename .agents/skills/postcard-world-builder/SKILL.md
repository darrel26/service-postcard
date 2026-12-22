---
name: postcard-world-builder
description: End-to-end orchestrator that creates a complete, story-driven themed world for the service-postcard studio—tailored to the sender's audience and intended message, coordinating canvas-design (editorial print-quality art), algorithmic-art (seeded p5.js generative art), the Baoyu illustration suite (baoyu-cover-image, baoyu-article-illustrator, baoyu-comic), font, sticker pack, and Theme World into one unified portable bundle. Use whenever the user asks to create a full theme world, seasonal collection, or complete postcard kit from a theme or story idea.
---

# Postcard World Builder (End-to-End Orchestrator)

Build a complete, memorable, story-driven Theme World bundle (`catalog/bundles/<slug>/`) from a theme or narrative concept (e.g., *"Kyoto Sakura"*, *"90s Hong Kong Neon"*, *"Quiet Winter Letters"*, *"Tidal Harmonics"*), combining audience-aware art direction, editorial/generative/illustrated visuals, expressive typography, die-cut stickers, and tactile stationery into one portable bundle with zero application code changes.

## Skills Coordinated

Before executing each stage, read and follow the domain rules in the corresponding skill:
1. **Visual Art & Illustration Engines (pick one primary engine or combine cleanly per asset)**:
   - **Print-Quality Editorial & Conceptual Art** → `.agents/skills/canvas-design/SKILL.md` (2-step **Visual Philosophy → Canvas + refinement pass**: ~90% visual composition, minimal/sculptural typography; ideal for museum-grade, editorial, architectural, Swiss/photobook, or botanical-diagram `envelope.linerImagePath`, tactile paper/desk surfaces, bespoke `1:1` `coverPath`, and crisp editorial postal stamps or crests)
   - **Generative & Procedural Art (p5.js)** → `.agents/skills/algorithmic-art/SKILL.md` (2-step **Algorithmic Philosophy → seeded p5.js viewer** built from `templates/viewer.html`: ideal for flow-field, wave-interference, Voronoi/crystalline, recursive botanical, or starfield `envelope.linerImagePath`, non-repeating desk/paper textures, generative `coverPath`, and transparent procedural crests or ambient sprites)
   - **Distilled Illustrative Hero Art** → `.agents/skills/baoyu-cover-image/SKILL.md` (5-dimension `type × palette × rendering × text × mood`: ideal for an iconic illustrated `envelope.linerImagePath` with `--no-title` or bespoke `1:1` sticker pack `coverPath`)
   - **Multi-Asset Illustrated Worlds & Textures** → `.agents/skills/baoyu-article-illustrator/SKILL.md` (`Type × Style × Palette`: ideal for hand-painted/storybook liners, tactile desk/paper textures, general illustrated die-cut sticker sets, wax seal crests, and ambient particle sprites)
   - **Character-Driven & Comic Worlds** → `.agents/skills/baoyu-comic/SKILL.md` (`art × tone × layout` + character sheet: ideal for recurring-mascot sticker packs anchored by `characters/characters.png`, comic/manga/ink-brush/ligne-claire/shoujo/wuxia worlds, or comic-vignette liners; skip `merge-to-pdf.ts` for postcard bundles)
2. **Typography** → `.agents/skills/postcard-font/SKILL.md`
3. **Stickers** → `.agents/skills/postcard-sticker-pack/SKILL.md`
4. **Theme World** → `.agents/skills/postcard-theme/SKILL.md`

## Workflow

### Step 1: Audience, Story & Visual Philosophy Brief
Derive a clean slug (`<slug>`, e.g., `kyoto-sakura`) and ground the world in **meaning before aesthetics** — never start with generic clipart:
- **Recipient Audience**: Who will open this postcard? (e.g., intimate partner, close friends, wedding/event guests, creative peers, family elders, collectors). Let the audience calibrate restraint vs. playfulness, formality, and intimacy.
- **What the Sender Wants to Show**: What specific feeling, memory, or aspect of their world should the recipient experience when unsealing the envelope? (e.g., quiet gratitude after a shared trip, midnight urban longing, celebratory warmth, contemplative stillness).
- **Subtle Conceptual Thread (Canvas/Algorithmic DNA)**: Distill 1–2 non-literal symbolic motifs, sensory cues (time of day, light quality, tactile material), or quiet inside references woven invisibly into form, color, rhythm, and labels — sophisticated enough that anyone appreciates the art object while the intended recipient immediately feels the story.
- **Choose the Visual Engine(s) & Style** (match the engine to the story and audience; hybrid combinations are encouraged when anchored to one shared palette):
  - **Editorial / Museum / Print-Quality (`canvas-design`)** — author a 4–6 paragraph Visual Philosophy manifesto (`illustrations/philosophy.md`) naming a movement (e.g., *Analog Meditation*, *Geometric Silence*, *Concrete Poetry*, *Chromatic Language*, *Organic Systems*). Best when the sender wants restraint, gallery-grade craft, photobook stillness, poster boldness, or systematic/diagrammatic elegance.
  - **Abstract / Procedural / Living Systems (`algorithmic-art`)** — author a 4–6 paragraph Algorithmic Philosophy (`illustrations/philosophy.md`) naming a computational movement (e.g., *Organic Turbulence*, *Quantum Harmonics*, *Recursive Whispers*, *Field Dynamics*, *Stochastic Crystallization*). Best when the story expresses motion, tide, time, resonance, growth, or celestial wonder through mathematics and seeded variation.
  - **Illustrated Storybook / Atmospheric (`baoyu-article-illustrator`)** — read `.agents/skills/baoyu-article-illustrator/references/styles.md` + `references/styles/<style>.md` (`fantasy-animation`, `watercolor`, `vintage`, `screen-print`, `retro`, `playful`, `flat-doodle`, `warm`, `chalkboard`, `nature`, `elegant`, `sketch-notes`, `pixel-art`).
  - **Distilled Hero Art (`baoyu-cover-image`)** — read `references/types.md`, `references/palettes/`, `references/renderings/` (`--no-title` for liners).
  - **Comic / Manga / Mascot Worlds (`baoyu-comic`)** — read `references/art-styles/<style>.md`, `references/tones/<tone>.md`, or `references/presets/<preset>.md` (`ligne-claire`, `manga`, `shoujo`, `ink-brush`, `wuxia`, `concept-story`, `four-panel`, `chalk`).
- **Surface Palette & Motion**: Align light vs. dark (`isDark`), desk/card/envelope/accent hex tokens harmonized with the chosen philosophy/style, and `motionMood` (`gentle` | `crisp` | `playful`).
- **Typography**: Reuse a built-in font (`serif-editorial`, `handwritten-note`, `typewriter-postal`, `modern-clean`) or bundle a paired Google Font / `.woff2` font that amplifies the chosen visual worldview.
- **Asset Plan**: List the hero envelope liner, desk/paper textures, bespoke wax seal crest, ambient particle sprite, optional character sheet (if mascot-led), 5–8 storytelling stickers (BYO, `canvas-design`, `algorithmic-art`, or Baoyu), and **ask whether the user wants a 5-beat Theatrical Reveal (`config.revealScene`)** — if yes, plan 2–4 layered scene assets (`assets/scene/`: 1 portrait depth-0 backdrop + 1–3 transparent foreground/midground layers) plus `breakEffect`, `cameraMove`, `signatureMoment`, `portalZoomScale`, and `leakColor`.
- **Confirm Before Generating**: Confirm the audience/story angle, engine(s), aesthetic/algorithmic direction, palette, and asset plan with the user before generating assets unless the user explicitly asked to skip confirmation.

### Step 2: Create the Unified Bundle Directory
```text
catalog/bundles/<slug>/
  bundle.json
  illustrations/               # Reproducibility record (ignored by push-bundle.ts)
    outline.md                 # audience/story brief, engine(s), palette, seed(s), asset list
    philosophy.md              # 4-6 paragraph canvas-design or algorithmic-art manifesto (when used)
    generative/                # self-contained p5.js viewer HTMLs from algorithmic-art (when used)
    characters/                # optional baoyu-comic character sheet (characters.md, characters.png)
    references/                # anchor style/palette reference image(s) (01-ref-anchor.png)
    prompts/                   # NN-{type}-{slug}.md saved before any Baoyu generation
  assets/
    fonts/                     # optional .woff2 files
    scene/                     # optional theatrical reveal layers (depth-0 backdrop + transparent cutouts)
    stickers/                  # transparent PNG/WebP cutouts
    textures/                  # liner, desk/paper textures, wax seal emblem, ambient sprite (PNG/WebP/JPEG)
    audio/                     # optional MP3/OGG/M4A
```

### Step 3: Author Components in Visual-Anchor Order
1. **Philosophy & Visual Anchor First**:
   - When using **`canvas-design`** or **`algorithmic-art`**, write `illustrations/philosophy.md` first (deducing the subtle conceptual thread / seed from the audience & story brief) before rendering any pixels.
   - Generate the world's signature hero artwork first — typically the **envelope liner** (`envelope.linerImagePath`) — and save a copy to `illustrations/references/01-ref-anchor.png` with a brief companion `.md` note:
     - **`canvas-design`**: Render high-DPI static print-quality PNG, then perform the mandatory **second-pass craftsmanship refinement** (tighten spacing, balance, margins, and cohesion without cluttering) before locking it in.
     - **`algorithmic-art`**: Build the self-contained p5.js viewer from `.agents/skills/algorithmic-art/templates/viewer.html`, save it to `illustrations/generative/<liner-slug>.html`, pick the strongest reproducible seed (record it in `illustrations/outline.md`), and export a crisp high-res PNG to `assets/textures/`.
     - **Baoyu**: Generate via `baoyu-cover-image --no-title`, `baoyu-article-illustrator`, or `baoyu-comic`.
   - For **recurring-mascot worlds**, also generate `illustrations/characters/characters.png` via `baoyu-comic` Step 7.1 before generating character stickers.
   - Reference the anchor (`illustrations/references/01-ref-anchor.png` and `illustrations/philosophy.md`) across all remaining assets so every sticker, texture, crest, and sprite belongs to the exact same artistic world.
2. **Engine Craft & Raster Bundling Rules**:
   - **Baoyu assets**: Save every `illustrations/prompts/NN-{type}-{slug}.md` file before invoking the image backend, then generate in batches. Never bitmap-patch garbled text — regenerate or remove on-image text.
   - **Bundled `assets/` format**: Every file referenced in `bundle.json` MUST be a raster PNG/WebP/JPEG (≤ 5 MB; no SVG files). Never ship crude unstyled placeholder shapes — every visual asset must be intentionally crafted through `canvas-design`, `algorithmic-art`, a Baoyu engine, or BYO artwork.
3. **Font (`fonts[]`)**: Follow `postcard-font` to pair and validate typography matching the world's philosophy and audience.
4. **Sticker Pack (`stickerPacks[]`)**: Follow `postcard-sticker-pack` (choosing BYO, `baoyu-article-illustrator`, `baoyu-comic`, `canvas-design`, or `algorithmic-art` per sticker role, and optionally a bespoke `1:1` `coverPath`). Name the pack slug `<slug>-pack` (or `<slug>`), verify `alpha === 0` RGBA PNG corners on every die-cut sticker, calibrate `defaultScale` and `defaultTiltDeg`, and set `coverPath`.
5. **Theme World (`themes[]`)**: Follow `postcard-theme`. Wire:
   - `config.fontSlug` → the font slug from Step 3.3 (or built-in font slug)
   - `config.featuredPackSlugs` → `[ "<pack-slug>" ]` from Step 3.4
   - Visual surfaces (`envelope.linerImagePath`, `surface.deskTexturePath`, `layoutConfig.textureOverlayPath`, `envelope.waxSealIconPath`)
   - `ambientEffect.spritePath` → dedicated transparent sprite in `assets/textures/` when `kind === "falling-particles"`.
   - Optional `config.revealScene` (whenever the user opts into a theatrical reveal: 1-sentence `direction`, `breakEffect`, `cameraMove`, `signatureMoment`, `portalZoomScale`, `backdropColor`, `leakColor`, 2–4 art-directed PNG/WebP layers in `assets/scene/` with transparent alpha on foreground layers and expressive `entryScale`/`entryRotateDeg`/`entrySkewXDeg`/`xPct`/`yPct`/`widthPct` transforms, and optional SFX in `assets/audio/`; omit if the user prefers the classic envelope-only reveal).

### Step 4: Validate Offline (Mandatory Gate)
Run the offline validator and resolve every error (and review any warnings) before finishing:

```bash
bun catalog/scripts/push-bundle.ts catalog/bundles/<slug> --validate
```

Confirm:
- Zero validation errors (schema, slugs, enums, magic bytes, file sizes, WCAG AA contrast, `isDark` luminance, path safety).
- Zero unresolved internal cross-reference warnings for `fontSlug` and `featuredPackSlugs`.
- Every sticker, wax seal icon, and ambient sprite has verified corner `alpha === 0` transparency.

### Step 5: Hand Off Push Commands
Provide the operator with safe, idempotent push commands (never commit tokens):

```bash
# Preview as draft first in /admin:
POSTCARD_ADMIN_TOKEN="<clerk-admin-jwt>" \
  bun catalog/scripts/push-bundle.ts catalog/bundles/<slug> \
  --api-url http://localhost:8080 --status draft

# Publish live (idempotent re-push updates existing slugs/labels in place):
POSTCARD_ADMIN_TOKEN="<clerk-admin-jwt>" \
  bun catalog/scripts/push-bundle.ts catalog/bundles/<slug> \
  --api-url http://localhost:8080
```
