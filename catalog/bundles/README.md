# Portable Catalog Bundles

Portable bundles let you author and version-control **Fonts**, **Sticker Packs**, and **Theme Worlds** without touching Go (`api/`) or Next.js (`web/`) application code.

## Directory Layout

```text
catalog/bundles/<slug>/
  bundle.json          # Unified manifest ({ schemaVersion: 1, fonts?, stickerPacks?, themes? })
  assets/
    fonts/             # Optional .woff2 files (<= 2 MB, wOF2 magic bytes)
    stickers/          # Transparent PNG/WebP cutouts (<= 5 MB, no SVG)
    textures/          # Optional paper/desk textures, envelope liners, wax icons, ambient sprites
    audio/             # Optional MP3, OGG, or M4A tracks (<= 5 MB)
```

## Minimal Example (`bundle.json`)

```json
{
  "schemaVersion": 1,
  "fonts": [
    {
      "slug": "noto-serif-jp",
      "name": "Noto Serif JP",
      "source": "google",
      "cssFamily": "Noto Serif JP",
      "googleWeights": [400, 600, 700],
      "status": "published",
      "sortOrder": 10
    }
  ]
}
```

## Validating & Pushing

1. **Validate offline** (checks schema, slugs, enums, magic bytes, file sizes, path safety, WCAG AA contrast, and `isDark` luminance):
   ```bash
   make bundle-validate BUNDLE=catalog/bundles/<slug>
   # or directly:
   bun catalog/scripts/push-bundle.ts catalog/bundles/<slug> --validate
   ```

2. **Push idempotently** to local, staging, or production (requires a Clerk admin Bearer JWT in `POSTCARD_ADMIN_TOKEN`; never commit tokens):
   ```bash
   POSTCARD_ADMIN_TOKEN="<clerk-admin-jwt>" \
     make bundle-push BUNDLE=catalog/bundles/<slug> API_URL=http://localhost:8080

   # Push as draft first to preview in /admin:
   POSTCARD_ADMIN_TOKEN="<clerk-admin-jwt>" \
     bun catalog/scripts/push-bundle.ts catalog/bundles/<slug> \
     --api-url http://localhost:8080 --status draft
   ```

Re-pushing updates existing fonts, sticker packs, and themes by `slug`, and updates existing stickers within a pack by `label`. Pass `--prune-stickers` only if you want to delete remote stickers omitted from the bundle.

## Authoring Skills

- `.agents/skills/postcard-font/SKILL.md` — Add a Google Font or custom `.woff2` font
- `.agents/skills/postcard-sticker-pack/SKILL.md` — Create a sticker pack (BYO or generated transparent PNGs)
- `.agents/skills/postcard-theme/SKILL.md` — Design a Theme World
- `.agents/skills/postcard-world-builder/SKILL.md` — Orchestrate all three into one themed world bundle
