## Context

`service-postcard` already exposes a complete database-backed Backoffice Catalog (`GET /api/v1/catalog` and Clerk-authenticated `/api/v1/admin/*` CRUD + `/api/v1/admin/uploads/{image|font|audio}`). See `proposal.md` for motivation.

Key existing constraints from the codebase:
- `api/internal/store/catalog.go` seeds defaults only when `COUNT(*) == 0`, so adding new themes/fonts to Go seed code does not update existing databases and couples content to application deploys.
- `api/internal/media/sanitize.go` enforces strict magic bytes and size caps: images JPEG/PNG/WebP ≤ 5 MB (max 4096×4096, resized to 1600px; PNG/WebP re-encoded to PNG preserving alpha; SVG rejected), fonts WOFF2 (`wOF2`) ≤ 2 MB, audio MP3/OGG/M4A ≤ 5 MB.
- `api/internal/http/catalog.go` enforces slug regex `^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]?$`, Spotify URL regex `^https://open\.spotify\.com/(track|album|playlist)/[A-Za-z0-9]+(\?.*)?$`, and sticker bounds (`scale` 0.4–2.2, `rotation` -180..180).
- `web/src/lib/themes.ts` defines the canonical TypeScript types (`ThemeWorldConfig`, `SurfaceConfig`, `EnvelopeConfig`, `LayoutConfig`, `FontConfig`, `ThemeLabels`, `AmbientEffectConfig`, `ThemeAudioConfig`).
- `api/cmd/server/main.go` verifies Clerk RS256 Bearer JWTs with `role: "admin"` on `/api/v1/admin/*`.

## Goals / Non-Goals

**Goals:**
- Provide a single declarative bundle format (`catalog/bundles/<slug>/bundle.json` + `./assets/...`) shared by standalone fonts, sticker packs, themes, and full worlds.
- Provide a zero-external-dependency Bun CLI (`catalog/scripts/push-bundle.ts`) for offline validation and idempotent publishing to any environment.
- Provide four cohesive, cross-referenced skills in `.agents/skills/` (`postcard-font`, `postcard-sticker-pack`, `postcard-theme`, `postcard-world-builder`) that enforce card standards, accessibility contrast, and transparent-sticker quality.
- Support both user-supplied (BYO) assets and agent-generated assets (SVG→PNG or AI image gen + alpha cutout verification).

**Non-Goals:**
- Modifying `api/` Go handlers, database schema, or `web/` Next.js components.
- Adding a new runtime (Node/Python/Go CLI) when Bun 1.3+ is already the repository's standard JS/TS runtime.
- Storing admin JWTs or secrets inside bundle files or git.

## Decisions

### 1. Unified `bundle.json` Schema for All 4 Skills
- **Decision**: Every bundle—whether produced by `postcard-font`, `postcard-sticker-pack`, `postcard-theme`, or `postcard-world-builder`—uses the same `bundle.json` top-level shape:
  ```json
  {
    "schemaVersion": 1,
    "fonts": [],
    "stickerPacks": [],
    "themes": []
  }
  ```
  Local asset references use explicit `*Path` fields (e.g. `filePath`, `imagePath`, `coverPath`, `deskTexturePath`, `cardTexturePath`, `linerImagePath`, `waxSealIconPath`, `spritePath`, `audioPath`) alongside optional remote `*Url` fields. During push, any `*Path` is uploaded via `/api/v1/admin/uploads/*` and mapped to its corresponding API `*Url` field.
- **Rationale**: One schema means one validator, one push script, and seamless composition when `postcard-world-builder` combines all three. Distinguishing `*Path` (local relative file) from `*Url` (already hosted URL) eliminates ambiguity during offline validation.
- **Alternatives considered**: Separate schemas/directories (`catalog/fonts/`, `catalog/packs/`, `catalog/themes/`) — rejected because a full theme world would be split across three folders and require cross-directory path resolution.

### 2. Bun CLI (`catalog/scripts/push-bundle.ts`) with Offline Validator + Idempotent Upsert
- **Decision**: Implement `catalog/scripts/push-bundle.ts` as a standalone TypeScript script runnable via `bun catalog/scripts/push-bundle.ts <bundle-dir> [--validate|--dry-run] [--api-url <url>] [--status draft|published] [--prune-stickers]`.
- **Rationale**: Bun is already required by `web/` and supports `fetch`, `FormData`, `Bun.file`, and `bun:test` natively with zero npm installs. Keeping validation pure and testable lets `catalog/scripts/push-bundle.test.ts` cover schema, magic bytes, path traversal, WCAG contrast, and mocked HTTP upsert flows.
- **Alternatives considered**: Go subcommand in `api/` — rejected because it couples authoring tooling to the backend binary and would require rebuilding Go to iterate on validation rules.

### 3. Sticker Re-Push Idempotency by `label`
- **Decision**: Match existing fonts, sticker packs, and themes by unique `slug` (`GET` list → `POST` or `PUT /{id}`). Within a sticker pack, match existing stickers by normalized `label` (case-insensitive trimmed): update via `PUT /api/v1/admin/stickers/{id}` if found, create via `POST /api/v1/admin/sticker-packs/{packId}/stickers` if new, and never delete unreferenced stickers unless `--prune-stickers` is passed.
- **Rationale**: Stickers in `api/internal/store/models.go` do not have a `slug` column; matching by `label` makes re-pushes idempotent without touching backend schema, while avoiding accidental deletion of stickers referenced by older postcards.

### 4. Dual Asset Strategy (BYO + Generated) with Alpha Verification
- **Decision**: `postcard-sticker-pack` documents two explicit pipelines:
  1. **BYO assets**: copy/normalize user-provided PNG/WebP files into `assets/stickers/`, verify transparency and dimensions.
  2. **Generated assets**: prefer crisp SVG → rasterized transparent PNG for geometric stamps/washi/emblems, OR AI image generation (`image-generator`) followed by background removal and an alpha-channel check (verifying transparent corner pixels / RGBA PNG) before saving.
- **Rationale**: AI raster generators typically produce solid backgrounds; an explicit transparency guardrail in the skill prevents white-box stickers from ever shipping.

### 5. Four Focused Skills with Clear Ownership
- **Decision**: Place four skills in `.agents/skills/`:
  - `postcard-font/SKILL.md`
  - `postcard-sticker-pack/SKILL.md`
  - `postcard-theme/SKILL.md`
  - `postcard-world-builder/SKILL.md`
  Each skill owns its domain rules (typography/weights, sticker cutouts/calibration, palette/contrast/envelope/ambient/audio, or end-to-end orchestration) and ends with running `bun catalog/scripts/push-bundle.ts <bundle-dir> --validate`.
- **Rationale**: Matches existing repo convention (`.agents/skills/animate/`, `.agents/skills/postcard-motion/`) and keeps each skill concise enough for reliable agent activation without context bloat.

## Risks / Trade-offs

- **Repeated asset uploads on re-push** → Uploading local files on every push creates new UUID objects in R2/disk. This is intentionally safe because older published postcards snapshot the previous immutable URLs; future optimization could add a local upload cache manifest if needed.
- **Google Fonts weight availability** → Offline validation checks weight ranges (`100`–`900`), while `postcard-font` instructs the agent to verify exact Google Fonts family/weight availability (e.g., via Google Fonts CSS2 check) so invalid weights don't 400 in the browser.
- **Admin JWT expiration** → Clerk session tokens are short-lived; the CLI reads `POSTCARD_ADMIN_TOKEN` from the environment and fails fast with a clear 401/403 message if expired rather than retrying blindly.
