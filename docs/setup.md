# Setup & Configuration

Prerequisites, external service setup (Clerk and Cloudflare R2), and environment variable reference for both `api/` and `web/`.

## 1. Local Prerequisites (Linux & macOS)

| Tool | Version | Required | Notes |
| --- | --- | --- | --- |
| **Go** | `1.26.0+` | Yes | Uses pure-Go SQLite (`modernc.org/sqlite`); no C compiler / CGO required. |
| **Bun** | `1.3.0+` | Yes | Manages `web/bun.lock`, runs Next.js 15, ESLint, and `bun test`. |
| **Make** | Any | Recommended | Powers `make setup`, `make dev`, `make verify`, etc. |
| `curl` | Any | Required for `make dev` | Used by `make dev` health checks and API smoke tests. |
| `sqlite3` | Any | Optional | Inspecting or backing up `api/data/postcards.db`. |
| `exiftool` | Any | Optional | Verifying EXIF stripping on uploaded images. |

```bash
go version    # expect go1.26.0+
bun --version # expect 1.3.0+
```

---

## 2. Clerk Authentication & RBAC Setup

Clerk authenticates **Partyholders** (`/create`, `/dashboard`, `/manage/[slug]`) and **Admins** (`/admin`, `/api/v1/admin/*`). Public recipient views (`/p/[slug]`) and RSVPs do not require sign-in.

