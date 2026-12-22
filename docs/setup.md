# Setup & Configuration

Prerequisites, external service setup (Clerk and Supabase), and environment variable reference for both `backend/` and `frontend/`.

## 1. Local Prerequisites (Linux & macOS)

| Tool | Version | Required | Notes |
| --- | --- | --- | --- |
| **Go** | `1.26.0+` | Yes | Pure-Go PostgreSQL driver (`pgx/v5`); no C compiler / CGO required. |
| **Bun** | `1.3.0+` | Yes | Manages `frontend/bun.lock`, runs Next.js 15, ESLint, and `bun test`. |
| **Make** | Any | Recommended | Powers `make setup`, `make dev`, `make verify`, etc. |
| `curl` | Any | Required for `make dev` | Used by `make dev` health checks and API smoke tests. |
| **Supabase CLI** or **Docker** | Any | Required for local dev/tests | Runs local PostgreSQL (`supabase start` on `:54322` or `docker run postgres:16`). |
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
2. Copy your keys into `frontend/.env.local`:
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
   - `CLERK_SECRET_KEY`
3. In Clerk Dashboard → **Configure** → **API Keys** (Show JWT / Frontend API URL), copy your JWKS URL and Issuer into `backend/.env`:
   - `CLERK_JWKS_URL` — `https://<your-clerk-domain>/.well-known/jwks.json`
   - `CLERK_ISSUER` *(optional in dev; required in prod with `APP_ENV=production`)* — `https://<your-clerk-domain>`

