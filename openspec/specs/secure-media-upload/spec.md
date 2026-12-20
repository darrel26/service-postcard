# secure-media-upload Specification

## Purpose

Safely accepts, validates, sanitizes, and stores user-uploaded postcard photos and admin media assets in Supabase Storage while preventing stored XSS, polyglot payloads, oversized uploads, and accidental EXIF privacy leaks.

## Requirements

### Requirement: Strict Upload Size and Format Verification
The upload endpoint SHALL enforce a hard 5 MB maximum payload size and SHALL verify the actual file magic bytes to allow only JPEG, PNG, and WebP images, rejecting SVG, HTML, PDF, GIF, and all other file types regardless of client-declared MIME type or filename extension.

#### Scenario: Uploading a valid JPEG or PNG photo
- **WHEN** a sender uploads a 2 MB JPEG image with valid JPEG magic bytes
- **THEN** the system accepts the image for sanitization and storage

#### Scenario: Rejecting an SVG disguised with a PNG extension or MIME type
- **WHEN** a client uploads an SVG payload labeled as `image/png`
- **THEN** the system rejects the upload with an unsupported media type error and writes nothing to object storage

#### Scenario: Rejecting an oversized upload
- **WHEN** a client attempts to upload a file larger than 5 MB
- **THEN** the system aborts reading and rejects the request with a payload-too-large error

### Requirement: Image Sanitization and EXIF Metadata Stripping
Before storing any uploaded image, the system SHALL decode the image into raw pixel data and re-encode it into a clean web image format, stripping all EXIF metadata (including GPS coordinates and camera info) and neutralizing trailing polyglot bytes, while preserving alpha transparency for PNG and WebP assets.

#### Scenario: Stripping EXIF metadata on photo upload
- **WHEN** a sender uploads a smartphone JPEG containing GPS EXIF tags
- **THEN** the stored image in object storage contains zero EXIF metadata and renders cleanly as a valid image

#### Scenario: Preserving alpha transparency on sticker upload
- **WHEN** an admin uploads a transparent PNG or WebP sticker image
- **THEN** the sanitized stored image preserves its transparent alpha channel instead of flattening it onto an opaque JPEG background

### Requirement: Safe Object Storage Naming and Delivery Headers
The system SHALL store sanitized images and validated admin media assets in Supabase Storage under randomly generated UUID keys (never using user-supplied filenames), upload exclusively from the API server with explicit `Content-Type` and immutable `Cache-Control` headers, and return a public URL served from an isolated media origin with `X-Content-Type-Options: nosniff` delivery.

#### Scenario: Stored object uses a UUID key and isolated Supabase origin
- **WHEN** an upload completes successfully with Supabase Storage configured
- **THEN** the object is written to Supabase Storage under a random UUID key with no user-supplied path components, with explicit `Content-Type` and immutable `Cache-Control` headers, and the returned URL points to the public Supabase Storage origin (or configured custom public base URL)

#### Scenario: Local development fallback when Supabase Storage is unconfigured
- **WHEN** neither Supabase Storage URL nor secret key is configured at startup
- **THEN** the system falls back to local disk storage and serves uploaded files with explicit `Content-Type`, immutable `Cache-Control`, and `X-Content-Type-Options: nosniff` headers

#### Scenario: Startup fails fast on partial Supabase Storage configuration
- **WHEN** only one of Supabase Storage URL or secret key is configured at startup
- **THEN** the server rejects startup with a configuration error instead of silently falling back to local disk storage

### Requirement: Upload Rate Limiting
The upload endpoint SHALL enforce per-client rate limiting to prevent storage abuse on the free tier.

#### Scenario: Exceeding the upload rate limit
- **WHEN** a single client exceeds the configured upload request rate window
- **THEN** the system rejects subsequent uploads with a too-many-requests error until the window resets

### Requirement: Validated Admin Font and Audio Uploads
The system SHALL provide admin-only upload endpoints for custom `.woff2` fonts (verified via `wOF2` magic bytes, capped at 2 MB) and theme audio tracks (`MP3`, `OGG`, or `M4A` verified via magic bytes, capped at 5 MB), rejecting mismatched or unsupported file types and storing accepted assets under random UUID keys with explicit `Content-Type` and `X-Content-Type-Options: nosniff`.

#### Scenario: Admin uploads a valid woff2 font file
- **WHEN** an admin uploads a 300 KB `.woff2` file with valid `wOF2` magic bytes
- **THEN** the system stores it under a random UUID key with `Content-Type: font/woff2` and returns its media URL

#### Scenario: Rejecting a disguised executable or HTML file on font or audio upload
- **WHEN** an admin upload submits an HTML or script payload renamed with a `.woff2` or `.mp3` extension
- **THEN** the system rejects the upload with `415 Unsupported Media Type` and writes nothing to object storage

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
