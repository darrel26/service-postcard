# Security Hardening Changelog & Deployment Impact

This document summarizes the security fixes applied following the focused security audit of `service-postcard`, including behavioral changes and deployment considerations.

---

## 1. Summary of Changes

### 1.1 Stored CSS Injection & Theme Snapshot Validation (High)
- **Backend ([backend/internal/http/catalog.go](../backend/internal/http/catalog.go)):**
  - `validatePlacedStickers` now **fails closed** when `theme` JSON fails to unmarshal into the expected snapshot structure (previously it silently returned `nil`, bypassing validation).
  - Added strict validation for `theme.font` (`cssFamily` allowlisted to safe characters, `source` must be `google` or `woff2`, `fileUrl` validated via `isSafeCSSURL`).
  - Added `isSafeCSSURL` validation (must be `http(s)` with no control characters or CSS `url()` breakout characters `"`, `'`, `(`, `)`, `\`) across all snapshot URL fields: `placedStickers[].imageUrl`, `surface.deskTextureUrl`, `surface.cardTextureUrl`, `envelope.linerImageUrl`, `envelope.waxSealIconUrl`, `layoutConfig.textureOverlayUrl`, and `ambientEffect.spriteUrl`.
  - Tightened `validateFontRequest` (`POST/PUT /api/v1/admin/fonts`) to apply the same `cssFamily` and `isSafeCSSURL` checks.
- **Frontend ([frontend/src/lib/font-loader.ts](../frontend/src/lib/font-loader.ts), [frontend/src/lib/themes.ts](../frontend/src/lib/themes.ts)):**
  - `useDynamicFont` now loads `.woff2` fonts via the browser `FontFace` API (`new FontFace(...)` + `document.fonts.add(...)`) instead of interpolating strings into `<style>.textContent`, with strict allowlist sanitization on `cssFamily` and `http(s)` URL validation on `fileUrl`.
  - `normalizeThemeSnapshot` sanitizes all external URLs on already-stored postcard snapshots as defense-in-depth.

### 1.2 JWKS Refresh Amplification Protection & `azp` Validation (High)
- **Backend ([backend/internal/http/auth.go](../backend/internal/http/auth.go), [backend/cmd/server/main.go](../backend/cmd/server/main.go)):**
  - Serialized JWKS refreshes with a dedicated mutex and added a 30-second refresh cooldown (`RefreshCooldown`) on unknown `kid` misses, preventing unauthenticated attackers from triggering outbound HTTP requests to `CLERK_JWKS_URL` using forged JWT headers with random `kid` values.
  - Bounded JWKS response decoding with `io.LimitReader(resp.Body, 1<<20)`.
  - Added optional `CLERK_AUTHORIZED_PARTIES` (`azp` claim allowlist) verification.

### 1.3 Rate-Limit Bypass & Memory Bound Hardening (Medium)
- **Backend ([backend/internal/http/router.go](../backend/internal/http/router.go), [backend/internal/http/ratelimit.go](../backend/internal/http/ratelimit.go), [backend/cmd/server/main.go](../backend/cmd/server/main.go)):**
  - `extractClientIP` no longer trusts `X-Forwarded-For` unconditionally. It only inspects `X-Forwarded-For` when `r.RemoteAddr` matches a configured entry in `TRUSTED_PROXIES`, walking from the **rightmost** IP to find the first untrusted client IP.
  - `POST /api/v1/uploads` now rate-limits by **both** client IP (`ip:<addr>`) and authenticated Clerk user ID (`user:<sub`), preventing bypass via IP rotation.
  - `IPRateLimiter` now enforces a strict 4,096-entry memory ceiling, evicting the earliest-expiring entry if active keys hit the cap.

### 1.4 Unauthenticated RSVP Flood Protection (Medium)
- **Backend ([backend/internal/http/router.go](../backend/internal/http/router.go), [backend/internal/store/postgres.go](../backend/internal/store/postgres.go), [backend/cmd/server/main.go](../backend/cmd/server/main.go)):**
  - Added per-IP rate limiting to `POST /api/v1/postcards/{slug}/rsvps` (`RSVP_RATE_LIMIT_PER_MIN`, default `20`).
  - Added per-postcard RSVP capacity checks (`CountRSVPsByPostcardID`): max `20` responses for `personal` postcards and `500` for `group` postcards (returns `409 Conflict` when reached).

### 1.5 Host Token Query-String Removal & Browser Scrubbing (Medium)
- **Backend ([backend/internal/http/router.go](../backend/internal/http/router.go)):**
  - `GET /api/v1/postcards/{slug}/manage` no longer accepts `?token=` in the URL query string. Callers must pass `X-Host-Token` header or an owner/admin `Authorization: Bearer <jwt>` header.
- **Frontend ([frontend/src/components/manage/HostManageClient.tsx](../frontend/src/components/manage/HostManageClient.tsx)):**
  - Supports `#token=...` URL fragments (never sent to servers) in addition to legacy `/manage/[slug]?token=...` browser links, and immediately strips `token=` from the address bar via `window.history.replaceState`.

### 1.6 Browser Security Headers, Public DTO Redaction & Local Media Streaming (Low / Hardening)
- **Frontend ([frontend/next.config.ts](../frontend/next.config.ts)):**
  - Added `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `Content-Security-Policy: frame-ancestors 'none'; object-src 'none'; base-uri 'self'` globally, plus `Referrer-Policy: no-referrer` on `/manage/:path*`.
- **Backend ([backend/internal/http/router.go](../backend/internal/http/router.go)):**
  - `GET /api/v1/postcards/{slug}` omits `ownerUserId` from the public unauthenticated response.
  - `GET /media/{path...}` (local dev disk store) now uses `os.OpenRoot` + `http.ServeContent` to stream files and block symlink escapes.

---

## 2. Deployment & Operational Impact

### Does this require database migrations or downtime?
- **No.** Zero schema changes are required. Both `backend/` and `frontend/` can be redeployed cleanly with zero downtime.

### New Optional Environment Variables (`backend/`)
All new variables have safe defaults and are backwards-compatible if left unset:

| Variable | Default | Production Recommendation |
|---|---|---|
| `TRUSTED_PROXIES` | *(empty — ignores `X-Forwarded-For`)* | **Set this if your Go API runs behind a reverse proxy/load balancer** (e.g., Fly.io, Render, Koyeb, Nginx) using the proxy's IP or CIDR (comma-separated). Without it, all requests behind a proxy share the proxy's `RemoteAddr` for IP rate limiting. |
| `CLERK_AUTHORIZED_PARTIES` | *(empty — `azp` not checked)* | Set to your exact frontend origin(s), e.g., `https://postcards.example.com`, to prevent Clerk tokens issued for other apps from being accepted. |
| `RSVP_RATE_LIMIT_PER_MIN` | `20` | Adjust if you expect many guests behind a shared venue Wi-Fi/NAT submitting RSVPs simultaneously. |

### Breaking / Behavioral Changes to Be Aware Of
1. **Direct API calls to `GET /api/v1/postcards/{slug}/manage?token=...` now return `401 Unauthorized`.**
   - The Next.js frontend already sends `X-Host-Token` via header, so the web UI (including legacy `/manage/<slug>?token=...` browser links) continues to work seamlessly.
   - Any external scripts or curl commands hitting the Go API directly with `?token=` must switch to `-H "X-Host-Token: <token>"`.
2. **Public `GET /api/v1/postcards/{slug}` no longer includes `ownerUserId`.**
   - Authenticated routes (`GET /api/v1/me/postcards`, `GET /api/v1/postcards/{slug}/manage`) still include `ownerUserId`.
3. **Strict `theme` JSON validation on `POST /api/v1/postcards`.**
   - Requests with invalid field types in `theme` or non-`http(s)` / malformed URLs in theme textures, stickers, or fonts now return `400 Bad Request`.
4. **Framing (`X-Frame-Options: DENY` / `frame-ancestors 'none'`).**
   - Pages in `frontend/` can no longer be embedded inside third-party `<iframe>`s.
