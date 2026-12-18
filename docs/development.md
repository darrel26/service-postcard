# Local Development Guide

Run the full `service-postcard` stack locally using the root [`Makefile`](../Makefile). By default, `api/` creates a local SQLite database (`api/data/postcards.db`), seeds the six starter Theme Worlds and default fonts automatically, and stores uploaded media on local disk (`api/data/uploads`).

Make sure you have completed [Setup & Configuration](./setup.md) (Go `1.26+`, Bun `1.3+`, and Clerk keys).

## 1. Local Architecture & Request Flow

```text
  Browser (http://localhost:3000)
     │
     ├── Pages (/, /create, /dashboard, /admin, /p/[slug], /manage/[slug])
     │         └──> Next.js Dev (web/, :3000) + Clerk middleware
     │                   │
     │        SSR fetch  │ (API_BASE_URL)
     │                   v
     └── JSON API & Uploads (NEXT_PUBLIC_API_BASE_URL) ──> Go API (api/, :8080)
                                                             ├── Clerk JWKS verifier
                                                             ├── SQLite: api/data/postcards.db
                                                             └── Media:  api/data/uploads
                                                                         (served at /media/*)
```

## 2. First-Time Setup

```bash
# 1. Create web/.env.local from web/.env.example and run bun install
make setup

# 2. Create api/.env from api/.env.example (auto-sourced by make dev / make api)
cp api/.env.example api/.env
```

Edit `web/.env.local` with your Clerk keys (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`) and `api/.env` with `CLERK_JWKS_URL` (and optionally `CLERK_ISSUER`).

## 3. Makefile Workflows

| Command | What It Does |
| --- | --- |
| `make help` | Print all available targets and descriptions. |
| `make setup` | Copy `web/.env.example` → `web/.env.local` (if missing) and install `web/node_modules`. |
| `make dev` *(aliases: `make up`, `make run`)* | Build & start Go API (`:8080`), wait for `/healthz`, then launch Next.js dev (`:3000`). Stops both cleanly on `Ctrl+C`. |
| `make api` | Build and run only the Go API (`:8080`), auto-sourcing `api/.env` if present. |
| `make web` | Run only the Next.js dev server (`:3000`). |
| `make test` | Run `go test ./...` and `bun test`. |
| `make lint` | Run `go vet ./...` and `bun run lint`. |
| `make build` | Build `api/bin/server` and run `bun run build`. |
| `make verify` | Run `make test`, `make lint`, and `make build` in sequence. |
| `make clean-data` | Delete `api/data` (local SQLite DB + local uploads; re-seeded on next startup). |
| `make clean` | Delete build artifacts (`api/bin`, `web/.next`). |

Start the full stack in one terminal:

```bash
make dev
```

You should see:
- `Go API ready at http://localhost:8080`
- `Starting Next.js frontend at http://localhost:3000 ...`

## 4. End-to-End Smoke Test Checklist

### Public API Checks (`curl`)

```bash
# 1. Health check
curl -fsS http://localhost:8080/healthz
# Expect: {"status":"ok"}

# 2. Public catalog (seeded starter Theme Worlds, Fonts, Sticker Packs)
curl -fsS http://localhost:8080/api/v1/catalog
# Expect: JSON containing "themes" (6 starter themes), "fonts", and "stickerPacks"

# 3. Protected endpoint rejects unauthenticated calls
curl -i -X POST http://localhost:8080/api/v1/postcards \
  -H "Content-Type: application/json" \
  -d '{"mode":"personal","content":{"title":"Test","message":"Hello"}}'
# Expect: HTTP 401 Unauthorized
```

### Browser Check

- [ ] Sign in via `http://localhost:3000/sign-in`.
- [ ] Open `/create`, pick a seeded Theme World, upload a photo, place stickers on both front and back faces, and publish.
- [ ] Open `/dashboard` and confirm the new postcard appears with share and manage links.
- [ ] Open `/p/<slug>` (even in an incognito window): unseal the envelope, flip the postcard, verify front/back stickers and theme audio, and submit an RSVP.
- [ ] Open `/manage/<slug>` while signed in as the creator (or via the legacy `?token=<hostToken>` link) and confirm the RSVP appears.
- [ ] *(Admin user)* Open `/admin` and verify you can manage Fonts, Sticker Packs, and Theme Worlds (see [Admin Backoffice Guide](./admin-guide.md)).

## 5. Troubleshooting

| Symptom | Likely Cause | Fix |
| --- | --- | --- |
| `401 Unauthorized` on `/create` publish or uploads | `CLERK_JWKS_URL` missing/wrong in `api/.env`, or `CLERK_ISSUER` mismatch | Verify `CLERK_JWKS_URL` in `api/.env` matches your Clerk instance and restart `make dev`. |
| `403 Forbidden` on `/admin` | Clerk user lacks `public_metadata.role = "admin"` or session token doesn't include `public_metadata` | Follow [Setup §2B](./setup.md#b-expose-the-role-claim-in-session-tokens-required-for-admin), then sign out and sign back in. |
| Changes in `api/.env` have no effect | Running `go run ./cmd/server` directly instead of `make dev` / `make api` | Use `make dev` or `make api`, or run `set -a; source api/.env; set +a` before `go run`. |
| Browser shows CORS error calling `:8080` | Frontend origin differs from `CORS_ALLOWED_ORIGINS` (e.g. `127.0.0.1` vs `localhost`) | Open `http://localhost:3000` or add your origin to `CORS_ALLOWED_ORIGINS`. |
| `failed to initialize R2 store: incomplete R2 configuration` | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY` are set, but `R2_PUBLIC_BASE_URL` is empty | Set `R2_PUBLIC_BASE_URL`, or unset the `R2_*` vars to use local disk fallback. |
| `address already in use` on `:8080` or `:3000` | Another local process is bound to the port | Stop the conflicting process, or override `PORT` in `api/.env` (and `NEXT_PUBLIC_API_BASE_URL` in `web/.env.local`). For `:3000`, run `cd web && bun run dev -- -p 3001` and update `CORS_ALLOWED_ORIGINS` (in `api/.env`) + `NEXT_PUBLIC_SITE_URL` (in `web/.env.local`). |
| Want a fresh local database & uploads | Stale local dev data | Stop the server and run `make clean-data` (recreated and re-seeded on next start). |
