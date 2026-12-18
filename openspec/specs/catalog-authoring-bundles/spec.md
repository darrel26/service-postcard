# catalog-authoring-bundles Specification

## Purpose

Defines the portable catalog bundle manifest format, offline validation rules, idempotent Admin API push CLI, and four repository agent skills for authoring fonts, sticker packs, theme worlds, and complete themed kits without editing application code.

## Requirements

### Requirement: Unified Portable Catalog Bundle Format
The system SHALL define a portable, self-contained catalog bundle directory structure at `catalog/bundles/<slug>/` containing a `bundle.json` manifest and an optional `assets/` directory for local binary files referenced by relative paths (`./assets/...`). A single `bundle.json` manifest SHALL support any combination of `fonts`, `stickerPacks`, and `themes` arrays so standalone assets and complete theme worlds share one schema.

#### Scenario: Standalone font bundle is valid
- **WHEN** a bundle manifest at `catalog/bundles/<slug>/bundle.json` contains a `fonts` array with a valid Google Font or local `.woff2` entry and omits `stickerPacks` and `themes`
- **THEN** the bundle is accepted as a complete, valid portable bundle

#### Scenario: Combined theme world bundle cross-references local entries
- **WHEN** a bundle manifest defines a font with slug `noto-serif-jp`, a sticker pack with slug `kyoto-sakura`, and a theme world referencing `fontSlug: "noto-serif-jp"` and `featuredPackSlugs: ["kyoto-sakura"]`
- **THEN** the bundle resolves those references coherently and preserves dependency order during publishing

#### Scenario: Local asset path traversal is rejected
- **WHEN** a bundle manifest references a local asset path outside the bundle directory (such as `../other/file.png` or an absolute filesystem path)
- **THEN** validation rejects the bundle with a clear path-safety error

### Requirement: Offline Bundle Validation
The bundle CLI SHALL provide an offline validation mode (`--validate` or `--dry-run`) that verifies manifest structure, catalog constraints, visual contrast, and local binary assets without making network calls to the API.

#### Scenario: Rejecting invalid slug, enum, or Spotify URL
- **WHEN** a bundle contains a slug failing `^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]?$`, an unsupported `frameShape`/`innerBorder`/`photoPlacement`/`motionMood`/`ambientEffect.kind`, or a malformed Spotify URL
- **THEN** offline validation exits non-zero and reports every failing field path and rule

#### Scenario: Rejecting unsafe or oversized local assets
- **WHEN** a bundle references a local image that is an SVG, exceeds 5 MB, or fails JPEG/PNG/WebP magic-byte inspection, OR a font file that fails WOFF2 (`wOF2`) magic-byte inspection or exceeds 2 MB, OR an audio file that fails MP3/OGG/M4A inspection or exceeds 5 MB
- **THEN** offline validation exits non-zero before any upload attempt

#### Scenario: Enforcing surface contrast and dark-mode consistency
- **WHEN** a theme world's `surface.textPrimary` against `surface.cardBg` fails WCAG AA normal-text contrast (ratio `< 4.5:1`) or `surface.isDark` contradicts the luminance of `surface.cardBg`
- **THEN** offline validation reports a contrast/luminance error and exits non-zero

### Requirement: Idempotent Admin API Bundle Publishing
The bundle CLI SHALL publish validated bundles to a target `service-postcard` API (`--api-url`) authenticated via the `POSTCARD_ADMIN_TOKEN` environment variable, uploading local assets and upserting catalog records idempotently in dependency order: Fonts, then Sticker Packs and Stickers, then Theme Worlds.

#### Scenario: First-time push uploads assets and creates catalog entities
- **WHEN** an operator runs the push CLI against a target API with a valid `POSTCARD_ADMIN_TOKEN` and a bundle containing local `.woff2`, sticker PNGs, texture PNGs, and a theme world
- **THEN** the CLI uploads each local asset to `/api/v1/admin/uploads/{image|font|audio}`, injects the returned public URLs (and image `width`/`height` for stickers), and creates the font, sticker pack, stickers, and theme world in order

#### Scenario: Re-pushing an existing bundle updates in place without duplicates
- **WHEN** an operator pushes the same bundle a second time against the same API
- **THEN** the CLI matches existing fonts, sticker packs, and theme worlds by `slug` and existing stickers within a pack by `label`, issuing `PUT` updates instead of failing with `409 Conflict` or creating duplicate stickers

#### Scenario: Optional status override and opt-in sticker pruning
- **WHEN** an operator passes `--status draft`
- **THEN** all pushed fonts, sticker packs, and theme worlds are saved with `status: "draft"` regardless of the status in `bundle.json`, and existing stickers not in the bundle are preserved unless `--prune-stickers` is explicitly provided

#### Scenario: Missing admin token fails fast without partial writes
- **WHEN** an operator runs a push (without `--validate`/`--dry-run`) and `POSTCARD_ADMIN_TOKEN` is unset or empty
- **THEN** the CLI exits non-zero immediately with instructions and performs zero API requests

### Requirement: Standalone and Orchestrated Agent Authoring Skills
The repository SHALL provide four agent skills under `.agents/skills/` (`postcard-font`, `postcard-sticker-pack`, `postcard-theme`, and `postcard-world-builder`) that guide agents to produce standards-compliant portable bundles without editing application source code.

#### Scenario: Standalone font authoring skill
- **WHEN** a user invokes `postcard-font` to add a Google Font or custom `.woff2` font
- **THEN** the skill guides verification of Google Fonts family/weights or `.woff2` binary constraints, writes a valid `catalog/bundles/<slug>/bundle.json`, and validates it offline with the bundle CLI

#### Scenario: Standalone sticker pack authoring skill supporting BYO and generated assets
- **WHEN** a user invokes `postcard-sticker-pack` with either user-supplied image files or a creative theme prompt
- **THEN** the skill supports normalizing user-supplied images OR generating transparent PNG/WebP cutouts (with explicit alpha-transparency verification so opaque-box cutouts are never bundled), calibrates `defaultScale` and `defaultTiltDeg`, writes the bundle, and validates it offline

#### Scenario: Standalone theme world authoring skill
- **WHEN** a user invokes `postcard-theme` to design a new Theme World
- **THEN** the skill guides cohesive art direction across `surface`, `envelope`, `layoutConfig`, `labels`, `ambientEffect`, `audio`, and `motionMood`, verifies WCAG contrast and optional visual/audio assets, writes the bundle, and validates it offline

#### Scenario: Umbrella world-builder skill orchestrates all three
- **WHEN** a user invokes `postcard-world-builder` with a theme concept (such as "Kyoto Sakura" or "Hong Kong Neon")
- **THEN** the skill orchestrates font selection/creation, matching sticker pack creation, and Theme World creation into a single cross-referenced `catalog/bundles/<slug>/` bundle and validates the complete bundle offline