### A. Create a Clerk Application
1. Create a free application in the [Clerk Dashboard](https://dashboard.clerk.com/).
2. Copy your keys into `web/.env.local`:
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
   - `CLERK_SECRET_KEY`
3. In Clerk Dashboard → **Configure** → **API Keys** (Show JWT / Frontend API URL), copy your JWKS URL and Issuer into `api/.env`:
   - `CLERK_JWKS_URL` — `https://<your-clerk-domain>/.well-known/jwks.json`
   - `CLERK_ISSUER` *(optional but recommended in prod)* — `https://<your-clerk-domain>`

> **Running without Clerk keys:** `web/src/middleware.ts` uses `clerkMiddleware`, so `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` are required to run the Next.js frontend. On the backend, if `CLERK_JWKS_URL` is unset, `api/` still starts and serves public endpoints (`/healthz`, `GET /api/v1/catalog`, `GET /api/v1/postcards/{slug}`, RSVPs) while rejecting bearer tokens on protected endpoints with `401 Unauthorized`.

### B. Expose the `role` Claim in Session Tokens (Required for `/admin`)
Both `web/src/middleware.ts` and `api/internal/http/auth.go` check Clerk JWT session claims for `role`, `public_metadata.role`, or `metadata.role` equal to `"admin"`.

1. In Clerk Dashboard → **Sessions** → **Customize session token**, add:
   ```json
   {
     "public_metadata": "{{user.public_metadata}}"
   }
   ```
2. To promote a user to admin, open **Users** → select the user → **Metadata** → **Public metadata** → set:
   ```json
   {
     "role": "admin"
   }
   ```
3. Have the user sign out and sign back in (or refresh their session) so the new JWT includes `public_metadata.role = "admin"`.

---

## 3. Media Storage & Cloudflare R2 Setup

On startup, `api/` automatically selects its media backend from environment variables:

```text
  R2_ACCOUNT_ID + R2_ACCESS_KEY_ID + R2_SECRET_ACCESS_KEY all set?
       ├── YES ──> Cloudflare R2 (also requires R2_PUBLIC_BASE_URL)
       └── NO  ──> Local disk fallback (./data/uploads served at /media/*)
```

Local development works out of the box with zero cloud storage setup. For production (or testing R2 locally), configure a Cloudflare R2 bucket (10 GB free tier):

1. **Create the bucket:** Cloudflare Dashboard → **R2 Object Storage** → **Create bucket** (e.g., `service-postcard-media`).
2. **Attach an isolated public media origin:** Open bucket → **Settings** → **Public Access**:
   - **Production:** Click **Connect Domain** and attach a dedicated subdomain (e.g., `media.example.com`) so uploaded media is isolated from your app's cookies and DOM.
   - **Staging only:** Enable the `r2.dev` subdomain (`https://pub-<id>.r2.dev`).
   - Save the base URL (no trailing slash) as `R2_PUBLIC_BASE_URL`.
3. **Create a scoped API token:** **R2 Object Storage** → **Overview** → **Manage R2 API Tokens** → **Create API token**:
   - Permissions: **Object Read & Write**
   - Scope: **Apply to specific buckets only** → select your bucket
   - Save **Access Key ID** (`R2_ACCESS_KEY_ID`), **Secret Access Key** (`R2_SECRET_ACCESS_KEY`), and **Account ID** (`R2_ACCOUNT_ID`).
4. **No bucket CORS or expiry rules needed:** Clients upload through the Go API (never directly to R2), which validates/sanitizes files server-side and stores them permanently under random UUID keys with `Cache-Control: public, max-age=31536000, immutable` and `X-Content-Type-Options: nosniff`.

---

## 4. Environment Variables Reference

### Backend (`api/`)

Template: [`api/.env.example`](../api/.env.example)

> **`.env` loading behavior:** The Go binary reads OS environment variables directly (`os.Getenv`). When you run `make dev` or `make api`, the `Makefile` automatically sources `api/.env` if present. If you run `go run ./cmd/server` directly, export it first with `set -a; source .env; set +a`.

| Variable | Default | Dev | Prod | Purpose |
| --- | --- | --- | --- | --- |
| `PORT` | `8080` | Optional | Optional | HTTP listen port. |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:3000` | Optional | **Required** | Comma-separated allowed browser origins (no trailing slash). |
| `DATABASE_URL` | `./data/postcards.db` | Optional | **Required** | Local SQLite file path (auto-migrated in WAL mode; seeds starter themes & fonts on fresh DB). |
| `CLERK_JWKS_URL` | *(empty)* | Required for auth | **Required** | Clerk JWKS endpoint used for stateless JWT verification. |
| `CLERK_ISSUER` | *(empty)* | Optional | Recommended | Expected JWT `iss` claim (enforced when set). |
| `UPLOAD_RATE_LIMIT_PER_MIN` | `10` | Optional | Optional | Max `POST /api/v1/uploads` requests per client IP per minute. |
| `LOCAL_MEDIA_DIR` | `./data/uploads` | Optional | Unused\* | Local disk directory for uploads when R2 is unset. |
| `LOCAL_MEDIA_BASE_URL` | `http://localhost:<PORT>/media` | Optional | Unused\* | Public base URL for local uploads when R2 is unset. |
| `R2_ACCOUNT_ID` | *(empty)* | Optional | **Required** | Cloudflare Account ID. |
| `R2_ACCESS_KEY_ID` | *(empty)* | Optional | **Required** | R2 S3-compatible Access Key ID. |
| `R2_SECRET_ACCESS_KEY` | *(empty)* | Optional | **Required** | R2 S3-compatible Secret Access Key. |
| `R2_BUCKET_NAME` | `service-postcard-media` | Optional | Optional | Target R2 bucket name. |
| `R2_PUBLIC_BASE_URL` | *(empty)* | Optional | **Required** | Isolated public R2 origin (startup fails if R2 creds are set without this). |

*\*Ignored when R2 credentials are configured.*

### Frontend (`web/`)

Template: [`web/.env.example`](../web/.env.example)

Next.js automatically loads `web/.env.local` (created by `make setup`).

| Variable | Default | Dev | Prod | Purpose |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:8080` | Optional | **Required** | Public Go API URL for browser requests (catalog, postcards, uploads, RSVPs, admin). |
| `API_BASE_URL` | Falls back to `NEXT_PUBLIC_API_BASE_URL` | Optional | Recommended | Server-side Go API URL for Next.js SSR fetches. |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | Optional | **Required** | Public frontend origin for share links, QR codes, and OpenGraph metadata. |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | *(empty)* | Required for auth | **Required** | Clerk publishable key for `<ClerkProvider>`. |
| `CLERK_SECRET_KEY` | *(empty)* | Required for auth | **Required** | Clerk server secret key for `clerkMiddleware` (`web/src/middleware.ts`). |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | `/sign-in` | Optional | Optional | Custom sign-in route. |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | `/sign-up` | Optional | Optional | Custom sign-up route. |
