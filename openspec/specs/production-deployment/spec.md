# production-deployment Specification

## Purpose

Defines production container builds, fail-fast configuration validation, same-origin frontend routing, hardened single-VPS reverse-proxy topology, and automated CI/CD image delivery for `service-postcard`.

## Requirements

### Requirement: Production Fail-Fast Configuration Validation
When `APP_ENV=production` is set on the backend API server, startup SHALL validate that required production security and persistence settings are configured and SHALL exit with a non-zero status and clear error log if any required setting is missing or unsafe.

#### Scenario: Production boot fails when Supabase Storage is unconfigured
- **WHEN** the API server starts with `APP_ENV=production` and either `SUPABASE_URL` or `SUPABASE_SECRET_KEY` is empty
- **THEN** the server logs a configuration error and exits non-zero instead of falling back to local disk storage

#### Scenario: Production boot fails when Clerk JWT verification is unconfigured
- **WHEN** the API server starts with `APP_ENV=production` and either `CLERK_JWKS_URL` or `CLERK_ISSUER` is empty
- **THEN** the server logs a configuration error and exits non-zero

#### Scenario: Production boot fails when CORS allows wildcard or defaults only to localhost
- **WHEN** the API server starts with `APP_ENV=production` and `CORS_ALLOWED_ORIGINS` is empty, contains `*`, or only contains `localhost` / `127.0.0.1`
- **THEN** the server logs a configuration error and exits non-zero

#### Scenario: Development mode preserves local fallbacks
- **WHEN** the API server starts without `APP_ENV=production` (e.g. unset or `development`)
- **THEN** local disk media fallback, localhost CORS defaults, and optional Clerk JWKS warnings continue to behave as in local development

### Requirement: Distroless Backend Healthcheck Probe
The backend API binary SHALL support a `-healthcheck` CLI flag that probes the local `/healthz` endpoint over HTTP and exits `0` on `200 OK` or non-zero on failure, allowing container healthchecks without requiring a shell or `curl` inside the runtime image.

#### Scenario: Healthcheck succeeds against a healthy server
- **WHEN** the backend binary is invoked with `-healthcheck` while the server is listening on `PORT` and returning `200 OK` on `GET /healthz`
- **THEN** the probe exits with status `0` within a bounded timeout

#### Scenario: Healthcheck fails when server is unreachable or unhealthy
- **WHEN** the backend binary is invoked with `-healthcheck` while the server is not listening or returns a non-200 status
- **THEN** the probe exits with a non-zero status

### Requirement: Hostname-Agnostic Same-Origin Frontend API Routing
The frontend API client SHALL support a same-origin mode (`NEXT_PUBLIC_BACKEND_URL=same-origin`) in which browser requests resolve to relative `/api/v1/...` paths on the current origin while server-side rendering (SSR) requests continue to resolve against `BACKEND_URL`.

#### Scenario: Browser uses relative API paths in same-origin mode
- **WHEN** `NEXT_PUBLIC_BACKEND_URL` is set to `same-origin` and the API client runs in a browser context
- **THEN** `getApiBaseUrl()` returns `""` so requests target `/api/v1/...` on the current HTTPS origin

#### Scenario: SSR uses internal service URL in same-origin mode
- **WHEN** `NEXT_PUBLIC_BACKEND_URL` is set to `same-origin` and `BACKEND_URL` is set to `http://backend:8080` in a server rendering context
- **THEN** `getApiBaseUrl()` returns `http://backend:8080` so SSR communicates directly with the backend over the private network

#### Scenario: Explicit external API URL remains supported
- **WHEN** `NEXT_PUBLIC_BACKEND_URL` is set to an explicit URL such as `https://api.example.com`
- **THEN** `getApiBaseUrl()` returns `https://api.example.com` with any trailing slashes stripped

### Requirement: Multi-Stage Minimal Non-Root Container Images
Both `backend/` and `frontend/` SHALL build via multi-stage Dockerfiles that exclude development artifacts, run as non-root users, and minimize final runtime image size for resource-constrained hosts and Kubernetes clusters.

#### Scenario: Backend container builds as a static distroless image
- **WHEN** `backend/Dockerfile` is built
- **THEN** it compiles a static `CGO_ENABLED=0` Go binary in the builder stage and copies only the binary into a non-root distroless runtime image without a shell or local dev data

#### Scenario: Frontend container builds using Next.js standalone output on Bun
- **WHEN** `frontend/Dockerfile` is built
- **THEN** it compiles Next.js with `output: "standalone"` using Bun and copies only the standalone server trace and static assets into a minimal non-root distroless Bun runtime image

### Requirement: Hardened Multi-App Single-VPS Reverse-Proxy Topology
The deployment configuration SHALL expose only ports `80` and `443` through a shared reverse-proxy container (`edge` network) that terminates automatic TLS and routes by `Host` header and path, while keeping `web` and `api` unreachable directly from the public internet.

#### Scenario: Single-origin routing isolates backend and frontend ports
- **WHEN** the production Compose stack runs alongside the shared edge proxy
- **THEN** `api:8080` and `web:3000` publish no host ports, external requests to `/api/*` and `/healthz` route to `api:8080`, all other paths route to `web:3000`, and both containers run with dropped capabilities, `no-new-privileges`, read-only root filesystems, and explicit memory limits

#### Scenario: Multiple applications share one VPS IP via subdomains
- **WHEN** additional applications join the shared `edge` Docker network with their own `Host` blocks (such as `<app>.<name>.duckdns.org`)
- **THEN** the edge proxy terminates separate TLS certificates per hostname and routes traffic to each application independently

### Requirement: Automated CI Verification and Off-VPS Image Delivery
GitHub Actions workflows SHALL verify backend and frontend code on pull requests and pushes, build and publish container images to GHCR off-VPS, and deploy updates to the VPS over Tailscale without opening public SSH port 22.

#### Scenario: Pull request CI validates backend and frontend
- **WHEN** a pull request targets `main`
- **THEN** CI runs Go tests against a PostgreSQL service container, `go vet`, `bun test`, and `bun run lint`

#### Scenario: Main branch deploy builds off-VPS and smoke-checks live endpoints
- **WHEN** changes are pushed to `main` (or deployment is triggered manually)
- **THEN** GitHub Actions builds and pushes SHA-tagged and `latest` images for `api` and `web` to GHCR, pulls and restarts containers on the VPS over Tailscale, and verifies `GET /healthz` and `GET /api/v1/catalog` return `200 OK`
