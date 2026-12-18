---
name: postcard-font
description: Author a new font bundle (Google Fonts or custom .woff2) for the service-postcard studio catalog without editing application code. Use whenever the user asks to add a new font, pair a typeface for a postcard theme, or bundle a custom .woff2 font.
---

# Postcard Font Authoring

Create a portable, standards-compliant font bundle under `catalog/bundles/<slug>/` that can be validated offline and pushed idempotently to any `service-postcard` environment via `catalog/scripts/push-bundle.ts`.

## Non-Negotiable Rules

1. **Never edit Go (`api/`) or Next.js (`web/`) code** to add a catalog font. Fonts are delivered as portable bundles and published through `/api/v1/admin/fonts`.
2. **Slug standard**: lowercase alphanumeric + hyphens only (`^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]?$`), descriptive and reusable (e.g., `noto-serif-jp`, `cormorant-garamond`, `yuji-syuku`).
3. **Google Fonts weight verification**: `web/src/lib/font-loader.ts` requests `https://fonts.googleapis.com/css2?family=<Family>:wght@<w1;w2>&display=swap`. Requesting a weight that Google Fonts does not publish for that family causes a `400` stylesheet failure. Only list weights that actually exist for the chosen family (e.g., `Special Elite` only has `[400]`; `Noto Serif JP` has `[400, 500, 600, 700]`).
4. **Custom `.woff2` rules**:
   - Must start with WOFF2 magic bytes (`wOF2` / `0x77 0x4F 0x46 0x32`, header ≥ 48 bytes).
   - Hard size limit: **≤ 2 MB** (`api/internal/media/sanitize.go`).
   - Store under `catalog/bundles/<slug>/assets/fonts/<filename>.woff2` and reference via relative `"filePath": "./assets/fonts/<filename>.woff2"`.
   - Remind the user to confirm web-embedding license rights before publishing custom `.woff2` files.

## Existing Built-in Font Slugs (Avoid Collisions)

- `serif-editorial` (`Playfair Display`)
- `handwritten-note` (`Caveat`)
- `typewriter-postal` (`Special Elite`)
- `modern-clean` (`Plus Jakarta Sans`)

## Workflow

1. **Choose or inspect the font**:
   - **Google Font**: Confirm exact `cssFamily` spelling (case-sensitive) and supported `googleWeights` (multiples of 100 from `100` to `900`). Prefer 2–3 weights (e.g., `[400, 600, 700]`) to keep recipient page loads fast.
   - **Custom `.woff2`**: Copy the user-supplied `.woff2` into `catalog/bundles/<slug>/assets/fonts/` and verify file size ≤ 2 MB.
2. **Write `catalog/bundles/<slug>/bundle.json`** (or append into an existing world bundle's `fonts` array):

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

For a custom `.woff2` font:

```json
{
  "schemaVersion": 1,
  "fonts": [
    {
      "slug": "kyoto-brush",
      "name": "Kyoto Brush",
      "source": "woff2",
      "cssFamily": "Kyoto Brush",
      "filePath": "./assets/fonts/kyoto-brush.woff2",
      "status": "published",
      "sortOrder": 11
    }
  ]
}
```

3. **Validate offline (required)**:
   ```bash
   bun catalog/scripts/push-bundle.ts catalog/bundles/<slug> --validate
   ```
4. **Provide the push command** (never commit or hardcode `POSTCARD_ADMIN_TOKEN`):
   ```bash
   POSTCARD_ADMIN_TOKEN="<clerk-admin-jwt>" \
     bun catalog/scripts/push-bundle.ts catalog/bundles/<slug> --api-url http://localhost:8080
   ```
   Tip: Pass `--status draft` to preview in `/admin` before publishing live.
