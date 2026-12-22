# Admin Backoffice Guide (`/admin`)

The `/admin` backoffice lets users with the `admin` role manage reusable **Fonts**, **Sticker Packs**, and **Theme Worlds** (surfaces, textures, envelopes, wax emblems, layouts, copy labels, ambient effects, and audio) live without code changes or redeploys.

## 1. Prerequisites & Granting Admin Access

Access to `/admin` and `/api/v1/admin/*` is enforced in both Next.js middleware (`frontend/src/middleware.ts`) and the Go API (`backend/internal/http/auth.go`):

1. Configure your Clerk session token to include `public_metadata` (see [Setup §2B](./setup.md#b-expose-the-role-claim-in-session-tokens-required-for-admin)).
2. In the Clerk Dashboard, set the user's **Public metadata** to:
   ```json
   { "role": "admin" }
   ```
3. Sign out and sign back in, then open `/admin`.

Non-admin signed-in users receive `403 Forbidden`; unauthenticated visitors are redirected to `/sign-in` (or receive `401 Unauthorized` on API calls).

---

## 2. Catalog Lifecycle & Snapshot Immutability

Every catalog entity (Font, Sticker Pack, Theme World) has a status:

- **`draft`** — Visible only in `/admin`; omitted from `GET /api/v1/catalog` and the studio.
- **`published`** — Immediately served by `GET /api/v1/catalog` and selectable by partyholders in `/create`.
- **`archived`** — Hidden from `GET /api/v1/catalog` for new postcards.

> **Published postcards never break:** When a partyholder publishes a postcard, the resolved Theme World snapshot (colors, textures, font definitions, audio config, and placed sticker URLs) is frozen on that postcard record. Editing or archiving a catalog item later does **not** alter or break previously published postcards.

---

## 3. Managing Catalog Resources in `/admin`

### Fonts (`Fonts` tab)
Add typography options selectable in Theme Worlds and the studio:
- **Google Fonts (`source: "google"`):** Provide a display name, CSS font family (e.g., `Noto Serif JP`), and weights (e.g., `[400, 700]`).
- **Custom `.woff2` Fonts (`source: "woff2"`):** Upload a `.woff2` file via the upload control (stored in Supabase Storage/local media) and save the CSS family name.

### Sticker Packs (`Sticker Packs` tab)
Create themed collections of transparent stickers (partyholders can mix stickers from any published pack on both front and back faces, up to 12 stickers per postcard):
1. Create a pack (slug, name, status) and set it to `published` when ready.
2. Upload transparent PNG or WebP sticker images into the pack. Alpha transparency is preserved during server-side sanitization (unlike opaque JPEGs).
3. Configure each sticker's label, default scale, and default tilt (`rotationDeg`).

### Theme Worlds (`Theme Worlds` tab)
Compose complete themed experiences (e.g., Christmas, Valentine, Space, Hong Kong, Japanese) with:
- **Surface & Textures:** Desk/card colors, border/accent colors, optional desk & card texture overlay images (`POST /api/v1/admin/uploads/image`).
- **Envelope & Wax Seal:** Envelope body/flap colors, optional envelope liner image, air-mail stripe border toggle, wax seal color and emblem.
- **Layout & Typography:** Frame shape, photo placement, inner border style, default font, motion mood (`gentle`, `crisp`, `playful`).
- **Copy Labels & Featured Packs:** Custom front badge, correspondence/air-mail/stamp labels, and featured sticker pack IDs.
- **Ambient Effects:** Optional particle/glow presets (automatically disabled when a recipient has `prefers-reduced-motion: reduce`).
- **Theme Audio:**
  - `none` — Silent.
  - `uploaded` — Upload an `MP3`, `OGG`, or `M4A` track; starts softly when the recipient taps the wax seal, with a mute/unmute toggle.
  - `spotify` — Paste a valid Spotify URL matching `https://open.spotify.com/(track|album|playlist)/[A-Za-z0-9]+` (optional query parameters such as `?si=...` are accepted); renders a compact official Spotify embed player. Invalid URLs are rejected with `400 Bad Request`.

---

## 4. Admin Media Upload Constraints

All admin upload endpoints verify file magic bytes server-side, store accepted files under random UUID keys, and serve them with `X-Content-Type-Options: nosniff`:

| Asset Type | Endpoint | Accepted Formats | Max Size | Server Processing |
| --- | --- | --- | --- | --- |
| Image / Sticker / Texture | `POST /api/v1/admin/uploads/image` | JPEG, PNG, WebP (magic bytes) | **5 MB** (`4096×4096` max) | Decoded & re-encoded (EXIF stripped, polyglots neutralized, PNG/WebP alpha preserved) |
| Custom Font | `POST /api/v1/admin/uploads/font` | `.woff2` (`wOF2` magic bytes) | **2 MB** | Magic-byte validated, stored with `Content-Type: font/woff2` |
| Theme Audio | `POST /api/v1/admin/uploads/audio` | MP3, OGG, M4A (magic bytes) | **5 MB** | Magic-byte validated, stored with audio `Content-Type` |

---

## 5. Admin API Reference (`/api/v1/admin/*`)

All endpoints below require `Authorization: Bearer <clerk-jwt>` where the verified JWT includes the `admin` role.

| Resource | Endpoints |
| --- | --- |
| **Fonts** | `GET /api/v1/admin/fonts`, `POST /api/v1/admin/fonts`, `PUT /api/v1/admin/fonts/{id}`, `DELETE /api/v1/admin/fonts/{id}` |
| **Sticker Packs** | `GET /api/v1/admin/sticker-packs`, `POST /api/v1/admin/sticker-packs`, `PUT /api/v1/admin/sticker-packs/{id}`, `DELETE /api/v1/admin/sticker-packs/{id}` |
| **Stickers** | `POST /api/v1/admin/sticker-packs/{id}/stickers`, `PUT /api/v1/admin/stickers/{id}`, `DELETE /api/v1/admin/stickers/{id}` |
| **Theme Worlds** | `GET /api/v1/admin/themes`, `POST /api/v1/admin/themes`, `PUT /api/v1/admin/themes/{id}`, `DELETE /api/v1/admin/themes/{id}` |
| **Asset Uploads** | `POST /api/v1/admin/uploads/image`, `POST /api/v1/admin/uploads/font`, `POST /api/v1/admin/uploads/audio` |

Admins can also view all postcards via `GET /api/v1/me/postcards` (and `/dashboard`) and inspect RSVPs for any postcard at `/manage/{slug}`.
