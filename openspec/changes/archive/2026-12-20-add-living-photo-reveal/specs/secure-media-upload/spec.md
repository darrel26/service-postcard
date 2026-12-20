# Spec Delta

## ADDED Requirements

### Requirement: Validated Admin MP4 Video Uploads
The system SHALL provide an admin-only upload endpoint for Living Photo MP4 videos that enforces a hard 20 MB maximum payload size, verifies ISO BMFF / MP4 `ftyp` magic bytes (rejecting non-MP4 files, HTML, scripts, images, and other video containers regardless of client-declared MIME type or filename extension), and stores accepted videos under randomly generated UUID keys with `Content-Type: video/mp4`, immutable `Cache-Control`, and `X-Content-Type-Options: nosniff`.

#### Scenario: Admin uploads a valid MP4 video clip
- **WHEN** an authenticated admin uploads a 3 MB MP4 file containing valid ISO BMFF `ftyp` header bytes
- **THEN** the system stores the file in object storage under a random UUID key with `Content-Type: video/mp4` and returns its public media URL

#### Scenario: Rejecting an oversized video upload
- **WHEN** an authenticated admin attempts to upload a video file larger than 20 MB
- **THEN** the system aborts reading, rejects the request with `413 Request Entity Too Large`, and writes nothing to object storage

#### Scenario: Rejecting a disguised non-MP4 file on video upload
- **WHEN** an authenticated admin uploads an HTML, WebM, MOV-invalid, or SVG payload renamed with a `.mp4` extension or `video/mp4` MIME type
- **THEN** the system rejects the upload with `415 Unsupported Media Type` and writes nothing to object storage

#### Scenario: Rejecting video uploads from non-admin callers
- **WHEN** an anonymous user or non-admin partyholder sends a request to the admin video upload endpoint
- **THEN** the system rejects the request with `401 Unauthorized` or `403 Forbidden` and writes nothing to object storage
