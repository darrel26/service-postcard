## 1. Backend Production Hardening (`api/`)

- [x] 1.1 Add `APP_ENV=production` fail-fast validation (`validateProductionConfig`) in `api/cmd/server/main.go` requiring `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CLERK_JWKS_URL`, `CLERK_ISSUER`, and explicit non-wildcard, non-localhost-only `CORS_ALLOWED_ORIGINS`
- [x] 1.2 Add a `-healthcheck` CLI flag in `api/cmd/server/main.go` that performs a bounded-timeout HTTP GET against `http://127.0.0.1:${PORT}/healthz` and exits `0` on `200 OK` or non-zero on error
- [x] 1.3 Add unit tests in `api/cmd/server/main_test.go` covering `validateProductionConfig` (production failures, production valid config, development fallback behavior) and `-healthcheck` probe behavior
- [x] 1.4 Update `api/.env.example` with `APP_ENV` documentation

## 2. Frontend Production Hardening (`web/`)

- [x] 2.1 Enable `output: "standalone"` in `web/next.config.ts`
- [x] 2.2 Update `getApiBaseUrl()` in `web/src/lib/api.ts` to support `NEXT_PUBLIC_API_BASE_URL=same-origin` (returning `""` in browser contexts while keeping `API_BASE_URL` for SSR) and preserve explicit URL behavior
- [x] 2.3 Add unit tests in `web/src/lib/api.test.ts` verifying `getApiBaseUrl()` across browser and SSR contexts for `same-origin`, explicit URLs, and default localhost fallback

## 3. Multi-Stage Distroless Container Packaging

- [x] 3.1 Create `api/.dockerignore` (excluding `bin/`, `data/`, `.env*`, `*_test.go`) and multi-stage `api/Dockerfile` (`golang:1.26-alpine` → `gcr.io/distroless/static-debian13:nonroot`, `CGO_ENABLED=0`, `-trimpath -ldflags="-s -w"`, `HEALTHCHECK` via `-healthcheck`)
- [x] 3.2 Create `web/.dockerignore` (excluding `node_modules/`, `.next/`, `.env*`, `*.test.*`) and multi-stage `web/Dockerfile` (`oven/bun:1.3-alpine` deps + builder → `oven/bun:1.3-distroless` runner with Next.js standalone output, `bun.lock` support, no hard dependency on `public/`, build args for `NEXT_PUBLIC_*`, and documented 1-line `nodejs22-debian12:nonroot` fallback)

## 4. Multi-App VPS Deployment Stack (`deploy/`)

- [x] 4.1 Create `deploy/infra/compose.yaml` and `deploy/infra/Caddyfile.example` for the shared Caddy edge proxy on external Docker network `edge` (ports `80`/`443`, automatic Let's Encrypt TLS for `<app>.<name>.duckdns.org`, routing `/api/*` and `/healthz` to `postcard-api:8080` and `/*` to `postcard-web:3000`, with log rotation and memory limit)
- [x] 4.2 Create `deploy/compose.prod.yaml` and `deploy/.env.prod.example` for `service-postcard` (`api` + `web` pulling GHCR images, zero published host ports, private internal network + external `edge` network, `read_only`, `cap_drop: [ALL]`, `no-new-privileges`, `tmpfs: /tmp`, `mem_limit`, healthchecks, and JSON log rotation)

## 5. GitHub Actions CI/CD (`.github/workflows/`)

- [x] 5.1 Create `.github/workflows/ci.yml` running `go test ./...` (with a `postgres:16-alpine` service container and `TEST_DATABASE_URL`), `go vet ./...`, `bun test`, and `bun run lint` on PRs and pushes to `main`
- [x] 5.2 Create `.github/workflows/deploy.yml` building and pushing multi-stage `api` and `web` images to GHCR (`<sha>` and `latest` tags with GHA Buildx cache) and deploying to the VPS over Tailscale (`tailscale/github-action`) with `docker compose pull && up -d`, `docker image prune -f`, and live `/healthz` + `/api/v1/catalog` smoke checks

## 6. Documentation & Verification

- [x] 6.1 Update `docs/production.md` with the Debian 13.2 Tencent Lighthouse VPS runbook (2 GB swapfile, Docker Engine, Tailscale SSH + closing port 22 on Tencent Firewall, DuckDNS `<app>.<name>.duckdns.org` multi-app setup, `/opt/infra` + `/opt/service-postcard`, GitHub Actions secrets, rollback, and future `k3s` migration notes)
- [x] 6.2 Run `make verify` and local Docker image builds (`docker build` for `api/` and `web/`, verifying image sizes and container smoke tests including Clerk middleware + SSR on `oven/bun:1.3-distroless`)
