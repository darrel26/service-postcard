# Spec Delta

## Purpose

Allows senders to compose, customize, and preview digital invitation postcards across curated design presets and dual invitation modes without creating an account.

## ADDED Requirements

### Requirement: Composable Design Preset Selection
The studio SHALL provide at least six curated design presets composed from independent surface, envelope, layout, accent, typography, and motion-mood layers, and SHALL allow senders to override individual layers with an immediate live preview.

#### Scenario: Selecting a curated preset updates the live preview
- **WHEN** a sender selects a curated design preset in the studio
- **THEN** the live preview updates its surface, envelope, layout, accents, typography, and motion mood to match the preset

#### Scenario: Overriding a single layer preserves other customizations
- **WHEN** a sender changes only the envelope style after customizing the message and typography
- **THEN** the live preview applies the new envelope style while retaining the message and typography selections

### Requirement: Dual Invitation Mode Authoring
The studio SHALL let a sender choose between `personal` (1-to-1) and `group` (1-to-many) invitation modes and enter event details including title, message, sender name, optional recipient name, date/time, and location.

#### Scenario: Creating a personal 1-to-1 invitation postcard
- **WHEN** a sender selects `personal` mode, enters recipient details and message, and publishes the postcard
- **THEN** the system persists the postcard and returns a shareable recipient link, a QR code, and a private host management link

#### Scenario: Creating a group 1-to-many invitation postcard
- **WHEN** a sender selects `group` mode, enters event details, and publishes the postcard
- **THEN** the system persists the postcard in group mode and returns a shareable link, a QR code, and a private host management link

### Requirement: Validation of Required Postcard Content
The system SHALL reject postcard creation requests that omit a title or message, or that exceed defined field length limits, returning a clear validation error without creating a partial record.

#### Scenario: Submitting an empty message
- **WHEN** a sender attempts to publish a postcard with an empty message
- **THEN** the system rejects the request with a validation error indicating that a message is required