> **Running without Clerk keys:** `frontend/src/middleware.ts` uses `clerkMiddleware`, so `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` are required to run the Next.js frontend. On the backend, if `CLERK_JWKS_URL` is unset, `backend/` still starts and serves public endpoints (`/healthz`, `GET /api/v1/catalog`, `GET /api/v1/postcards/{slug}`, RSVPs) while rejecting bearer tokens on protected endpoints with `401 Unauthorized`.
>
> **Production Clerk proxy & Google OAuth:** For production DuckDNS proxy setup, custom Google OAuth credentials, and error troubleshooting, see [Troubleshooting & Migration Runbook §3](./troubleshooting.md#3-clerk-production-proxy--oauth-troubleshooting).

### B. Expose the `role` Claim in Session Tokens (Required for `/admin`)
Both `frontend/src/middleware.ts` and `backend/internal/http/auth.go` check Clerk JWT session claims for `role`, `public_metadata.role`, or `metadata.role` equal to `"admin"`.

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

## 3. Supabase Database & Media Storage Setup

### A. PostgreSQL Database (`DATABASE_URL`)
`backend/` requires a PostgreSQL connection URL in `DATABASE_URL` and automatically initializes all 6 tables (`postcards`, `rsvps`, `fonts`, `sticker_packs`, `stickers`, `theme_worlds`), enables default-deny Row-Level Security (`ENABLE ROW LEVEL SECURITY`) on every table, and seeds starter fonts and Theme Worlds on startup.

- **Local development & tests:** Run `supabase start` (default DB URL `postgres://postgres:postgres@127.0.0.1:54322/postgres?sslmode=disable`) or start a local Docker Postgres container:
  ```bash
  docker run --name postcard-pg -e POSTGRES_PASSWORD=postgres -p 54322:5432 -d postgres:16
  ```
- **Production (Supabase):** Open Supabase Dashboard → **Connect** → copy the **Transaction Pooler** (`:6543`) or **Session Pooler** (`:5432`) connection string with `?sslmode=require` into `DATABASE_URL`. The Go store uses `pgx/v5` simple protocol mode so it works safely with both poolers.
- **RLS safety:** All 6 tables have RLS enabled with zero public/anon policies so Supabase's PostgREST Data API cannot read `postcards.host_token_hash` or `rsvps`.

### B. Media Storage (Supabase Storage)

On startup, `backend/` automatically selects its media backend from environment variables:

```text
  SUPABASE_URL and SUPABASE_SECRET_KEY:
       ├── BOTH SET ──> Supabase Storage (bucket: SUPABASE_STORAGE_BUCKET)
       ├── ONE SET  ──> Fail fast (startup error to prevent silent misconfiguration)
       └── NEITHER  ──> Local disk fallback (./data/uploads served at /media/*)
```

Local development works out of the box with zero cloud storage setup. For production (or testing Supabase Storage locally), configure a Supabase Storage bucket:

1. **Create a public bucket:** Supabase Dashboard → **Storage** → **New bucket**:
   - Name: `service-postcard-media` (or set `SUPABASE_STORAGE_BUCKET` to match)
   - Toggle **Public bucket** **ON** so recipients can load photos, stickers, fonts, and audio directly from Supabase's isolated public origin (`https://<project-ref>.supabase.co/storage/v1/object/public/<bucket>/...`).
   - *(Optional MIME allowlist)* If you restrict allowed MIME types on the bucket, include all 7 supported types: `image/jpeg`, `image/png`, `image/webp`, `font/woff2`, `audio/mpeg`, `audio/ogg`, `audio/mp4`.
2. **Keep write access server-only (RLS):** Do **not** add `INSERT`, `UPDATE`, or `DELETE` RLS policies for `anon` or `authenticated` roles. Clients upload through the Go API (never directly to Supabase), which validates/sanitizes files server-side and writes using your secret/service-role key under random UUID keys with `Cache-Control: public, max-age=31536000, immutable`. Supabase's public storage endpoint serves objects with `X-Content-Type-Options: nosniff` and `Access-Control-Allow-Origin: *` (supporting cross-origin `.woff2` font loading).
3. **Copy credentials into `backend/.env`:**
   - **Project Settings → Data API** → **Project URL** (`https://<project-ref>.supabase.co`) → `SUPABASE_URL`
   - **Project Settings → API Keys** → **Secret key** (`sb_secret_...`) → `SUPABASE_SECRET_KEY`
   - *(Optional)* `SUPABASE_PUBLIC_BASE_URL` if serving the bucket through a custom domain or CDN (defaults to `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_STORAGE_BUCKET}`).

> **Supabase free-tier caveats:** The Supabase Free plan includes 1 GB storage, 5 GB egress/month (+ 5 GB cached egress), and auto-pauses inactive projects after 7 days (which breaks media URLs until unpaused). Immutable `Cache-Control` headers maximize CDN cache hits; consider a paid Supabase plan for production traffic.

---

## 4. Environment Variables Reference

### Backend (`backend/`)

Template: [`backend/.env.example`](../backend/.env.example)

> **`.env` loading behavior:** The Go binary reads OS environment variables directly (`os.Getenv`). When you run `make dev` or `make backend`, the `Makefile` automatically sources `backend/.env` if present. If you run `go run ./cmd/server` directly, export it first with `set -a; source .env; set +a`.

| Variable | Default | Dev | Prod | Purpose |
| --- | --- | --- | --- | --- |
| `APP_ENV` | `development` | Optional | **Recommended** | Set to `production` to enforce fail-fast startup validation (requires Supabase Storage, Clerk JWKS/Issuer, and non-localhost CORS). |
| `PORT` | `8080` | Optional | Optional | HTTP listen port. |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:3000` | Optional | **Required** | Comma-separated allowed browser origins (no trailing slash). |
| `TRUSTED_PROXIES` | *(empty)* | Optional | **Required behind proxy** | Comma-separated proxy IPs/CIDRs (e.g. `172.16.0.0/12` for Docker Caddy) trusted for `X-Forwarded-For`. |
| `DATABASE_URL` | *(empty)* | **Required** | **Required** | PostgreSQL connection URL (`postgres://` or `postgresql://`; local Supabase/Docker in dev, Supavisor pooler in prod). |
| `TEST_DATABASE_URL` | `postgres://postgres:postgres@127.0.0.1:54322/postgres?sslmode=disable` | Optional | Unused | PostgreSQL URL used by `go test ./...` (creates and drops an isolated schema per test). |
| `CLERK_JWKS_URL` | *(empty)* | Required for auth | **Required** | Clerk JWKS endpoint used for stateless JWT verification. |
| `CLERK_ISSUER` | *(empty)* | Optional | **Required** | Expected JWT `iss` claim (enforced when set). |
| `CLERK_AUTHORIZED_PARTIES` | *(empty)* | Optional | Recommended | Comma-separated allowed Clerk `azp` frontend origins. |
| `UPLOAD_RATE_LIMIT_PER_MIN` | `10` | Optional | Optional | Max `POST /api/v1/uploads` requests per client IP/user per minute. |
| `RSVP_RATE_LIMIT_PER_MIN` | `20` | Optional | Optional | Max `POST /api/v1/postcards/{slug}/rsvps` requests per client IP per minute. |
| `LOCAL_MEDIA_DIR` | `./data/uploads` | Optional | Unused\* | Local disk directory for uploads when Supabase Storage is unset. |
| `LOCAL_MEDIA_BASE_URL` | `http://localhost:<PORT>/media` | Optional | Unused\* | Public base URL for local uploads when Supabase Storage is unset. |
| `SUPABASE_URL` | *(empty)* | Optional | **Required** | Supabase project URL (e.g. `https://<project-ref>.supabase.co`). |
| `SUPABASE_SECRET_KEY` | *(empty)* | Optional | **Required** | Server-side Supabase secret API key (`sb_secret_...`) or legacy `service_role` key. |
| `SUPABASE_STORAGE_BUCKET` | `service-postcard-media` | Optional | Optional | Target public Supabase Storage bucket name. |
| `SUPABASE_PUBLIC_BASE_URL` | `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_STORAGE_BUCKET}` | Optional | Optional | Optional custom public media origin override. |

*\*Ignored when Supabase Storage credentials are configured.*

### Frontend (`frontend/`)

Template: [`frontend/.env.example`](../frontend/.env.example)

Next.js automatically loads `frontend/.env.local` (created by `make setup`).

| Variable | Default | Dev | Prod | Purpose |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_BACKEND_URL` | `http://localhost:8080` | Optional | **Required**\* | Public Go API URL for browser requests, or `same-origin` to use relative `/api/v1/...` paths behind Caddy/Ingress. |
| `BACKEND_URL` | Falls back to `NEXT_PUBLIC_BACKEND_URL` | Optional | **Required with `same-origin`**\* | Server-side Go API URL for Next.js SSR fetches (e.g. `http://backend:8080` over internal Docker/K8s network). |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | Optional | **Required** | Public frontend origin for share links, QR codes, and OpenGraph metadata. |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | *(empty)* | Required for auth | **Required** | Clerk publishable key for `<ClerkProvider>`. |
| `CLERK_SECRET_KEY` | *(empty)* | Required for auth | **Required** | Clerk server secret key for `clerkMiddleware` (`frontend/src/middleware.ts`). |
| `NEXT_PUBLIC_CLERK_PROXY_URL` | *(empty)* | Optional | Optional | Clerk Frontend API proxy URL (e.g. `https://<clerk-primary-domain>/__clerk`) when proxying Clerk through Caddy instead of DNS CNAMEs. |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | `/sign-in` | Optional | Optional | Custom sign-in route. |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | `/sign-up` | Optional | Optional | Custom sign-up route. |

*\*In Docker/CI production deploys, `deploy.yml` injects `NEXT_PUBLIC_BACKEND_URL=same-origin` at build time (from `FRONTEND_BUILD_ARGS`) and `deploy/compose.prod.yaml` injects `BACKEND_URL=http://backend:8080` at runtime — keep `BACKEND_URL` unset in Infisical `/frontend` so it does not override internal SSR routing.*
