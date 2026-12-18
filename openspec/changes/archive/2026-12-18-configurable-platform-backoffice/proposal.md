## Why

Currently, all postcard themes, fonts, and sticker badges are hardcoded in frontend TypeScript files and JSX conditionals, requiring a code edit and redeploy to add new themes or sticker packs, and there is no authentication or backoffice for managing assets or partyholder accounts. Making the platform data-driven with a Clerk-authenticated backoffice lets admins publish new Theme Worlds (e.g., Christmas, Valentine, Space, Hong Kong, Japanese), Sticker Packs, and Fonts live while giving partyholders signed-in authoring with both-sides free-placement stickers.

## What Changes

- **BREAKING** Require Clerk sign-in for partyholders creating or managing postcards (`/create`, `/dashboard`, `/manage/[slug]`), while keeping recipient reveal and RSVP (`/p/[slug]`) anonymous for attenders and preserving legacy `hostToken` links for existing postcards.
- Add Clerk authentication and stateless Go JWKS JWT verification with Role-Based Access Control (`admin` full-app + backoffice access, `partyholder` signed-in authoring and ownership, `attender` anonymous viewing/RSVP).
- Add an Admin Backoffice (`/admin` and `/api/v1/admin/*`) and public catalog endpoint (`GET /api/v1/catalog`) to create, update, publish, and archive **Fonts** (Google Fonts and `.woff2` uploads), **Sticker Packs** (multi-image transparent sticker uploads), and **Theme Worlds** (colors, paper/desk textures, envelope liners, wax seal emblems, custom copy labels, featured sticker packs, ambient effects, and Spotify or R2 audio).
- Replace hardcoded theme constants and layout/accent conditionals with a data-driven rendering engine and seed the 6 existing MVP themes into the catalog database.
- Upgrade the Postcard Studio and Recipient Reveal to support **both-sides free-placement stickers** (drag, rotate, scale, z-order on front and back with cross-pack mixing using normalized `%` coordinates) and save a frozen theme/font/sticker/audio snapshot at publish time so sent postcards never break when catalog items change.
- Extend secure media upload sanitization to preserve alpha transparency on PNG/WebP sticker uploads and validate admin-uploaded `.woff2` fonts and `MP3`/`OGG`/`M4A` audio files.

## Capabilities

### New Capabilities
- `auth-rbac`: Clerk authentication and stateless Go JWKS JWT verification enforcing role-based access across `admin`, `partyholder`, and anonymous `attender` personas.
- `backoffice-catalog`: Admin backoffice UI and APIs plus public catalog delivery for managing Fonts, Sticker Packs, and data-driven Theme Worlds (including ambient effects and Spotify/R2 audio).

### Modified Capabilities
- `postcard-studio`: Require signed-in partyholder access, consume live catalog Theme Worlds/Fonts/Sticker Packs, support both-sides free-placement cross-pack stickers, and persist immutable resolved snapshots on publish.
- `postcard-reveal`: Render data-driven Theme World visuals (textures, envelope liners, wax emblems, custom labels, reduced-motion-safe ambient effects), both-sides normalized free-placed stickers, and theme audio (R2 wax-seal playback or validated Spotify embed).
- `invitation-rsvp`: Allow signed-in partyholder owners and admins to view and manage their postcards via Clerk authentication alongside backward-compatible legacy `hostToken` access.
- `secure-media-upload`: Preserve alpha transparency on PNG/WebP sticker and asset uploads, and add magic-byte-validated admin upload flows for `.woff2` fonts and `MP3`/`OGG`/`M4A` audio tracks.

## Impact

- **Backend (`api/`)**: New Clerk JWKS JWT + RBAC middleware, SQLite/libSQL tables for `fonts`, `sticker_packs`, `stickers`, `theme_worlds`, and `owner_user_id` on `postcards`; new `/api/v1/catalog`, `/api/v1/me/postcards`, and `/api/v1/admin/*` endpoints; updated `internal/media/sanitize.go` for alpha preservation and font/audio validation.
- **Frontend (`web/`)**: Add `@clerk/nextjs` (`clerkMiddleware`, `<ClerkProvider>`, sign-in/up routes), `/admin` backoffice pages, `/dashboard` partyholder page, dynamic font loader, both-sides draggable sticker canvas, ambient effect renderer, and Spotify/R2 audio player.
- **Dependencies & Env**: Clerk publishable/secret keys and JWKS URL configuration (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_JWKS_URL`), plus Go JWT/JWKS verification library.
