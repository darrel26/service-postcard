# Production Deployment Guide

How to build, configure, and deploy `service-postcard` on free-tier infrastructure.

Before deploying, complete the Clerk and Cloudflare R2 prerequisites in [Setup & Configuration](./setup.md).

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
        |   Vercel Hobby (web/)    |     |     |   Cloudflare R2 Bucket    |
        |   Next.js 15 App Router  |     |     |   Isolated Media Origin   |
        |   + Clerk Middleware     |     |     |   (media.example.com)     |
        +------------+-------------+     |     +-------------^-------------+
                     |                   |                   | S3 PutObject
          HTTPS JSON | (SSR)             |                   | (validated /
                     v                   v                   |  EXIF-stripped)
        +----------------------------------------------------+-------------+
        |      Go API Host (Fly.io / Oracle Free / Koyeb / Render)         |
        |      api/ binary (router.go, Clerk JWKS, rate limit, sanitizer)  |
        +------------------------------------+-----------------------------+
                                             |
                                             v
                               +---------------------------+
                               |  Mounted Persistent Disk  |
                               |  SQLite (WAL mode)        |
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

1. Point the service to `api/` (build `./cmd/server` as above and run `./bin/server`).
2. Configure the health check endpoint: `GET /healthz` (`200 OK`, `{"status":"ok"}`).
3. Mount a **persistent disk/volume** (e.g., `/var/data`) and set `DATABASE_URL=/var/data/postcards.db`. *(Verify persistent volume support on your host's free tier; Oracle Free and Fly.io support volumes, while Render's persistent disks require a paid plan.)*
4. Set all required production environment variables (see [Setup §4](./setup.md#backend-api)):
   - `PORT` (use your host's injected `PORT` if provided)
   - `CORS_ALLOWED_ORIGINS=https://postcards.example.com` (exact frontend origin, no trailing slash)
   - `DATABASE_URL=/var/data/postcards.db`
   - `CLERK_JWKS_URL=https://<your-clerk-domain>/.well-known/jwks.json`
   - `CLERK_ISSUER=https://<your-clerk-domain>`
   - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BASE_URL` (plus optional `R2_BUCKET_NAME`, defaults to `service-postcard-media`)
   - `UPLOAD_RATE_LIMIT_PER_MIN=10` (adjust as needed)
5. **Clerk production instance:** Ensure you also configure the `public_metadata` session token claim and assign `{"role": "admin"}` to your admin user(s) in your **production** Clerk instance (see [Setup §2B](./setup.md#b-expose-the-role-claim-in-session-tokens-required-for-admin)).

## 4. Database Persistence & Backup Caveats

- **Single instance only:** `api/internal/store/sqlite.go` uses local SQLite (`modernc.org/sqlite`) with `MaxOpenConns(1)` and WAL mode. Run **1 instance** attached to a persistent volume—do not horizontally scale multiple replicas against a local SQLite file, and never place `DATABASE_URL` on an ephemeral container filesystem.
- **Automatic schema migrations & seeding:** On first startup against a fresh DB, the Go API runs schema migrations and seeds the six starter Theme Worlds and default fonts automatically.
- **Online backups:** Snapshot the live database safely with `sqlite3`:

  ```bash
  mkdir -p /var/data/backups
  sqlite3 /var/data/postcards.db ".backup '/var/data/backups/postcards-$(date +%F).db'"
  ```

## 5. Pre-Launch Checklist

- [ ] `curl -fsS https://api.example.com/healthz` returns `{"status":"ok"}`
- [ ] `curl -fsS https://api.example.com/api/v1/catalog` returns the seeded starter Theme Worlds and Fonts
- [ ] Startup logs confirm both `configured Cloudflare R2 media store` and `configured Clerk JWKS verifier`
- [ ] `CORS_ALLOWED_ORIGINS` matches your exact `https://` frontend origin
- [ ] Unauthenticated requests to `/create`, `/dashboard`, and `/admin` redirect to sign-in; non-admin users get `403` on `/admin`
- [ ] Uploading a photo in `/create` returns a URL under `R2_PUBLIC_BASE_URL` with zero EXIF metadata (`exiftool` check)
- [ ] Admin can publish a Font, Sticker Pack, or Theme World in `/admin` and see it immediately in `/create`
- [ ] Full recipient flow verified: `/p/<slug>` (unseal + flip + stickers + audio + RSVP) → `/manage/<slug>` (signed-in owner/admin and legacy `?token=`)
- [ ] Persistent disk survives a backend restart/redeploy without losing postcards or admin catalog data
