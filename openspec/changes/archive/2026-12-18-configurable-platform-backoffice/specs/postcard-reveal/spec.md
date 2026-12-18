## MODIFIED Requirements

### Requirement: Tactile Envelope Unsealing Sequence
When a recipient opens a valid postcard link, the system SHALL render the postcard's frozen Theme World snapshot — including its envelope styling, optional liner pattern, wax seal emblem, textures, and custom labels — and reveal the postcard after the recipient activates the seal.

#### Scenario: Recipient unseals a Theme World envelope
- **WHEN** a recipient opens a valid postcard link and taps or activates the wax seal
- **THEN** the seal breaks, the envelope flap opens revealing any configured liner pattern, and the postcard emerges with its Theme World styling intact even if the catalog theme was later modified or archived

#### Scenario: Accessing a nonexistent postcard link
- **WHEN** a visitor navigates to a postcard URL whose identifier does not exist
- **THEN** the system displays a friendly not-found state without exposing internal error details

### Requirement: Reduced Motion Accessibility
The recipient view SHALL respect the user's `prefers-reduced-motion` system setting by replacing 3D flips and multi-axis slides with simple opacity transitions and disabling ambient particle or floating effects while keeping all content, stickers, and actions accessible.

#### Scenario: Opening a themed postcard with reduced motion enabled
- **WHEN** a recipient with `prefers-reduced-motion: reduce` enabled opens and flips a postcard whose Theme World includes an ambient particle effect
- **THEN** the envelope reveal and front/back switch use opacity transitions without 3D rotation and the ambient particle effect does not animate

## ADDED Requirements

### Requirement: Both-Sides Normalized Sticker Rendering
The recipient view SHALL render all free-placed stickers from the postcard's snapshot on their assigned face (`front` or `back`) at their stored normalized percentage coordinates, scale, rotation, and z-index so placement remains proportional across mobile and desktop viewports.

#### Scenario: Viewing front and back placed stickers on mobile and desktop
- **WHEN** a recipient unseals and flips a postcard containing stickers placed on both faces
- **THEN** front-face stickers appear on the front face and back-face stickers appear on the back face at their exact proportional positions

### Requirement: Theme World Audio Playback
When a postcard's Theme World snapshot specifies audio, the recipient view SHALL support both R2-hosted audio tracks (started by the recipient's wax-seal tap gesture with a visible mute/unmute toggle) and validated Spotify Embed players (rendered as a compact player bar for the recipient to play).

#### Scenario: Wax-seal tap starts uploaded theme audio with mute control
- **WHEN** a recipient taps the wax seal on a postcard configured with an uploaded R2 audio track
- **THEN** the audio begins playing softly alongside a visible mute/unmute control

#### Scenario: Spotify-linked theme renders compact Spotify embed
- **WHEN** a recipient opens a postcard configured with a validated Spotify track URL
- **THEN** the recipient view displays a compact official Spotify embed player for that track without blocking postcard interactions
