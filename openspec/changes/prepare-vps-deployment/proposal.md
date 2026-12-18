## Why

`service-postcard` currently runs only via local development scripts (`Makefile`) and lacks container packaging, production startup guards, reverse-proxy manifests, and automated CI/CD. Deploying both the Next.js frontend (`web/`) and Go API (`api/`) onto a 2 vCPU / 2 GB RAM Tencent Cloud Lighthouse VPS (Jakarta, Debian 13.2) alongside future applications requires minimal multi-stage containers, zero on-VPS builds, automatic HTTPS via DuckDNS, strict container/network hardening, and Kubernetes-ready artifacts so the VPS can migrate cleanly to `k3s` later without re-engineering the app or image pipeline.

## What Changes

- **Backend production readiness (`api/`)**:
  - Add fail-fast `APP_ENV=production` startup validation in `api/cmd/server/main.go` requiring Supabase Storage credentials (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`), Clerk JWT verification (`CLERK_JWKS_URL`, `CLERK_ISSUER`), and explicit non-localhost `CORS_ALLOWED_ORIGINS` (preventing silent fallback to ephemeral local disk or unauthenticated/broken prod boots).
  - Add a `-healthcheck` CLI flag in `api/cmd/server/main.go` that performs an internal HTTP check against `GET /healthz`, enabling Docker `HEALTHCHECK` inside a shell-less distroless container.
- **Frontend production readiness (`web/`)**:
  - Enable `output: "standalone"` in `web/next.config.ts` to produce a minimal traced production server bundle.
  - Support same-origin relative browser API calls (`NEXT_PUBLIC_API_BASE_URL=same-origin`) in `web/src/lib/api.ts` so the built container image is hostname-agnostic and works unchanged behind Caddy (DuckDNS or custom domain) and future Kubernetes Ingress while SSR continues calling `API_BASE_URL` over the private network.
- **Multi-stage distroless container packaging**:
  - Add `api/Dockerfile` and `api/.dockerignore` (multi-stage `golang:1.26-alpine` → `gcr.io/distroless/static-debian13:nonroot`, ~15–20 MB).
  - Add `web/Dockerfile` and `web/.dockerignore` (multi-stage `oven/bun:1.3-alpine` → `oven/bun:1.3-distroless`, ~80–110 MB) with verified compatibility for all current frontend dependencies.
- **Multi-app VPS deployment stack (`deploy/`)**:
  - Add shared edge reverse proxy configuration (`deploy/infra/compose.yaml`, `deploy/infra/Caddyfile.example`) acting as an Ingress-equivalent layer on a shared `edge` Docker network with automatic Let's Encrypt TLS for `<app>.<name>.duckdns.org` subdomains.
  - Add hardened application stack (`deploy/compose.prod.yaml`, `deploy/.env.prod.example`) with `read_only`, `cap_drop: [ALL]`, `no-new-privileges`, memory limits, non-exposed app ports, and private internal networking.
- **Automated CI/CD (`.github/workflows/`)**:
  - Add `ci.yml` to run Go tests (against a Postgres service container), `go vet`, `bun test`, and `bun run lint` on pull requests and `main` pushes.
  - Add `deploy.yml` to build and push versioned images to GHCR (`ghcr.io`), deploy to the Lighthouse VPS over Tailscale (keeping public port 22 closed), and verify `/healthz` and `/api/v1/catalog`.
- **Operations documentation (`docs/production.md`)**:
  - Document the Debian 13.2 Lighthouse VPS bootstrap (2 GB swap, Docker, Tailscale SSH, Tencent Firewall rules, DuckDNS setup, multi-app `/opt/infra` pattern, and future `k3s` migration path).

## Capabilities

### New Capabilities
- `production-deployment`: Containerized FE/BE production builds, fail-fast production configuration and distroless healthchecks, hostname-agnostic same-origin API routing, hardened multi-app reverse-proxy deployment on a single VPS, and GitHub Actions CI/CD delivery to GHCR.

### Modified Capabilities
<!-- No existing domain capability requirements are changing. -->

## Impact

- **Code**: `api/cmd/server/main.go`, `web/next.config.ts`, `web/src/lib/api.ts`, and unit tests for API base URL resolution and production config validation.
- **Container & Infra files**: `api/Dockerfile`, `api/.dockerignore`, `web/Dockerfile`, `web/.dockerignore`, `deploy/infra/compose.yaml`, `deploy/infra/Caddyfile.example`, `deploy/compose.prod.yaml`, `deploy/.env.prod.example`.
- **CI/CD**: `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`.
- **Docs**: `docs/production.md`.
- **External services / secrets required for deployment**: GitHub Container Registry (GHCR), Tailscale OAuth client / auth key for CI deploy, DuckDNS domain, Clerk keys, and Supabase PostgreSQL + Storage credentials.
