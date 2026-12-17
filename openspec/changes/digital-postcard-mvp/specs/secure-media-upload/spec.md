# Spec Delta

## Purpose

Safely accepts, validates, sanitizes, and stores user-uploaded postcard photos in Cloudflare R2 while preventing stored XSS, polyglot payloads, oversized uploads, and accidental EXIF privacy leaks.

## ADDED Requirements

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
Before storing any uploaded image, the system SHALL decode the image into raw pixel data and re-encode it into a clean web image format, stripping all EXIF metadata (including GPS coordinates and camera info) and neutralizing trailing polyglot bytes.

#### Scenario: Stripping EXIF metadata on upload
- **WHEN** a sender uploads a smartphone JPEG containing GPS EXIF tags
- **THEN** the stored image in object storage contains zero EXIF metadata and renders cleanly as a valid image

### Requirement: Safe Object Storage Naming and Delivery Headers
The system SHALL store sanitized images in Cloudflare R2 under randomly generated UUID keys (never using user-supplied filenames), set explicit image `Content-Type` and `X-Content-Type-Options: nosniff` metadata, and return a URL served from an isolated media origin.

#### Scenario: Stored object uses a UUID key and safe headers
- **WHEN** an upload completes successfully
- **THEN** the object key is a random UUID with no user-supplied path components, and the returned URL points to the isolated R2 media origin

### Requirement: Upload Rate Limiting
The upload endpoint SHALL enforce per-client rate limiting to prevent storage abuse on the free tier.

#### Scenario: Exceeding the upload rate limit
- **WHEN** a single client exceeds the configured upload request rate window
- **THEN** the system rejects subsequent uploads with a too-many-requests error until the window resets
