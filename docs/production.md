# Production Deployment Guide

How to build, configure, and deploy `service-postcard` on free-tier infrastructure.

Before deploying, complete the Clerk and Supabase (PostgreSQL + Storage) prerequisites in [Setup & Configuration](./setup.md).

## 1. Production Architecture

```text
                       +-----------------------------------+
                       |   Browser (Attender / Host /      |
                       |            Admin)                 |
                       +---+-------------+-------------+---+
                           |             |             |
            HTTPS (HTML/JS)|  HTTPS JSON |             | HTTPS (sanitized media:
             + Clerk auth  |  & Uploads  |             |  images, .woff2, audio)
                           v             |             v
        +--------------------------+     |     +---------------------------+
        |   Vercel Hobby (web/)    |     |     |  Supabase Storage Bucket  |
        |   Next.js 15 App Router  |     |     |   Isolated Media Origin   |
        |   + Clerk Middleware     |     |     |   (*.supabase.co)         |
        +------------+-------------+     |     +-------------^-------------+
                     |                   |                   | Storage REST API
          HTTPS JSON | (SSR)             |                   | (validated /
                     v                   v                   |  EXIF-stripped)
        +----------------------------------------------------+-------------+
        |      Go API Host (Fly.io / Oracle Free / Koyeb / Render)         |
        |      api/ binary (router.go, Clerk JWKS, rate limit, sanitizer)  |
        +------------------------------------+-----------------------------+
                                             |
                                             v
                               +---------------------------+
                               |   Supabase PostgreSQL     |
                               |   (Supavisor Pooler + RLS)|
                               +---------------------------+
```

## 2. Building Production Artifacts

Verify everything locally first with `make verify`, or build artifacts explicitly:

### Backend (`api/`)

Build a single static Go binary (no CGO required):

```bash
cd api
CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o bin/server ./cmd/server
```

To test the production binary locally with `api/.env`:

```bash
set -a; source .env; set +a
./bin/server
```

### Frontend (`web/`)

```bash
cd web
bun install --frozen-lockfile
bun run build
bun run start
```

## 3. Hosting Setup

### Frontend (`web/`) — Vercel Hobby

1. Import the repository in Vercel and set **Root Directory** to `web`.
2. Build settings (auto-detected via `web/bun.lock`, or set explicitly):
   - **Install Command:** `bun install --frozen-lockfile`
   - **Build Command:** `bun run build`
   - **Framework Preset:** `Next.js`
3. Set production environment variables (see [Setup §4](./setup.md#frontend-web)):
   - `NEXT_PUBLIC_API_BASE_URL=https://api.example.com`
   - `API_BASE_URL=https://api.example.com`
   - `NEXT_PUBLIC_SITE_URL=https://postcards.example.com`
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_...`
   - `CLERK_SECRET_KEY=sk_live_...`

### Backend (`api/`) — Free-Tier Go Host (Fly.io / Oracle Free / Koyeb / Render)

1. Point the service to `api/` (build `./cmd/server` as above and run `./bin/server`). No persistent disk or volume is required because all state lives in Supabase PostgreSQL and Supabase Storage.
2. Configure the health check endpoint: `GET /healthz` (`200 OK`, `{"status":"ok"}`).
3. Set all required production environment variables (see [Setup §4](./setup.md#backend-api)):
   - `PORT` (use your host's injected `PORT` if provided)
   - `CORS_ALLOWED_ORIGINS=https://postcards.example.com` (exact frontend origin, no trailing slash)
   - `DATABASE_URL=postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres?sslmode=require` (Supavisor Transaction or Session Pooler)
   - `CLERK_JWKS_URL=https://<your-clerk-domain>/.well-known/jwks.json`
   - `CLERK_ISSUER=https://<your-clerk-domain>`
   - `CLERK_AUTHORIZED_PARTIES=https://postcards.example.com` (recommended: restricts accepted Clerk JWT `azp` claim to your frontend origin)
   - `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (plus optional `SUPABASE_STORAGE_BUCKET`, defaults to `service-postcard-media`, and optional `SUPABASE_PUBLIC_BASE_URL`)
   - `UPLOAD_RATE_LIMIT_PER_MIN=10` (per IP and per authenticated user; adjust as needed)
   - `RSVP_RATE_LIMIT_PER_MIN=20` (per IP; adjust as needed)
   - `TRUSTED_PROXIES` (comma-separated reverse-proxy IPs/CIDRs; set this if your Go host runs behind a load balancer/proxy so `X-Forwarded-For` is trusted only from that proxy)
4. **Clerk production instance:** Ensure you also configure the `public_metadata` session token claim and assign `{"role": "admin"}` to your admin user(s) in your **production** Clerk instance (see [Setup §2B](./setup.md#b-expose-the-role-claim-in-session-tokens-required-for-admin)).

## 4. Database Operations & Supabase Notes

- **Stateless Go API:** Because persistence lives in Supabase PostgreSQL, the Go API can be redeployed or scaled without persistent local volumes.
- **Automatic schema migrations, RLS & seeding:** On startup, `api/` idempotently ensures all 6 tables and indexes exist, enables Row-Level Security (`ENABLE ROW LEVEL SECURITY`) with zero public/anon policies, and seeds the six starter Theme Worlds and default fonts when empty.
- **Connection pooling:** `pgx/v5` runs with `QueryExecModeSimpleProtocol` and `MaxOpenConns(10)`, making it compatible with both Supavisor Transaction Pooler (`:6543`) and Session Pooler (`:5432`).
- **Backups & free-tier caveats:** Managed by Supabase (daily backups on paid plans; free-tier projects auto-pause after 7 days of inactivity).

## 5. Pre-Launch Checklist

- [ ] `curl -fsS https://api.example.com/healthz` returns `{"status":"ok"}`
- [ ] `curl -fsS https://api.example.com/api/v1/catalog` returns the seeded starter Theme Worlds and Fonts
- [ ] Startup logs confirm both `configured Supabase Storage media store` and `configured Clerk JWKS verifier`
- [ ] `CORS_ALLOWED_ORIGINS` matches your exact `https://` frontend origin
- [ ] Unauthenticated requests to `/create`, `/dashboard`, and `/admin` redirect to sign-in; non-admin users get `403` on `/admin`
- [ ] Uploading a photo in `/create` returns a public Supabase Storage URL (or `SUPABASE_PUBLIC_BASE_URL`) with zero EXIF metadata (`exiftool` check)
- [ ] Admin can publish a Font, Sticker Pack, or Theme World in `/admin` and see it immediately in `/create`
- [ ] Full recipient flow verified: `/p/<slug>` (unseal + flip + stickers + audio + RSVP) → `/manage/<slug>` (signed-in owner/admin and legacy `?token=`)
- [ ] Supabase Dashboard confirms all 6 tables (`postcards`, `rsvps`, `fonts`, `sticker_packs`, `stickers`, `theme_worlds`) have Row-Level Security enabled with zero public/anon policies
