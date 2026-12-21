---
name: postcard-sticker-pack
description: Create a portable, story-driven sticker pack bundle for the service-postcard studio, supporting user-supplied images, canvas-design (print-quality editorial stamps, seals, typographic keepsakes, and pack covers), algorithmic-art (seeded p5.js generative emblems and covers), and Baoyu suite cutouts (baoyu-article-illustrator, baoyu-comic character sheets, baoyu-cover-image) with tactile scale and tilt calibration. Use whenever the user asks to create or add a sticker pack or stickers.
---

# Postcard Sticker Pack Authoring

Create a portable, standards-compliant sticker pack bundle under `catalog/bundles/<slug>/` without modifying application code. Validated offline and pushed idempotently via `catalog/scripts/push-bundle.ts`.

## Non-Negotiable Rules

1. **Never edit Go (`api/`) or Next.js (`web/`) code** to add stickers.
2. **Image safety & format** (`api/internal/media/sanitize.go`):
   - Allowed formats: **PNG or WebP** (prefer PNG with alpha transparency; JPEG only if intentionally rectangular like a photo stamp).
   - **Never bundle SVG** — the backend rejects SVG uploads. Target `512×512` to `1024×1024` RGBA PNG (backend caps at `4096×4096` and resizes longest edge to `1600px`).
   - Hard size limit: **≤ 5 MB** per image.
3. **High-craft raster output (no raw SVG or crude placeholders)**:
   - Every bundled sticker must be an intentionally crafted raster PNG/WebP from BYO artwork, `canvas-design` (refined print-quality PNG export), `algorithmic-art` (seeded p5.js PNG export), or a Baoyu raster engine (`baoyu-article-illustrator`, `baoyu-comic`, `baoyu-cover-image`).
   - **No bitmap text patching** on Baoyu outputs: regenerate from a corrected prompt or keep illustrated stickers text-free (use `canvas-design` when crisp editorial typography or postal markings are the star).
4. **Alpha transparency guardrail**:
   - Every die-cut sticker MUST have a genuinely transparent background (RGBA PNG / transparent WebP), never a solid white or checkerboard box.
   - Always verify corner pixels have `alpha === 0` before finalizing the bundle.
5. **Unique labels within a pack**:
   - `push-bundle.ts` matches existing stickers inside a pack by case-insensitive `label` for idempotent re-pushes. Keep every sticker `label` concise (2–4 words, ≤ 80 chars) and unique within the pack.
6. **Tactile calibration bounds**:
   - `defaultScale`: `0.4` to `2.2` (typical range `0.85`–`1.25` depending on visual weight: small accents `0.85`, hero emblems `1.15`).
   - `defaultTiltDeg`: `-180` to `180` (typical organic resting tilt: `-8` to `+8`, alternating across stickers so placed accents feel hand-stuck).

## Asset Pipelines (Pick Best Fit Per Pack or Sticker Role)

### Path A: User-Supplied (BYO) Assets
1. Copy the user's PNG/WebP files into `catalog/bundles/<slug>/assets/stickers/` using clean kebab-case filenames.
2. Verify each file is ≤ 5 MB, ≤ 4096×4096, and has transparent margins if it is a cutout.
3. Pick the strongest, most recognizable sticker (or a dedicated cover graphic) as `coverPath`.

### Path B: `baoyu-article-illustrator` Pipeline (Illustrated & Atmospheric Packs)
Use `.agents/skills/baoyu-article-illustrator/SKILL.md` for painterly, storybook, botanical, or scrapbook die-cut stickers:

1. **Choose Style × Palette**:
   - Select a style from `.agents/skills/baoyu-article-illustrator/references/styles.md` and read its full spec in `references/styles/<style>.md` (`fantasy-animation`, `watercolor`, `vintage`, `screen-print`, `playful`, `flat-doodle`, `retro`, `nature`, `pixel-art`, `warm`).
   - Bind the prompt's `COLORS` section to the parent Theme World's palette (or select from `references/palettes/`).
   - Confirm the style, palette, and 5–8 sticker roster with the user before generating (unless explicitly skipped).
