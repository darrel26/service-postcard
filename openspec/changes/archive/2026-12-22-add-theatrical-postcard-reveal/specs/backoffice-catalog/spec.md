# Spec Delta: backoffice-catalog

## MODIFIED Requirements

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
