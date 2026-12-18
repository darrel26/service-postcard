---
name: postcard-world-builder
description: End-to-end orchestrator that creates a complete themed world for the service-postcard studio—coordinating font, sticker pack, and Theme World into one unified portable bundle. Use whenever the user asks to create a full theme world, seasonal collection, or complete postcard kit from a theme idea.
---

# Postcard World Builder (End-to-End Orchestrator)

Build a complete, cohesive Theme World bundle (`catalog/bundles/<slug>/`) from a single theme concept (e.g., *"Kyoto Sakura"*, *"90s Hong Kong Neon"*, *"Cozy Christmas"*, *"Parisian Café"*), combining typography, stickers, and stationery art direction into one portable bundle with zero application code changes.

## Skills Coordinated

Before executing each stage, follow the domain rules in the corresponding standalone skill:
1. **Typography** → `.agents/skills/postcard-font/SKILL.md`
2. **Stickers** → `.agents/skills/postcard-sticker-pack/SKILL.md`
3. **Theme World** → `.agents/skills/postcard-theme/SKILL.md`

## Workflow

### Step 1: Establish the World Brief
Derive a clean slug (`<slug>`, e.g., `kyoto-sakura`) and align on:
- **Mood & palette**: light vs. dark (`isDark`), desk/card/envelope/accent colors, `motionMood` (`gentle` | `crisp` | `playful`).
- **Typography**: choose whether to reuse a built-in font (`serif-editorial`, `handwritten-note`, `typewriter-postal`, `modern-clean`) or add a new Google Font / custom `.woff2` font in this bundle.
- **Sticker pack**: decide whether assets are user-supplied (BYO) or generated (SVG→PNG or AI image gen + transparent cutout), and list 5–8 cohesive stickers.
- **Ambient & Audio**: choose `ambientEffect` (`none`, `falling-particles`, `twinkling-field`, `soft-glow`) and optional `audio` (`none`, Spotify URL, or local MP3/OGG/M4A).

### Step 2: Create the Unified Bundle Directory
```
catalog/bundles/<slug>/
  bundle.json
  assets/
    fonts/       # if custom .woff2
    stickers/    # transparent PNG/WebP cutouts
    textures/    # optional paper/desk texture, liner, wax seal emblem, ambient sprite
    audio/       # optional MP3/OGG/M4A
```

### Step 3: Author Components in Dependency Order
1. **Font (`fonts[]`)**: Follow `postcard-font`. If adding a new font, give it a clear slug (e.g., `noto-serif-jp`) and verify Google Fonts weights or `.woff2` constraints.
2. **Sticker Pack (`stickerPacks[]`)**: Follow `postcard-sticker-pack`. Name the pack slug `<slug>-pack` (or `<slug>`), verify alpha transparency on every cutout, calibrate `defaultScale` and `defaultTiltDeg`, and set `coverPath`.
3. **Theme World (`themes[]`)**: Follow `postcard-theme`. Wire:
   - `config.fontSlug` → the font slug from Step 3.1 (or built-in font slug)
   - `config.featuredPackSlugs` → `[ "<pack-slug>" ]` from Step 3.2
   - Optional `ambientEffect.spritePath` → reuse a small transparent petal/star PNG from `assets/stickers/` or `assets/textures/` when `kind === "falling-particles"`.

### Step 4: Validate Offline (Mandatory Gate)
Run the offline validator and resolve every error (and review any warnings) before finishing:

```bash
bun catalog/scripts/push-bundle.ts catalog/bundles/<slug> --validate
```

Confirm:
- Zero validation errors (schema, slugs, enums, magic bytes, file sizes, WCAG AA contrast, `isDark` luminance, path safety).
- Zero unresolved internal cross-reference warnings for `fontSlug` and `featuredPackSlugs`.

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
