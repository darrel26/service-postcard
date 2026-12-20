## Context

See `proposal.md` for motivation. Key environment constraints shaping this design:
- **Target VPS**: Tencent Cloud Lighthouse, Jakarta region (outside Mainland China — no ICP filing, direct HTTPS to Supabase/Clerk), Debian 13.2 64-bit, **2 vCPU / 2 GB RAM / 40 GB SSD**, public IPv4, no purchased custom domain yet.
- **Multi-app & future K8s goal**: The VPS will host multiple applications and will eventually migrate to `k3s` once the user's Kubernetes experiments (`go-service-k8s`) mature. Container images, healthchecks, and app configuration must be 100% Kubernetes-ready so migration only swaps the orchestration layer.
- **Externalized state**: PostgreSQL and media object storage already live in Supabase; auth lives in Clerk. The VPS runs only stateless compute + edge TLS proxy.

## Goals / Non-Goals

**Goals:**
- Keep total runtime memory for `edge + service-postcard` under ~350 MB RAM (~17% of the 2 GB VPS), leaving >1.3 GB free for future apps.
- Never run `next build` or `go build` on the 2 GB VPS (all builds run in GitHub Actions and publish to GHCR).
- Provide real HTTPS via DuckDNS (`<app>.<name>.duckdns.org`) so browser secure-context APIs (`navigator.clipboard.writeText` in `DashboardClient` and `PostcardStudio`) and Clerk sessions work securely.
- Enforce defense-in-depth: public firewall allows only `80/443`, SSH is Tailscale-only (port 22 closed), app containers have zero published host ports and run as non-root distroless images.
- Keep the shared edge proxy pattern structurally equivalent to Kubernetes `Ingress` so migrating to `k3s` later is a clean 1-to-1 swap.

**Non-Goals:**
- Installing or configuring `k3s` or Kubernetes manifests on the VPS in this change (deferred until `go-service-k8s` is ready).
- Provisioning Terraform/IaC for Tencent Cloud or Supabase resources.
- Custom domain DNS setup for Clerk Production (`pk_live_`) — documented as a one-line hostname swap when a custom domain is acquired later.

## Decisions

### 1. Shared Caddy Reverse Proxy (`edge` network) as Docker-Compose Ingress
- **What Caddy does**: Caddy plays the **exact same role as a Kubernetes Ingress Controller + cert-manager** (e.g. Traefik in `k3s`). It listens on host `:80` and `:443`, terminates TLS with automatic Let's Encrypt HTTP-01 certificates per hostname, inspects the HTTP `Host` header + request path, sets `X-Forwarded-For` / `X-Forwarded-Proto`, and proxies traffic over the private `edge` Docker network to the matching app container.
- **Multi-app DNS with DuckDNS**: Register **one** personal DuckDNS domain `<your_name>.duckdns.org` pointing to the VPS IP. DuckDNS automatically resolves all sub-subdomains (`postcard.<your_name>.duckdns.org`, `app2.<your_name>.duckdns.org`) to that IP. Each app adds a small site block in `/opt/infra/Caddyfile` and attaches to the external `edge` network.
- **1-to-1 K8s mapping**:
  - `/opt/infra/Caddyfile` site block → K8s `Ingress` (`spec.rules[].host` + path rules)
  - External Docker network `edge` → K8s cluster Service network
  - `deploy/compose.prod.yaml` services → K8s `Deployment` + `Service`
- **Alternative considered**: Exposing `:3000` and `:8080` directly or using Tailscale Funnel. Rejected because bare ports lack TLS/single-origin, and Tailscale Funnel relays traffic outside Jakarta and only gives one `*.ts.net` hostname per node.

### 2. Multi-Stage Distroless Images & Bun Library Eligibility Analysis
- **Backend (`api/Dockerfile`)**:
  - Builder: `golang:1.26-alpine` compiling with `CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/server ./cmd/server`.
  - Runner: `gcr.io/distroless/static-debian13:nonroot` (~15–20 MB total). Includes CA certificates (for Clerk JWKS and Supabase HTTPS) and `tzdata`, no shell/apk, UID `65532`.
  - Healthcheck: Add a lightweight `-healthcheck` flag in `api/cmd/server/main.go` using Go stdlib `net/http` against `http://127.0.0.1:${PORT}/healthz` so Docker Compose healthchecks work inside distroless (and Kubernetes `httpGet` probes work directly via `GET /healthz`).
- **Frontend (`web/Dockerfile`) — Bun Runtime Eligibility Analysis**:
  - Builder: `oven/bun:1.3-alpine` (`bun install --frozen-lockfile` + `bun run build` with `output: "standalone"` in `web/next.config.ts`).
  - Runner: `oven/bun:1.3-distroless` (~80–110 MB total, no shell, non-root).
  - **Dependency audit (`web/package.json`)**:
    - `next` (`^15.3.3`): `output: "standalone"` emits a self-contained `server.js` runnable via `bun server.js`. Because `web/next.config.ts` sets `images: { unoptimized: true }`, native `sharp` is **not** required.
    - `@clerk/nextjs` (`^7.15.2`): Pure JS/TS using Web Crypto and standard `fetch`; no native C++/N-API `.node` bindings.
    - `motion` (`^12.12.0`), `lucide-react` (`^0.511.0`), `qrcode` (`^1.5.4`), `react`/`react-dom` (`^19.1.0`): All pure JS/TS with zero native addons.
  - **Repo-specific Dockerfile guards**: `web/` uses `bun.lock` (text lockfile, not `bun.lockb`) and currently has no `public/` directory — the Dockerfile must copy `bun.lock` and must not fail when `public/` is absent.
  - **Alternative / Fallback**: `gcr.io/distroless/nodejs22-debian12:nonroot` (~130–160 MB). If any subtle Next.js 15 + `@clerk/nextjs` middleware edge case appears under Bun's Node-compat layer during container smoke testing, switching the runner stage `FROM` line to `nodejs22-debian12:nonroot` is a 1-line drop-in change while keeping Bun for Stage 1–2 builds.

