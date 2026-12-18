# service-postcard

A configurable digital postcard and invitation platform combining tactile stationery reveals (envelope unsealing, wax seal break, 3D card flip, ambient effects, and theme audio) with both-sides free-placement stickers, dual-mode (`personal` 1-to-1 and `group` 1-to-many) RSVPs, Clerk-backed RBAC, and an admin backoffice for managing Fonts, Sticker Packs, and Theme Worlds without redeploys.

## Personas & Access Model

| Persona | Auth Required | Capabilities |
| --- | --- | --- |
| **Attender** | None (public) | Open `/p/[slug]`, unseal & flip postcards, listen to theme audio, submit RSVPs |
| **Partyholder** | Clerk sign-in | Design & publish postcards at `/create`, manage own invitations at `/dashboard` and `/manage/[slug]` |
| **Admin** | Clerk sign-in (`role: admin`) | Full access to `/admin` backoffice (Fonts, Sticker Packs, Theme Worlds, asset uploads) plus all postcards |

*(Legacy `/manage/[slug]?token=<hostToken>` links continue to work alongside Clerk session ownership.)*

## Architecture Overview

```text
  Browser
     │
     ├── Pages (/, /create, /dashboard, /admin, /p/[slug], /manage/[slug])
     │         └──> web/ (Next.js 15 App Router, Bun, Clerk, motion/react)
     │                   │
     │        SSR fetch  │ (API_BASE_URL)
     │                   v
     └── JSON API & Media Uploads ──> api/ (Go 1.26, net/http, Clerk JWKS, sanitizer)
                                           ├── Database: Supabase PostgreSQL (auto-migrated, RLS-locked, seeded catalog)
                                           └── Media: Supabase Storage (prod)
                                                      or ./data/uploads (dev)
```

### Repository Layout

```text
.
├── Makefile    # Unified local dev, test, lint, build, verify, and clean workflows
├── api/        # Go 1.26 HTTP API (router.go, Clerk JWKS auth, PostgreSQL store, media sanitizer)
├── web/        # Next.js 15 App Router frontend (Bun 1.3+, Tailwind CSS 4, Clerk, motion/react)
├── docs/       # Setup, local development, admin operations, testing, and production guides
└── openspec/   # Authoritative capability specs and change history
```

## Quickstart (Local Development)

Requires **Go 1.26+**, **Bun 1.3+**, and a free **Clerk** development instance (see [Setup & Configuration](docs/setup.md)).

```bash
# 1. Create env files and install frontend dependencies
make setup
cp api/.env.example api/.env

# 2. Add your Clerk keys to web/.env.local and CLERK_JWKS_URL to api/.env

# 3. Launch both Go API (:8080) and Next.js frontend (:3000)
make dev
```

Run `make help` to see all available commands (`make dev`, `make api`, `make web`, `make test`, `make lint`, `make build`, `make verify`, `make clean-data`).

## Documentation

| Guide | What It Covers |
| --- | --- |
| [Setup & Configuration](docs/setup.md) | Prerequisites (Go, Bun), Clerk auth & `admin` role claim setup, Supabase Storage setup, and full `api/` + `web/` env tables |
| [Local Development](docs/development.md) | `Makefile` workflows, local request flow, smoke tests, and troubleshooting |
| [Admin Backoffice Guide](docs/admin-guide.md) | Granting `admin` access, managing Fonts, Sticker Packs, and Theme Worlds in `/admin`, upload constraints, and `/api/v1/admin/*` reference |
| [Testing & Verification](docs/testing.md) | `make test` / `make lint` / `make build` / `make verify`, package coverage, and manual RBAC & upload security checklists |
| [Production Deployment](docs/production.md) | Production topology, build artifacts, Vercel + Go host deploy, Supabase Postgres & Storage setup, and pre-launch checklist |
