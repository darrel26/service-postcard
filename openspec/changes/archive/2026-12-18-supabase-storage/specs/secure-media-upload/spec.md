## MODIFIED Requirements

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
