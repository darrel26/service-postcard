# Spec Delta

## Purpose

Delivers a tactile, animated digital postcard unsealing and viewing experience to recipients via a shareable link or QR code, with full reduced-motion accessibility and rich link previews.

## ADDED Requirements

### Requirement: Tactile Envelope Unsealing Sequence
When a recipient opens a valid postcard link, the system SHALL present a sealed envelope matching the postcard's theme and reveal the postcard after the recipient activates the seal.

#### Scenario: Recipient unseals the envelope
- **WHEN** a recipient opens a valid postcard link and taps or activates the wax seal
- **THEN** the seal breaks, the envelope flap opens, and the postcard emerges for viewing

#### Scenario: Accessing a nonexistent postcard link
- **WHEN** a visitor navigates to a postcard URL whose identifier does not exist
- **THEN** the system displays a friendly not-found state without exposing internal error details

### Requirement: Front-and-Back Postcard Flip
The recipient view SHALL allow toggling between the front visual side of the postcard and the back side containing the handwritten note, postmark, and invitation details.

#### Scenario: Flipping the postcard to read the back
- **WHEN** a recipient activates the flip control on the revealed postcard
- **THEN** the postcard transitions to display the back face with the sender's message and event details

### Requirement: Reduced Motion Accessibility
The recipient view SHALL respect the user's `prefers-reduced-motion` system setting by replacing 3D flips and multi-axis slides with simple opacity transitions while keeping all content and actions accessible.

#### Scenario: Opening a postcard with reduced motion enabled
- **WHEN** a recipient with `prefers-reduced-motion: reduce` enabled opens and flips a postcard
- **THEN** the envelope reveal and front/back switch complete using non-disorienting opacity transitions without 3D rotation

### Requirement: Shareable Link Preview Metadata
Each published postcard URL SHALL serve OpenGraph and Twitter card metadata reflecting the postcard's title and sender so messaging apps render a meaningful preview card.

#### Scenario: Sharing a postcard link in a messaging app
- **WHEN** a link crawler fetches a valid postcard URL
- **THEN** the response includes OpenGraph title, description, and preview image tags for that postcard
