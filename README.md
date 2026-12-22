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
     │         └──> frontend/ (Next.js 15 App Router, Bun, Clerk, motion/react)
     │                   │
     │        SSR fetch  │ (BACKEND_URL)
     │                   v
     └── JSON API & Media Uploads ──> backend/ (Go 1.26, net/http, Clerk JWKS, sanitizer)
                                           ├── Database: Supabase PostgreSQL (auto-migrated, RLS-locked, seeded catalog)
                                           └── Media: Supabase Storage (prod)
                                                      or ./data/uploads (dev)
```

### Repository Layout

```text
.
├── .github/    # CI verification (ci.yml) and GHCR + Tailscale VPS deploy (deploy.yml)
├── Makefile    # Unified local dev, test, lint, build, verify, and clean workflows
├── backend/        # Go 1.26 HTTP API + multi-stage distroless Dockerfile
├── deploy/     # Shared Caddy edge proxy (infra/) and hardened prod Compose stack
├── docs/       # Setup, local development, admin operations, testing, and production guides
├── openspec/   # Authoritative capability specs and change history
└── frontend/        # Next.js 15 App Router frontend + multi-stage Bun distroless Dockerfile
```

## Quickstart (Local Development)

Requires **Go 1.26+**, **Bun 1.3+**, and a free **Clerk** development instance (see [Setup & Configuration](docs/setup.md)).

```bash
# 1. Create env files and install frontend dependencies
make setup
cp backend/.env.example backend/.env

# 2. Start local Postgres (`supabase start`), then add DATABASE_URL & Clerk keys to backend/.env and frontend/.env.local

# 3. Launch both Go API (:8080) and Next.js frontend (:3000)
make dev
```

Run `make help` to see all available commands (`make dev`, `make backend`, `make frontend`, `make test`, `make lint`, `make build`, `make verify`, `make clean-data`).

## Documentation

| Guide | What It Covers |
| --- | --- |
| [Setup & Configuration](docs/setup.md) | Prerequisites (Go, Bun), Clerk auth & `admin` role claim setup, Supabase Storage setup, and full `backend/` + `frontend/` env tables |
| [Local Development](docs/development.md) | `Makefile` workflows, local request flow, and end-to-end smoke tests |
| [Admin Backoffice Guide](docs/admin-guide.md) | Granting `admin` access, managing Fonts, Sticker Packs, and Theme Worlds in `/admin`, upload constraints, and `/api/v1/admin/*` reference |
| [Testing & Verification](docs/testing.md) | `make test` / `make lint` / `make build` / `make verify`, package coverage, and manual RBAC & upload security checklists |
| [Security Hardening](docs/security-hardening.md) | Security architecture, upload sanitization invariants, RBAC boundaries, and hardening checklist |
| [Production Deployment](docs/production.md) | Multi-app Lighthouse VPS architecture, DuckDNS + Caddy auto-HTTPS, Tailscale SSH, GitHub Actions CI/CD, and Day-2 operations |
| [Troubleshooting & Migrations](docs/troubleshooting.md) | Caddy/network/Tailscale diagnostics, Clerk Production proxy & Google OAuth fixes, local dev troubleshooting, and DuckDNS → Custom Domain / VPS / `k3s` migration guides |
