# Spec Delta: postcard-reveal

## MODIFIED Requirements

### Requirement: Tactile Envelope Unsealing Sequence
When a recipient opens a valid postcard link, the system SHALL render the postcard's frozen Theme World snapshot — including its envelope styling, optional liner pattern, wax seal emblem, textures, and custom labels — and reveal the postcard after the recipient activates the seal. When the postcard's Theme World defines a `revealScene` configuration, the system SHALL resolve that live `revealScene` from the catalog at read time without modifying stored postcard records or any host-frozen content, photo, stickers, audio, ambient effect, RSVP data, slug, or host links, and SHALL fall back to the standard envelope unsealing sequence if no `revealScene` is configured or if any scene asset fails to load.

#### Scenario: Recipient unseals a Theme World envelope
- **WHEN** a recipient opens a valid postcard link whose Theme World has no `revealScene` configured and taps or activates the wax seal
- **THEN** the seal breaks, the envelope flap opens revealing any configured liner pattern, and the postcard emerges with its frozen Theme World styling intact even if the catalog theme was later modified or archived

#### Scenario: Already-published postcard picks up a Theme World theatrical reveal upgrade
- **WHEN** a Theme World is updated in the catalog to add or revise a `revealScene` and a recipient opens a previously published `/p/[slug]` postcard referencing that `themeWorldSlug`
- **THEN** the recipient experiences the updated theatrical reveal while the postcard's stored text, photo, stickers, audio, ambient effect, RSVP data, slug, and host management links remain unchanged

#### Scenario: Missing or failed scene asset falls back cleanly
- **WHEN** a postcard's Theme World specifies a `revealScene` whose layer image asset fails to load or times out
- **THEN** the recipient view falls back to the standard envelope unsealing sequence without blocking the envelope or showing broken imagery

#### Scenario: Accessing a nonexistent postcard link
- **WHEN** a visitor navigates to a postcard URL whose identifier does not exist
- **THEN** the system displays a friendly not-found state without exposing internal error details

### Requirement: Reduced Motion Accessibility
The recipient view SHALL respect the user's `prefers-reduced-motion` system setting by explicitly branching the wax-seal unseal to a short crossfade directly from the sealed envelope to the revealed postcard (without playing theatrical camera moves, parallax layers, or relying solely on `<MotionConfig>`), replacing 3D flips and multi-axis slides with simple opacity transitions, disabling ambient particle or floating effects, and preventing automatic playback of Living Photo video or pan-and-zoom animations (showing the static poster image with an explicit tap-to-play control instead) while keeping all content, stickers, and actions accessible.

#### Scenario: Opening a themed postcard with reduced motion enabled
- **WHEN** a recipient with `prefers-reduced-motion: reduce` enabled opens and flips a postcard whose Theme World includes a `revealScene` and an ambient particle effect
- **THEN** activating the wax seal transitions directly from the sealed envelope to the postcard via a short crossfade without playing the multi-beat theatrical camera scene, the front/back switch uses an opacity transition without 3D rotation, and the ambient particle effect does not animate

#### Scenario: Opening a Living Photo postcard with reduced motion enabled
- **WHEN** a recipient with `prefers-reduced-motion: reduce` enabled unseals a postcard configured with a Living Photo video or pan-and-zoom fallback
- **THEN** the postcard displays the static photo poster without autoplaying motion and provides an accessible Play control so the recipient can opt in to playback

## ADDED Requirements

### Requirement: Five-Beat Theatrical Reveal Choreography
When a recipient without reduced motion activates the wax seal on a postcard whose Theme World provides a valid `revealScene`, the system SHALL play a directed ~4-second sequence in five ordered beats — Close-up, Break, Crossing, Establishing shot (up to 4 parallax layers with one camera move and one signature moment), and Landing — ending with the postcard settled and ready to flip.

#### Scenario: Directed five-beat reveal completes and hands off to the postcard
- **WHEN** a recipient taps or activates the wax seal on a postcard whose Theme World defines a valid `revealScene` and its scene assets have loaded
- **THEN** the reveal progresses in order through Close-up, Break, Crossing, Establishing shot, and Landing in approximately 4 seconds and settles on the interactive front face of the postcard ready to flip

#### Scenario: Mobile portrait and in-app browser compositing
- **WHEN** a recipient opens a theatrical reveal on a mobile portrait viewport or in-app browser
- **THEN** the reveal animates only compositor-friendly `transform` and `opacity` properties within the portrait stage without horizontal overflow or blocking initial envelope interaction

### Requirement: Keyboard-Accessible Skip Control During Reveal
While a theatrical reveal sequence is active, the recipient view SHALL display a visible, keyboard-accessible Skip control from the start of the sequence that immediately completes the reveal and settles the postcard in its interactive state.

#### Scenario: Recipient skips the theatrical reveal via tap or keyboard
- **WHEN** a recipient activates the Skip control (via pointer tap or keyboard Enter/Space) at any beat during the theatrical reveal
- **THEN** the theatrical scene terminates immediately, any reveal sound effect stops or hands off cleanly, and the revealed postcard settles in focus ready to flip

### Requirement: Photosensitive Flash-Rate Safety
The theatrical reveal engine SHALL enforce a strict flash-rate limit of no more than 3 luminance or sign-state flashes per second across all signature moments, including staggered neon sign sequences.

#### Scenario: Neon sign sequence respects flash-rate limit
- **WHEN** a Theme World configures a staggered neon-ignition signature moment
- **THEN** sign switch-on transitions are paced so no region flashes more than 3 times per second

### Requirement: Non-Blocking Scene Asset Preloading
The recipient view SHALL preload configured `revealScene` layer images in the background while the envelope is sealed so the envelope renders and remains immediately interactive without waiting on scene downloads.

#### Scenario: Envelope is interactive while scene assets preload
- **WHEN** a recipient opens `/p/[slug]` on a slow connection
- **THEN** the sealed envelope and wax seal render immediately without waiting for `revealScene` assets to finish downloading

### Requirement: Theatrical Reveal Sound Effects and Host Audio Handoff
When a `revealScene` specifies an optional sound effect, the recipient view SHALL start playback only from the recipient's wax-seal tap gesture, SHALL operate cleanly when the device or browser is muted, and SHALL crossfade or yield to any host/theme attached audio at Landing so the reveal sound never talks over the host's audio.

#### Scenario: Reveal sound effect crossfades into attached theme audio
- **WHEN** a recipient taps the wax seal on a postcard that has both a `revealScene` sound effect and an uploaded theme audio track
- **THEN** the reveal sound effect plays during the opening beats from the tap gesture and fades out as the attached theme audio fades in at Landing without overlapping loudly

#### Scenario: Muted or autoplay-blocked reveal completes without errors
- **WHEN** audio playback is muted or blocked by the recipient's browser when the wax seal is tapped
- **THEN** the five-beat visual theatrical reveal plays to completion and settles on the postcard without throwing errors or stalling
