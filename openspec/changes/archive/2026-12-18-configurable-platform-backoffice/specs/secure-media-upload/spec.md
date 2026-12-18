## MODIFIED Requirements

### Requirement: Image Sanitization and EXIF Metadata Stripping
Before storing any uploaded image, the system SHALL decode the image into raw pixel data and re-encode it into a clean web image format, stripping all EXIF metadata (including GPS coordinates and camera info) and neutralizing trailing polyglot bytes, while preserving alpha transparency for PNG and WebP assets.

#### Scenario: Stripping EXIF metadata on photo upload
- **WHEN** a sender uploads a smartphone JPEG containing GPS EXIF tags
- **THEN** the stored image in object storage contains zero EXIF metadata and renders cleanly as a valid image

#### Scenario: Preserving alpha transparency on sticker upload
- **WHEN** an admin uploads a transparent PNG or WebP sticker image
- **THEN** the sanitized stored image preserves its transparent alpha channel instead of flattening it onto an opaque JPEG background

## ADDED Requirements

### Requirement: Validated Admin Font and Audio Uploads
The system SHALL provide admin-only upload endpoints for custom `.woff2` fonts (verified via `wOF2` magic bytes, capped at 2 MB) and theme audio tracks (`MP3`, `OGG`, or `M4A` verified via magic bytes, capped at 5 MB), rejecting mismatched or unsupported file types and storing accepted assets under random UUID keys with explicit `Content-Type` and `X-Content-Type-Options: nosniff`.

#### Scenario: Admin uploads a valid woff2 font file
- **WHEN** an admin uploads a 300 KB `.woff2` file with valid `wOF2` magic bytes
- **THEN** the system stores it under a random UUID key with `Content-Type: font/woff2` and returns its media URL

#### Scenario: Rejecting a disguised executable or HTML file on font or audio upload
- **WHEN** an admin upload submits an HTML or script payload renamed with a `.woff2` or `.mp3` extension
- **THEN** the system rejects the upload with `415 Unsupported Media Type` and writes nothing to object storage
