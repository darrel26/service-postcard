# Local Development Guide

Run the full `service-postcard` stack locally using the root [`Makefile`](../Makefile). Connect `backend/` to a local PostgreSQL instance (`supabase start` or Docker Postgres via `DATABASE_URL`)—on startup it creates all 6 tables with RLS enabled and seeds the six starter Theme Worlds and default fonts automatically. Uploaded media defaults to local disk (`backend/data/uploads`) unless `SUPABASE_URL` and `SUPABASE_SECRET_KEY` are set.

Make sure you have completed [Setup & Configuration](./setup.md) (Go `1.26+`, Bun `1.3+`, and Clerk keys).

## 1. Local Architecture & Request Flow

```text
  Browser (http://localhost:3000)
     │
     ├── Pages (/, /create, /dashboard, /admin, /p/[slug], /manage/[slug])
     │         └──> Next.js Dev (frontend/, :3000) + Clerk middleware
     │                   │
     │        SSR fetch  │ (BACKEND_URL)
     │                   v
     └── JSON API & Uploads (NEXT_PUBLIC_BACKEND_URL) ──> Go API (backend/, :8080)
                                                             ├── Clerk JWKS verifier
                                                             ├── PostgreSQL: Supabase / local Postgres (DATABASE_URL)
                                                             └── Media:  backend/data/uploads (or Supabase Storage)
                                                                         (served at /media/*)
```

## 2. First-Time Setup

```bash
# 1. Create frontend/.env.local from frontend/.env.example and run bun install
make setup

# 2. Create backend/.env from backend/.env.example (auto-sourced by make dev / make api)
cp backend/.env.example backend/.env
```

Edit `frontend/.env.local` with your Clerk keys (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`) and `backend/.env` with `CLERK_JWKS_URL` (and optionally `CLERK_ISSUER`).

## 3. Makefile Workflows

| Command | What It Does |
| --- | --- |
| `make help` | Print all available targets and descriptions. |
| `make setup` | Copy `frontend/.env.example` → `frontend/.env.local` (if missing) and install `frontend/node_modules`. |
| `make dev` *(aliases: `make up`, `make run`)* | Build & start Go API (`:8080`), wait for `/healthz`, then launch Next.js dev (`:3000`). Stops both cleanly on `Ctrl+C`. |
| `make backend` | Build and run only the Go API (`:8080`), auto-sourcing `backend/.env` if present. |
| `make frontend` | Run only the Next.js dev server (`:3000`). |
| `make test` | Run `go test ./...` and `bun test`. |
| `make lint` | Run `go vet ./...` and `bun run lint`. |
| `make build` | Build `backend/bin/server` and run `bun run build`. |
| `make verify` | Run `make test`, `make lint`, and `make build` in sequence. |
| `make clean-data` | Delete `backend/data` (local uploads directory). |
| `make clean` | Delete build artifacts (`backend/bin`, `frontend/.next`). |

Start the full stack in one terminal:

```bash
make dev
```

You should see:
- `Go API ready at http://localhost:8080`
- `Starting Next.js frontend at http://localhost:3000 ...`

## 4. Configuration, Observability & Response Contract

- **Config (`viper` + `backend/etc/conf.yaml`)**: Defaults live in [`backend/etc/conf.yaml`](../backend/etc/conf.yaml) using `${VAR}` and `${VAR:-default}` placeholders resolved from process environment variables and `backend/.env` (`godotenv`). Set `CONFIG_PATH` to override the YAML directory (containers use `/app/etc`).
- **Response Envelope (`snake_case`)**: All JSON API responses use `{ "trace_id", "timestamp", "message", "data" }` and echo `X-Trace-Id` in response headers. Both [`frontend/src/lib/api.ts`](../frontend/src/lib/api.ts) and [`catalog/scripts/push-bundle.ts`](../catalog/scripts/push-bundle.ts) unwrap `data` automatically and surface `trace_id` on errors.
- **Local-First Tracing & Audit Logs**: `otelhttp` generates real W3C `trace_id`/`span_id` values locally even with `OTEL_ENABLED=false`. Audit logs (`event: "http.audit"`) are emitted as single-line JSON to `stdout`:
  - `LOG_LEVEL=info` (default): redacts sensitive headers and JSON token/secret fields.
  - `LOG_LEVEL=debug`: logs bounded JSON request/response bodies unredacted for local debugging (binary/multipart payloads are still omitted).

## 5. End-to-End Smoke Test Checklist

### Public API Checks (`curl`)

```bash
# 1. Liveness & internal readiness probes
curl -fsS http://localhost:8080/healthz
# Expect: {"trace_id":"...","timestamp":"...","message":"success","data":{"status":"ok"}}

curl -fsS http://localhost:8080/readyz
# Expect: {"trace_id":"...","timestamp":"...","message":"success","data":{"status":"ready"}}

# 2. Public catalog (seeded starter Theme Worlds, Fonts, Sticker Packs)
curl -fsS http://localhost:8080/api/v1/catalog
# Expect: JSON envelope with data.themes (6 starter themes), data.fonts, and data.stickerPacks

# 3. Protected endpoint rejects unauthenticated calls
curl -i -X POST http://localhost:8080/api/v1/postcards \
  -H "Content-Type: application/json" \
  -d '{"mode":"personal","content":{"title":"Test","message":"Hello"}}'
# Expect: HTTP 401 Unauthorized with X-Trace-Id header and error envelope
```

### Browser Check

- [ ] Sign in via `http://localhost:3000/sign-in`.
- [ ] Open `/create`, pick a seeded Theme World, upload a photo, place stickers on both front and back faces, and publish.
- [ ] Open `/dashboard` and confirm the new postcard appears with share and manage links.
- [ ] Open `/p/<slug>` (even in an incognito window): unseal the envelope, flip the postcard, verify front/back stickers and theme audio, and submit an RSVP.
- [ ] Open `/manage/<slug>` while signed in as the creator (or via the legacy `?token=<hostToken>` link) and confirm the RSVP appears.
- [ ] *(Admin user)* Open `/admin` and verify you can manage Fonts, Sticker Packs, and Theme Worlds (see [Admin Backoffice Guide](./admin-guide.md)).

## 6. Troubleshooting

All local development and production troubleshooting guides have been consolidated in the [Infrastructure Troubleshooting & Migration Runbook](./troubleshooting.md#45-local-development-troubleshooting).
