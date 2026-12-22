# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Partyholder (Host — primary creator):** Everyday hosts sending intimate personal notes and small-group invitations (dinners, birthdays, holidays, milestones). Signs in via Clerk to design postcards in `/create` and manage invitations and RSVPs in `/dashboard` and `/manage/[slug]` (legacy `?token=` host links also remain supported).
- **Attender (Recipient — primary viewer):** Friends, family, and guests opening a shared link (`/p/[slug]`), most commonly on mobile from chat apps (WhatsApp, iMessage, Instagram DM). Requires no account to unseal the envelope, flip the postcard, experience complimentary effects, or submit an RSVP.
- **Admin (Catalog operator):** Clerk-authenticated operator (`role: admin`) managing Fonts, Sticker Packs, Theme Worlds, and uploaded assets in `/admin` without code deploys.

## Product Purpose

Postcard Studio lets everyday hosts compose and send digital postcards and small-group invitations that feel like real tactile mail, while giving recipients an unhurried, zero-signup reveal and RSVP experience on mobile. Success means hosts can craft a personal keepsake in a curated Theme World without friction, and guests feel the warmth of physical stationery the moment they tap a link.

## Positioning

Unlike generic e-vite platforms built around event logistics or ticketing, Postcard Studio centers strictly on the tactile keepsake **postcard** itself—envelope unsealing, wax seal break, and 3D card flip—paired with curated Theme Worlds, dual-mode (`personal` 1-to-1 and `group` 1-to-many) zero-signup RSVPs, and exactly three complimentary enhancements: **Customizable Stickers**, **Audio Attachment**, and **Ambient Effects**. **Living Photo** (faithful, done-for-you subtle animation of a host's real photo, attached by an operator) is offered separately as a paid add-on outside the three complimentary enhancements.

## Operating Context

- **Recipient flow:** Postcard links (`/p/[slug]`) are shared primarily through mobile messaging apps (WhatsApp, iMessage, Instagram DM) and opened on mobile web browsers.
- **Host workflow:** Hosts compose postcards in `/create`, view sent invitations in `/dashboard`, and track/manage RSVPs in `/manage/[slug]`.
- **Catalog workflow:** Admins add and update Fonts, Sticker Packs, and Theme Worlds via `/admin` or portable authoring bundles in `catalog/bundles/` without redeploying the application.

## Capabilities and Constraints

- **Core product boundary:** The postcard itself is the core product. Complimentary additions are intentionally scoped to three features for now: **Customizable Stickers** (both-sides free placement), **Audio Attachment**, and **Ambient Effects**. **Living Photo** sits outside this complimentary set as a paid, done-for-you add-on fulfilled exclusively by admins (hosts never upload video directly).
- **Zero-signup Attender flow:** Guests must never be required to sign in or create an account to view a postcard or submit an RSVP.
- **Dual-mode RSVPs:** Supports both `personal` (1-to-1) and `group` (1-to-many) RSVP flows.
- **Runtime-configurable catalog:** All Fonts, Sticker Packs, and Theme Worlds remain admin-configurable without code deploys.
- **Media & security invariants:** Enforce a 5 MB upload cap on photos (and a 20 MB cap on admin-only MP4 Living Photo uploads), verify magic bytes (JPEG/PNG/WebP for images; ISO BMFF `ftyp` MP4 for admin video; reject SVG/HTML/PDF/GIF), decode and re-encode image uploads to strip EXIF metadata and neutralize polyglots, store under random UUID keys with `X-Content-Type-Options: nosniff`, hash cryptographically random host tokens, and maintain default-deny RLS on Postgres.
- **Monetization:** Core postcards and the three complimentary enhancements remain free and open; **Living Photo** is a paid, done-for-you add-on (initially concierge-fulfilled via manual payment, with automated checkout planned after demand validation).

## Brand Commitments

- **Name:** Postcard Studio (repository: `service-postcard`).
- **Voice:** Warm, intimate, and stationery-grounded ("Send invitations that feel like real mail").

## Evidence on Hand

- Working full-stack application (`frontend/` Next.js 15 App Router, `backend/` Go 1.26 HTTP API, `openspec/specs/` authoritative capability specs).
- Five authored catalog bundles in `catalog/bundles/`: `cozy-christmas`, `cozy-christmas-cats`, `hong-kong`, `hong-kong-neon`, and `stillness-and-warmth`.
- **Absences (do not fabricate):** No customer testimonials, press quotes, usage metrics, benchmarks, or pricing tiers exist yet.

## Product Principles

1. **The postcard is the product:** Keep the envelope, wax seal, and two-sided postcard at the center; treat stickers, audio, and ambient effects as complimentary enhancements rather than feature sprawl.
2. **Zero-friction mobile reveal:** Every shared link must open cleanly on mobile from chat apps with no sign-in wall between a guest and their postcard or RSVP.
3. **Curated worlds without redeploys:** Theme Worlds, fonts, and sticker packs live in an admin-configurable catalog so seasonal and personal collections can grow independently of app releases.
4. **Private and safe by default:** Sanitize all user uploads, strip camera/GPS metadata, and enforce strict boundaries between Attender, Partyholder, and Admin capabilities.
5. **Accessible tactile craft:** Tactile reveals and authoring tools must meet WCAG AA and honor `prefers-reduced-motion` so every guest can enjoy the keepsake.

## Accessibility & Inclusion

- Target standard: **WCAG AA** across recipient reveals, studio authoring, and management surfaces.
- All UI animations must respect `prefers-reduced-motion` via root `<MotionConfig reducedMotion="user">`.