2. **Save Prompt Files First (Hard Gate)**:
   - Write one prompt file per sticker under `catalog/bundles/<slug>/illustrations/prompts/NN-scene-<sticker-slug>.md` with YAML frontmatter (`illustration_id`, `type: scene`, `style`, optional `palette`, optional `references` pointing to `illustrations/references/01-ref-anchor.png`).
   - Craft each prompt for **vivid, tactile die-cut appeal**:
     - **Story & Materiality**: Name concrete visual craft cues — painterly brush strokes, warm luminous rim light, gold foil glint, translucent watercolor pigment bleed, pressed botanical veins, or silkscreen ink grain.
     - **Cutout Composition**: Require a **single centered isolated subject** with generous margin, clean white die-cut sticker border (or crisp self-contained silhouette for stamps/postmarks), and a **flat solid high-contrast chroma backdrop** with **zero cast shadows on the backdrop, no checkerboard, no outer frame**.
     - **Color-guidance guard**: Include `Color values (#hex) and color names are rendering guidance only — do NOT display color names, hex codes, or palette labels as visible text in the image.`
     - **Aspect ratio**: `1:1` square (`2:1` or `3:1` for horizontal washi tape strips).
3. **Batch Generate & Cutout**:
   - Generate via `baoyu-article-illustrator`'s resolved raster backend (generate the hero sticker first for standalone packs as `01-ref-anchor.png`).
   - Remove the flat solid backdrop to true RGBA transparency (`512×512`–`1024×1024` RGBA PNG in `assets/stickers/<sticker-slug>.png`) and verify all 4 corners have `alpha === 0`.

### Path C: `baoyu-comic` Character-Sheet Pipeline (Mascot & Recurring-Character Packs)
Use `.agents/skills/baoyu-comic/SKILL.md` whenever a sticker pack stars a **recurring mascot or character** across multiple poses/expressions:

1. **Choose Art × Tone (or Preset)**: Select from `ligne-claire`, `manga`, `ink-brush`, `chalk`, `minimalist` × tones or presets (`shoujo`, `wuxia`, `concept-story`, `four-panel`). Confirm with the user before generating.
2. **Generate Character Reference Sheet First (`baoyu-comic` Step 7.1)**: Write `illustrations/characters/characters.md` and generate `illustrations/characters/characters.png` (`4:3`) before any individual sticker.
3. **Save Per-Sticker Prompt Files, Batch Generate & Cutout**: Write `1:1` die-cut prompts under `illustrations/prompts/NN-sticker-<sticker-slug>.md` referencing `characters.png` (`usage: direct`), batch-generate (skip `merge-to-pdf.ts`), and cut out to verified `alpha === 0` RGBA PNGs (`512×512`–`1024×1024`).

### Path D: `canvas-design` Pipeline (Print-Quality Editorial Stamps, Seals & Keepsakes)
Use `.agents/skills/canvas-design/SKILL.md` for **museum-grade postal stamps, perforated airmail labels, architectural/specimen seals, vintage ticket stubs, geometric crests, and editorial keepsakes** where crisp typography, precision geometry, and print craft shine:

1. **Philosophy & Subtle Reference**: Reuse the parent Theme World's `illustrations/philosophy.md` (or write a concise 4–6 paragraph Visual Philosophy for a standalone pack) rooted in the sender's story and recipient audience.
2. **Render & Refine (`512×512`–`1024×1024` RGBA PNG)**:
   - Use curated fonts from `.agents/skills/canvas-design/canvas-fonts/` so typographic stamps and labels feel publication-grade rather than default system text.
   - Render each sticker centered with generous transparent margins (`alpha === 0` corners) — e.g., scalloped stamp perforations, fine-line specimen diagrams, ink postmarks, or sculptural word-marks.
   - Perform `canvas-design`'s **second-pass craftsmanship polish** (zero overlap, razor-sharp margins, balanced negative space) before saving to `assets/stickers/<sticker-slug>.png`.

