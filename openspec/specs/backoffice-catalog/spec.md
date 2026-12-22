# backoffice-catalog Specification

## Purpose

Provides an admin-only backoffice and public catalog delivery layer for managing reusable Fonts, Sticker Packs, and data-driven Theme Worlds without code changes or redeploys.

## Requirements

### Requirement: Font Catalog Management
The backoffice SHALL allow admins to create, update, publish, and archive font definitions sourced either from Google Fonts (family name and weights) or uploaded `.woff2` font files stored in object storage, and expose published fonts through the public catalog API.

#### Scenario: Admin adds a Google Font to the catalog
- **WHEN** an admin creates and publishes a font entry with source `google`, family `Noto Serif JP`, and weights `[400, 700]`
- **THEN** the font is persisted and returned in `GET /api/v1/catalog` for immediate selection in the studio

#### Scenario: Admin uploads a custom woff2 font
- **WHEN** an admin uploads a valid `.woff2` font file and saves a published font record
- **THEN** the system stores the validated font in object storage and includes its URL and CSS family in the catalog

### Requirement: Sticker Pack Management
The backoffice SHALL allow admins to create, edit, publish, and archive named sticker packs and upload multiple transparent image stickers into each pack with label, default scale, and default tilt metadata.

#### Scenario: Admin creates a sticker pack and uploads stickers
- **WHEN** an admin creates a sticker pack named "Hong Kong Neon", uploads transparent PNG/WebP sticker images, and sets the pack status to `published`
- **THEN** the pack and its stickers appear in `GET /api/v1/catalog` for partyholders to place on postcards

#### Scenario: Draft or archived sticker packs are hidden from the studio catalog
- **WHEN** a sticker pack has status `draft` or `archived`
- **THEN** `GET /api/v1/catalog` omits that pack from the public catalog while preserving previously published postcards that already reference its sticker URLs

### Requirement: Theme World Configuration
The backoffice SHALL allow admins to create, update, publish, and archive Theme Worlds (such as Christmas, Valentine, Space, Hong Kong, or Japanese) with configurable surface colors, paper/desk texture overlays, envelope colors/liners, wax seal emblems, layout configuration, default fonts, featured sticker packs, custom copy labels, ambient effect presets, optional theme audio, and an optional catalog-configurable `revealScene` definition so theatrical reveals can be authored and updated without code deploys.

#### Scenario: Admin publishes a new Theme World
- **WHEN** an admin creates a Theme World named "Hong Kong" with custom neon palette, envelope liner, wax emblem, copy labels, ambient glow preset, and a Spotify track URL, and sets status to `published`
- **THEN** the Theme World is persisted and immediately returned by `GET /api/v1/catalog` without redeploying the application

#### Scenario: Admin configures a theatrical revealScene on a Theme World
- **WHEN** an admin saves a Theme World with a valid `revealScene` specifying a one-sentence direction, break effect, camera move, up to 4 parallax layers, signature moment, and optional reveal SFX URL
- **THEN** the backend validates and persists the `revealScene` in `theme_worlds.config_json` and serves it on subsequent catalog and postcard reads without a redeploy

#### Scenario: Rejecting an invalid revealScene configuration
- **WHEN** an admin submits a Theme World whose `revealScene` has more than 4 layers, an unsupported camera move or break/signature primitive, a non-HTTPS/invalid asset URL, or a flash-rate/stagger interval exceeding the 3 flashes/sec safety cap
- **THEN** the system rejects the request with a `400 Bad Request` validation error describing the failing field

#### Scenario: Rejecting an invalid Spotify track URL
- **WHEN** an admin configures a Theme World with `audio.kind = "spotify"` and a URL that does not match `https://open.spotify.com/(track|album|playlist)/[A-Za-z0-9]+`
- **THEN** the system rejects the request with a `400 Bad Request` validation error

### Requirement: Public Catalog Delivery and Default Seeding
The system SHALL seed the six starter MVP themes and default fonts into the catalog database on initial startup and SHALL serve all published Theme Worlds, Sticker Packs, and Fonts via `GET /api/v1/catalog`.

#### Scenario: Fresh database serves seeded starter themes
- **WHEN** the backend starts against a newly initialized database and a client requests `GET /api/v1/catalog`
- **THEN** the response includes the six seeded published starter Theme Worlds and their default fonts
