---
name: postcard-theme
description: Design and bundle a new Theme World for the service-postcard studio with cohesive surface palettes, WCAG contrast, envelope & wax seal styling, layout framing, ambient motion, and optional textures or audio. Use whenever the user asks to create or add a new postcard theme.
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
4. **Optional Local Visual Assets (BYO or Generated)**:
   - Supported `*Path` fields (all PNG/WebP/JPEG ≤ 5 MB, no SVG):
     - `surface.deskTexturePath`, `surface.cardTexturePath`
     - `envelope.linerImagePath`, `envelope.waxSealIconPath`
     - `layoutConfig.textureOverlayPath` (keep `textureOpacity` subtle: `0.06`–`0.18`)
     - `ambientEffect.spritePath` (small transparent PNG particle, e.g., petal or snowflake)
   - Store under `catalog/bundles/<slug>/assets/textures/` (and `assets/audio/` for uploaded audio).

## Art Direction Checklist

Before writing `bundle.json`, establish a coherent tactile mood:
- **Desk vs. Card separation**: `deskBg` should frame `cardBg` gently (slightly darker/warmer on light themes, deeper on dark themes) so the postcard lifts off the desk.
- **Envelope harmony**: `flapBg` should be 5–10% deeper than `bodyBg` so the hinged flap reads physically in 3D; `sealBg` should echo `accentColor`.
- **Copy labels**: Customize `labels.airMail`, `labels.correspondence`, `labels.stampLabel`, and `labels.frontBadge` in short uppercase stationery copy matching the world (e.g., `"PAR AVION"`, `"HANAMI"`, `"NEON POST"`).
- **Motion mood pairing**:
  - `gentle` → romantic, botanical, candlelight, nocturnal worlds
  - `crisp` → postal, editorial, architectural, minimalist worlds
  - `playful` → scrapbook, polaroid, festive, retro worlds
- **Font & Sticker Pack links**:
  - Set `fontSlug` to either a built-in font (`serif-editorial`, `handwritten-note`, `typewriter-postal`, `modern-clean`) or a font slug defined in the same bundle / target catalog.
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
        "motionMood": "crisp"
      }
    }
  ]
}
```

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