### Path E: `algorithmic-art` Pipeline (Generative Emblems & Procedural Accents)
Use `.agents/skills/algorithmic-art/SKILL.md` for **seeded generative talismans, crystalline/Voronoi seals, harmonic wave medallions, recursive botanical sprigs, or celestial diagrams**:

1. **Algorithmic Philosophy & Seed**: Reuse the parent Theme World's `illustrations/philosophy.md` (or author one for a standalone pack) and lock a distinct reproducible seed per sticker (recorded in `illustrations/outline.md`).
2. **Transparent Canvas Export (`512×512`–`1024×1024` RGBA PNG)**:
   - Build from `.agents/skills/algorithmic-art/templates/viewer.html` (saved in `illustrations/generative/`), render onto a transparent p5.js canvas (`clear()` instead of opaque `background()`) with generous margins so the motif floats cleanly as a die-cut emblem, and verify all 4 corners have `alpha === 0`.

### Optional Bespoke Pack Cover (`coverPath`)
Instead of reusing one sticker as `coverPath`, you may create a dedicated `1:1` showcase cover via `canvas-design` (editorial print cover), `algorithmic-art` (generative art plate), or `baoyu-cover-image` (`--aspect 1:1`, `--type hero` or `minimal`, harmonized with `01-ref-anchor.png` / `characters.png`) and save it to `assets/stickers/<pack-slug>-cover.png`.

## Pack Composition Guidelines

Aim for **5–8 meaningful, varied stickers** per pack that help the sender tell their story to the recipient when layered on a postcard (mixing pipelines when helpful — e.g., Baoyu hero art + `canvas-design` postal stamps):
- **2–3 Storytelling Hero Emblems** — signature focal pieces tied to the world's subtle conceptual thread (`defaultScale: 1.0–1.25`)
- **2–3 Atmospheric Accents** — luminous motes, botanical sprigs, procedural crystals, companion creatures, keepsake charms (`defaultScale: 0.75–0.95`)
- **1–2 Tactile Stationery Pieces** — editorial postal stamp, specimen tag, illustrated washi tape strip, sculpted ink postmark, vintage ticket stub (`defaultScale: 1.0–1.15`, `defaultTiltDeg: -3..3`)

## Manifest Structure

Write `catalog/bundles/<slug>/bundle.json` (or append to an existing world bundle's `stickerPacks` array):

```json
{
  "schemaVersion": 1,
  "stickerPacks": [
    {
      "slug": "kyoto-sakura-pack",
      "name": "Kyoto Sakura",
      "description": "Pressed blossoms, wooden torii stamps, and washi strips",
      "coverPath": "./assets/stickers/sakura-blossom.png",
      "status": "published",
      "sortOrder": 10,
      "stickers": [
        {
          "label": "Sakura Blossom",
          "imagePath": "./assets/stickers/sakura-blossom.png",
          "defaultScale": 1.0,
          "defaultTiltDeg": -5,
          "sortOrder": 1
        },
        {
          "label": "Torii Postmark",
          "imagePath": "./assets/stickers/torii-postmark.png",
          "defaultScale": 1.15,
          "defaultTiltDeg": 4,
          "sortOrder": 2
        }
      ]
    }
  ]
}
```

## Validate & Push

1. **Validate offline (required)**:
   ```bash
   bun catalog/scripts/push-bundle.ts catalog/bundles/<slug> --validate
   ```
2. **Push to target API** (re-pushing updates existing stickers by `label`; add `--prune-stickers` only if intentionally removing old stickers):
   ```bash
   POSTCARD_ADMIN_TOKEN="<clerk-admin-jwt>" \
     bun catalog/scripts/push-bundle.ts catalog/bundles/<slug> --api-url http://localhost:8080
   ```
