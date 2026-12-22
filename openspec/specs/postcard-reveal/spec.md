# postcard-reveal Specification

## Purpose

Delivers a tactile, animated digital postcard unsealing and viewing experience to recipients via a shareable link or QR code, with full reduced-motion accessibility and rich link previews.

## Requirements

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

### Requirement: Front-and-Back Postcard Flip
The recipient view SHALL allow toggling between the front visual side of the postcard and the back side containing the handwritten note, postmark, and invitation details.

#### Scenario: Flipping the postcard to read the back
- **WHEN** a recipient activates the flip control on the revealed postcard
- **THEN** the postcard transitions to display the back face with the sender's message and event details

### Requirement: Reduced Motion Accessibility
The recipient view SHALL respect the user's `prefers-reduced-motion` system setting by explicitly branching the wax-seal unseal to a short crossfade directly from the sealed envelope to the revealed postcard (without playing theatrical camera moves, parallax layers, or relying solely on `<MotionConfig>`), replacing 3D flips and multi-axis slides with simple opacity transitions, disabling ambient particle or floating effects, and preventing automatic playback of Living Photo video or pan-and-zoom animations (showing the static poster image with an explicit tap-to-play control instead) while keeping all content, stickers, and actions accessible.

#### Scenario: Opening a themed postcard with reduced motion enabled
- **WHEN** a recipient with `prefers-reduced-motion: reduce` enabled opens and flips a postcard whose Theme World includes a `revealScene` and an ambient particle effect
- **THEN** activating the wax seal transitions directly from the sealed envelope to the postcard via a short crossfade without playing the multi-beat theatrical camera scene, the front/back switch uses an opacity transition without 3D rotation, and the ambient particle effect does not animate

#### Scenario: Opening a Living Photo postcard with reduced motion enabled
- **WHEN** a recipient with `prefers-reduced-motion: reduce` enabled unseals a postcard configured with a Living Photo video or pan-and-zoom fallback
- **THEN** the postcard displays the static photo poster without autoplaying motion and provides an accessible Play control so the recipient can opt in to playback

### Requirement: Shareable Link Preview Metadata
Each published postcard URL SHALL serve OpenGraph and Twitter card metadata reflecting the postcard's title and sender so messaging apps render a meaningful preview card.

#### Scenario: Sharing a postcard link in a messaging app
- **WHEN** a link crawler fetches a valid postcard URL
- **THEN** the response includes OpenGraph title, description, and preview image tags for that postcard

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

### Requirement: In-Frame Living Photo Video Playback
When a postcard has `livingPhotoMode` set to `"video"` and a `videoUrl` present, the recipient view SHALL render a muted, inline, looping `<video>` element inside the postcard front's existing photo frame using the postcard's still `photoUrl` as its poster, SHALL begin preloading the video while the envelope is sealed, SHALL crossfade smoothly from the poster into video playback once the envelope unseals (unless reduced motion is enabled), SHALL pause playback when the postcard flips to the back face and resume when flipped back to the front, and SHALL silently fall back to the static photo if video playback or loading fails.

#### Scenario: Living Photo begins playing smoothly on envelope unseal
- **WHEN** a recipient without reduced motion opens a Living Photo postcard link and taps the wax seal
- **THEN** the muted video plays inline in a seamless loop inside the front photo frame without replacing Theme World audio, and crossfades from the original photo poster without a visible jump

#### Scenario: Video pauses on card flip and resumes on return
- **WHEN** a recipient flips a revealed Living Photo postcard to the back face and then flips back to the front face
- **THEN** the video pauses while the back face is shown and resumes playback when the front face is visible again (unless the recipient manually paused it)

#### Scenario: Silent fallback to static photo on video error
- **WHEN** the Living Photo video fails to load or cannot be decoded by the recipient's browser
- **THEN** the photo frame silently displays the postcard's static `photoUrl` without showing a broken media icon or error banner

### Requirement: Accessible Pause and Play Control for Moving Photos
Whenever a postcard renders an animated Living Photo (either `"video"` or `"fallback"`), the recipient view SHALL provide a keyboard-operable Pause/Play button with an accessible label and visible focus indicator (satisfying WCAG 2.2.2) whose activation does not accidentally flip the postcard.

#### Scenario: Recipient pauses and resumes a Living Photo without flipping the card
- **WHEN** a recipient clicks or activates the Pause/Play button on the front of a revealed Living Photo postcard
- **THEN** the Living Photo animation pauses or resumes immediately and the postcard remains on its front face

### Requirement: In-App Pan-and-Zoom Fallback Mode
When a postcard has `livingPhotoMode` set to `"fallback"` and a `photoUrl` present, the recipient view SHALL render a gentle, continuous slow pan-and-zoom motion on the still photo inside the existing photo frame (without any AI video asset), respecting both `prefers-reduced-motion` and the Pause/Play control.

#### Scenario: Recipient views a postcard configured with fallback motion
- **WHEN** a recipient without reduced motion unseals a postcard with `livingPhotoMode: "fallback"`
- **THEN** the still photo gently pans and zooms inside the photo frame, can be paused via the Pause/Play control, and displays no AI disclosure label

### Requirement: Keepsake Video Download and AI Disclosure
When a revealed postcard has `livingPhotoMode` set to `"video"`, the recipient view SHALL display a subtle, unobtrusive `"Animated with AI"` disclosure label on the card and a `"Save video"` action that downloads the 1080p `videoDownloadUrl` (falling back to `videoUrl` if no separate download URL is set), while OpenGraph link previews SHALL continue to use the static postcard photo.

#### Scenario: Recipient downloads the keepsake video
- **WHEN** a recipient unseals a Living Photo video postcard and activates the "Save video" button
- **THEN** the browser initiates a download or opens the configured 1080p MP4 keepsake asset while keeping the postcard interactive

#### Scenario: AI disclosure is shown only for AI-animated video
- **WHEN** a recipient views a postcard with `livingPhotoMode: "video"`
- **THEN** an unobtrusive "Animated with AI" label is visible on the card, whereas static postcards and `"fallback"` pan-and-zoom postcards do not display that label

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
