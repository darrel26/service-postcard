# postcard-reveal Specification

## Purpose

Delivers a tactile, animated digital postcard unsealing and viewing experience to recipients via a shareable link or QR code, with full reduced-motion accessibility and rich link previews.

## Requirements

### Requirement: Tactile Envelope Unsealing Sequence
When a recipient opens a valid postcard link, the system SHALL render the postcard's frozen Theme World snapshot — including its envelope styling, optional liner pattern, wax seal emblem, textures, and custom labels — and reveal the postcard after the recipient activates the seal.

#### Scenario: Recipient unseals a Theme World envelope
- **WHEN** a recipient opens a valid postcard link and taps or activates the wax seal
- **THEN** the seal breaks, the envelope flap opens revealing any configured liner pattern, and the postcard emerges with its Theme World styling intact even if the catalog theme was later modified or archived

#### Scenario: Accessing a nonexistent postcard link
- **WHEN** a visitor navigates to a postcard URL whose identifier does not exist
- **THEN** the system displays a friendly not-found state without exposing internal error details

### Requirement: Front-and-Back Postcard Flip
The recipient view SHALL allow toggling between the front visual side of the postcard and the back side containing the handwritten note, postmark, and invitation details.

#### Scenario: Flipping the postcard to read the back
- **WHEN** a recipient activates the flip control on the revealed postcard
- **THEN** the postcard transitions to display the back face with the sender's message and event details

### Requirement: Reduced Motion Accessibility
The recipient view SHALL respect the user's `prefers-reduced-motion` system setting by replacing 3D flips and multi-axis slides with simple opacity transitions, disabling ambient particle or floating effects, and preventing automatic playback of Living Photo video or pan-and-zoom animations (showing the static poster image with an explicit tap-to-play control instead) while keeping all content, stickers, and actions accessible.

#### Scenario: Opening a themed postcard with reduced motion enabled
- **WHEN** a recipient with `prefers-reduced-motion: reduce` enabled opens and flips a postcard whose Theme World includes an ambient particle effect
- **THEN** the envelope reveal and front/back switch use opacity transitions without 3D rotation and the ambient particle effect does not animate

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
