# Proposal

## Why

Existing digital invitation platforms feel corporate or paywalled, while viral indie keepsake sites (such as Little Web World and 2luv) focus on love notes without structured invitation utility. We want to build a free, zero-signup digital postcard invitation generator that combines tactile scrapbook-and-envelope delight with practical 1-to-1 and 1-to-many invitation workflows.

## What Changes

- Introduce a Next.js (App Router, Bun) web application with an interactive Postcard Studio offering a composable 6-layer design engine (`surface`, `envelope`, `layout`, `accents`, `typography`, `motionMood`) and live preview.
- Introduce a tactile recipient reveal experience powered by Motion for React (`motion/react`) featuring envelope unsealing, wax seal break, 3D postcard flip, reduced-motion accessibility, and shareable link + QR code delivery.
- Introduce a Go HTTP API backend (`router.go`) handling postcard persistence, dual-mode RSVP responses (`personal` 1-to-1 replies and `group` 1-to-many guest lists with hashed host management tokens), and rate limiting.
- Introduce a defense-in-depth image upload pipeline in the Go backend that validates byte limits and magic bytes, rejects unsafe formats (such as SVG), decodes and re-encodes images to strip EXIF metadata and polyglot payloads, and stores sanitized files in Cloudflare R2 under random UUID keys.

## Capabilities

### New Capabilities
- `postcard-studio`: Composable multi-theme postcard creation studio with live preview, curated presets, and dual-mode (`personal` / `group`) invitation authoring.
- `postcard-reveal`: Shareable recipient view with tactile envelope unsealing, 3D front/back postcard flip, reduced-motion fallback, QR code sharing, and social link preview metadata.
- `invitation-rsvp`: Dual-mode invitation response system supporting 1-to-1 personal replies and 1-to-many group RSVPs with token-authenticated host management.
- `secure-media-upload`: Hardened Go image upload and sanitization pipeline storing verified, EXIF-stripped images in Cloudflare R2.

### Modified Capabilities

## Impact

- **Frontend (`web/`)**: New Next.js App Router TypeScript application managed with Bun, Tailwind CSS, and `motion/react`.
- **Backend (`api/`)**: New Go 1.26+ HTTP service structured around `router.go` with SQLite/Turso persistence and Cloudflare R2 object storage integration.
- **Infrastructure**: Requires a free-tier Cloudflare R2 bucket with an isolated public media origin, a free-tier SQL database (SQLite/Turso), and frontend/API deployment configuration.
- **Dependencies**: Adds `motion`, Tailwind CSS, QR code generation on the frontend; AWS SDK v2 for Go (S3/R2 compatible), SQL driver, and image decoding/encoding libraries on the backend.
