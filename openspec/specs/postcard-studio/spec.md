# postcard-studio Specification

## Purpose

Allows senders to compose, customize, and preview digital invitation postcards across curated design presets and dual invitation modes without creating an account.

## Requirements

### Requirement: Composable Design Preset Selection
The studio SHALL load published Theme Worlds, Fonts, and Sticker Packs dynamically from the catalog API, and SHALL allow signed-in partyholders to select a Theme World and override individual visual layers (surface, envelope, layout, font, motion mood) with an immediate live preview.

#### Scenario: Selecting a catalog Theme World updates the live preview
- **WHEN** a signed-in partyholder selects a published Theme World from the live catalog in the studio
- **THEN** the live preview updates its colors, textures, envelope liner, wax emblem, layout, font, copy labels, ambient effect, and motion mood to match the Theme World

#### Scenario: Overriding a single layer preserves other customizations
- **WHEN** a partyholder changes only the font or envelope style after customizing the message and placed stickers
- **THEN** the live preview applies the overridden layer while retaining the message, placed stickers, and other selections

### Requirement: Dual Invitation Mode Authoring
The studio SHALL require partyholder authentication to create and publish postcards, SHALL let the partyholder choose between `personal` (1-to-1) and `group` (1-to-many) invitation modes with event details, and SHALL persist the postcard linked to the partyholder's user ID alongside an immutable snapshot of the resolved Theme World, fonts, audio, and placed stickers.

#### Scenario: Signed-in partyholder creates a personal 1-to-1 invitation postcard
- **WHEN** a signed-in partyholder selects `personal` mode, enters recipient details and message, and publishes the postcard
- **THEN** the system persists the postcard owned by that partyholder with its resolved visual snapshot and returns a shareable recipient link, a QR code, and a management link

#### Scenario: Signed-in partyholder creates a group 1-to-many invitation postcard
- **WHEN** a signed-in partyholder selects `group` mode, enters event details, and publishes the postcard
- **THEN** the system persists the postcard in group mode owned by that partyholder and returns a shareable link, a QR code, and a management link

### Requirement: Validation of Required Postcard Content
The system SHALL reject postcard creation requests that omit a title or message, or that exceed defined field length limits, returning a clear validation error without creating a partial record.

#### Scenario: Submitting an empty message
- **WHEN** a sender attempts to publish a postcard with an empty message
- **THEN** the system rejects the request with a validation error indicating that a message is required

### Requirement: Both-Sides Free-Placement Sticker Canvas
The studio SHALL allow partyholders to place, drag, rotate, scale, reorder, and remove stickers freely on both the front and back faces of the postcard, mixing stickers from any published sticker pack, stored as normalized percentage coordinates (`face`, `xPct`, `yPct`, `scale`, `rotationDeg`, `zIndex`) up to a maximum of 12 stickers per postcard.

#### Scenario: Mixing stickers from multiple packs on both postcard faces
- **WHEN** a partyholder drags a sticker from the "Hong Kong Neon" pack onto the front face and flips the card to place a sticker from the "Valentine" pack onto the back face
- **THEN** both stickers remain positioned at their normalized coordinates on their respective faces and are saved in the published postcard snapshot

#### Scenario: Enforcing maximum sticker limit
- **WHEN** a partyholder already has 12 stickers placed on a postcard and attempts to add another sticker
- **THEN** the studio prevents adding a 13th sticker and notifies the user of the 12-sticker limit