### 3. Hostname-Agnostic Same-Origin API Mode (`web/src/lib/api.ts`)
- Add support for `NEXT_PUBLIC_API_BASE_URL=same-origin` in `getApiBaseUrl()`:
  - In the browser (`typeof window !== "undefined"`), returns `""` so client fetches hit `/api/v1/...` on the current origin (routed by Caddy/Ingress to `api:8080`).
  - On the server (`typeof window === "undefined"`), uses `process.env.API_BASE_URL` (e.g. `http://api:8080` over the private Docker/K8s network).
- **Benefit**: Changing from DuckDNS to a custom domain or moving to `k3s` requires **zero frontend image rebuilds**.

### 4. Production Fail-Fast Validation (`api/cmd/server/main.go`)
- Introduce an explicit `validateProductionConfig(...)` helper invoked when `strings.EqualFold(os.Getenv("APP_ENV"), "production")`:
  - Requires non-empty `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (blocks silent fallback to ephemeral local disk).
  - Requires non-empty `CLERK_JWKS_URL` and `CLERK_ISSUER`.
  - Requires explicit `CORS_ALLOWED_ORIGINS` with no `*` and no localhost-only fallback.
- Dev mode (`APP_ENV` unset or `development`) remains 100% backward-compatible with `make dev`.

### 5. Off-VPS CI/CD via GitHub Actions + GHCR + Tailscale
- **`.github/workflows/ci.yml`**: Runs on PRs and pushes to `main` — Go tests (against a `postgres:16-alpine` service container via `TEST_DATABASE_URL`), `go vet`, `bun test`, `bun run lint`.
- **`.github/workflows/deploy.yml`**: Runs on push to `main` (and `workflow_dispatch`):
  1. Builds `api` and `web` Docker images with Buildx + GitHub Actions layer cache (`type=gha`) and pushes to `ghcr.io/<owner>/service-postcard-{api,web}:<sha>` and `:latest`.
  2. Connects to the VPS tailnet using `tailscale/github-action` (OAuth client), SSHes over the Tailscale IP (keeping public port 22 closed on Tencent Lighthouse Firewall), syncs `deploy/compose.prod.yaml`, runs `docker compose pull && docker compose up -d --remove-orphans`, prunes dangling images (`docker image prune -f`) to protect the 40 GB disk, and runs a smoke test against `/healthz` and `/api/v1/catalog`.

## Risks / Trade-offs

- **[Risk] Subtle `@clerk/nextjs` middleware/SSR edge case on `oven/bun:1.3-distroless`** → Mitigation: Run a mandatory container smoke test (SSR + `/create` Clerk redirect + `/p/<slug>` + `/api/v1/catalog`) during implementation before shipping; keep 1-line fallback to `gcr.io/distroless/nodejs22-debian12:nonroot` documented in `web/Dockerfile`.
- **[Risk] Clerk Production (`pk_live_`) requires a custom domain** → Mitigation: Run Clerk Development keys (`pk_test_`) on DuckDNS initially; because the `web` image uses `same-origin` API routing, switching to a custom domain + Clerk Production later only requires updating Clerk secrets and Caddyfile.
- **[Risk] Memory spikes on 2 GB VPS during SSR or concurrent image uploads** → Mitigation: Configure a 2 GB swapfile on the 40 GB SSD during VPS bootstrap, enforce `mem_limit` caps in `compose.prod.yaml` (`api: 256m`, `web: 512m`, `caddy: 128m`), and keep all builds off-VPS in GitHub Actions.
- **[Risk] `X-Forwarded-For` spoofing or shared rate-limit buckets behind Caddy** → Mitigation: Set `TRUSTED_PROXIES` in `.env.prod` to the Docker bridge subnet (e.g. `172.16.0.0/12`) so `api` trusts `X-Forwarded-For` strictly from Caddy.
- **[Risk] 40 GB disk filling up with old GHCR image layers** → Mitigation: Run `docker image prune -f` after every successful deploy in `deploy.yml` and configure JSON log rotation (`max-size: 10m`, `max-file: 3`) in Compose.

## Migration Plan

1. **One-time VPS Bootstrap (Debian 13.2 Lighthouse)**:
   - Configure 2 GB swapfile, install Docker Engine + Compose plugin, install Tailscale, lock Tencent Lighthouse Firewall to `80/tcp` and `443/tcp` only (SSH over Tailscale).
   - Register `<your_name>.duckdns.org` → VPS IP.
   - Initialize `/opt/infra/` (`docker network create edge`, copy `deploy/infra/compose.yaml` + `Caddyfile`, `docker compose up -d`).
   - Create `/opt/service-postcard/.env.prod` (`chmod 600`) with Supabase, Clerk, and GHCR pull credentials.
2. **Deploy**: Push to `main` (or run `workflow_dispatch`) → GitHub Actions builds/pushes GHCR images → deploys over Tailscale → smoke-checks live HTTPS endpoints.
3. **Rollback**: Pin `IMAGE_TAG=<previous-git-sha>` in `/opt/service-postcard/.env.prod` and run `docker compose pull && docker compose up -d`.
4. **Future `k3s` Migration**: Reuse the exact same `ghcr.io/<owner>/service-postcard-{api,web}` images, env vars, and DuckDNS/custom domain; replace `/opt/infra` + `compose.prod.yaml` with `k3s` Traefik `Ingress`, `Service`, and `Deployment` manifests.
