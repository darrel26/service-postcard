---
name: postcard-sticker-pack
description: Create a portable sticker pack bundle for the service-postcard studio, supporting both user-supplied images and generated transparent PNG/WebP cutouts with tactile scale and tilt calibration. Use whenever the user asks to create or add a sticker pack or stickers.
---

# Postcard Sticker Pack Authoring

Create a portable, standards-compliant sticker pack bundle under `catalog/bundles/<slug>/` without modifying application code. Validated offline and pushed idempotently via `catalog/scripts/push-bundle.ts`.

## Non-Negotiable Rules

1. **Never edit Go (`api/`) or Next.js (`web/`) code** to add stickers.
2. **Image safety & format** (`api/internal/media/sanitize.go`):
   - Allowed formats: **PNG or WebP** (prefer PNG with alpha transparency; JPEG only if intentionally rectangular like a photo stamp).
   - **Never bundle SVG** — the backend rejects SVG uploads. Always rasterize vector artwork to transparent PNG (`512×512` to `1024×1024` recommended; backend caps at `4096×4096` and resizes longest edge to `1600px`).
   - Hard size limit: **≤ 5 MB** per image.
3. **Alpha transparency guardrail**:
   - Every die-cut sticker MUST have a genuinely transparent background (RGBA PNG / transparent WebP), never a solid white or checkerboard box.
   - Always verify alpha transparency before finalizing the bundle.
4. **Unique labels within a pack**:
   - `push-bundle.ts` matches existing stickers inside a pack by case-insensitive `label` for idempotent re-pushes. Keep every sticker `label` concise (2–4 words, ≤ 80 chars) and unique within the pack.
5. **Tactile calibration bounds**:
   - `defaultScale`: `0.4` to `2.2` (typical range `0.85`–`1.25` depending on visual weight: small accents `0.85`, hero emblems `1.15`).
   - `defaultTiltDeg`: `-180` to `180` (typical organic resting tilt: `-8` to `+8`, alternating across stickers so placed accents feel hand-stuck).

## Asset Pipelines (Support Both)

### Path A: User-Supplied (BYO) Assets
1. Copy the user's PNG/WebP files into `catalog/bundles/<slug>/assets/stickers/` using clean kebab-case filenames.
2. Verify each file is ≤ 5 MB, ≤ 4096×4096, and has transparent margins if it is a cutout.
3. Pick the strongest, most recognizable sticker (or a dedicated cover graphic) as `coverPath`.

### Path B: Generated Assets
1. **Graphic / Stationery / Stamps / Washi Tape (preferred for crisp transparency)**:
   - Author clean SVG designs with die-cut white borders or postal ink textures, then rasterize to `512×512` RGBA PNG using a local renderer (e.g., `rsvg-convert`, `resvg`, or headless browser/sharp) so transparency is 100% exact.
2. **Illustrated Raster Stickers (AI image generation)**:
   - Use `image-generator` with explicit die-cut sticker prompts (solid contrasting backdrop, clean white sticker border, isolated centered subject).
   - **Mandatory post-step**: Remove the solid background to true alpha transparency (RGBA PNG) and verify corner pixels have `alpha === 0` before placing in `assets/stickers/`. Never ship an opaque-box sticker.

## Pack Composition Guidelines

- Aim for **5–8 cohesive stickers** per pack mixing:
  - 2–3 **hero emblems** (signature icons of the theme, `defaultScale: 1.0–1.2`)
  - 2–3 **small accents** (petals, stars, mini stamps, `defaultScale: 0.75–0.95`)
  - 1–2 **stationery pieces** (washi tape strip, postmark, date label, `defaultScale: 1.0–1.15`, `defaultTiltDeg: -3..3`)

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
