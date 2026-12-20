# living-photo-fulfillment Specification

## Purpose

Provides an admin-only concierge fulfillment workflow for attaching, updating, or clearing Living Photo video renditions or non-AI pan-and-zoom fallback animations on published postcards, paired with an operator media preparation utility.

## Requirements

### Requirement: Admin-Only Postcard Lookup and Living Photo Attachment
The system SHALL provide admin-authenticated endpoints and a backoffice UI to look up an existing postcard by slug and attach, update, or clear its Living Photo configuration (`livingPhotoMode` of `""`, `"video"`, or `"fallback"`, a 720p playback `videoUrl`, and an optional 1080p `videoDownloadUrl`). Non-admin users and hosts SHALL NOT be permitted to upload video or mutate Living Photo fields.

#### Scenario: Admin attaches a 720p playback clip and 1080p download clip to a postcard
- **WHEN** an authenticated admin looks up a valid postcard by slug, uploads a 720p playback MP4 and a 1080p download MP4, and saves `livingPhotoMode: "video"`
- **THEN** the postcard record is updated with the stored video URLs and mode, and subsequent public fetches of that postcard include the Living Photo fields

#### Scenario: Admin enables non-AI pan-and-zoom fallback for a safety-blocked photo
- **WHEN** an authenticated admin saves `livingPhotoMode: "fallback"` on a postcard that has a `photoUrl`
- **THEN** the postcard record is updated with `livingPhotoMode: "fallback"` and clears any stale video URLs so the recipient reveal renders the in-app pan-and-zoom animation instead of AI video

#### Scenario: Admin clears a Living Photo back to a static postcard
- **WHEN** an authenticated admin saves `livingPhotoMode: ""` on a postcard
- **THEN** `videoUrl`, `videoDownloadUrl`, and `livingPhotoMode` are cleared and the recipient reveal renders the standard static photo

#### Scenario: Validation rejects invalid Living Photo combinations
- **WHEN** an admin submits `livingPhotoMode: "video"` with an empty `videoUrl`, or submits an unsupported `livingPhotoMode` value, or submits `livingPhotoMode: "fallback"` on a postcard without a `photoUrl`
- **THEN** the API rejects the request with `400 Bad Request` and leaves the postcard unchanged

#### Scenario: Non-admin partyholder or anonymous user attempts to attach a Living Photo
- **WHEN** a non-admin user or unauthenticated caller sends a request to look up or update a postcard's Living Photo via the admin endpoint
- **THEN** the API rejects the request with `401 Unauthorized` or `403 Forbidden`

### Requirement: Operator Media Preparation Utility
The repository SHALL include a local operator script that takes a raw source MP4 clip, strips all audio streams and container metadata, and outputs a web-optimized 720p H.264 MP4 (with faststart enabled for progressive mobile playback) alongside a silent 1080p H.264 MP4 for keepsake download.

#### Scenario: Operator prepares a raw Flow export for upload
- **WHEN** an operator runs the preparation script against a local MP4 clip
- **THEN** the script produces a muted, metadata-stripped 720p web MP4 and a muted, metadata-stripped 1080p download MP4 without requiring video transcoding binaries inside the production API container
