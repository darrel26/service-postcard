# Production Deployment Guide

Deploy `service-postcard` (`web/` + `api/`) onto a **single multi-app VPS** (Tencent Cloud Lighthouse, Debian 13.2, 2 vCPU / 2 GB RAM / 40 GB SSD) using **Docker Compose + shared Caddy Ingress + DuckDNS + Tailscale + GitHub Actions (GHCR)**. All container images and routing patterns are **Kubernetes (`k3s`)-ready** for a clean future migration.

Complete the Clerk and Supabase prerequisites in [Setup & Configuration](./setup.md) first.

---

## 1. Architecture

```text
  postcard.<name>.duckdns.org ──┐
  app2.<name>.duckdns.org     ──┼──▶ VPS :80/:443 (Public TCP 22 closed — Tailscale SSH only)
                                │         │
                                │         ▼
                                │  /opt/infra (Shared Caddy, ~20 MB RAM, net: `edge`)
                                │    /api/*, /healthz ──▶ postcard-api:8080 (Go 1.26 distroless)
                                │    /*               ──▶ postcard-web:3000 (Next 15 + Bun distroless)
                                │                              │
                                │                    SSR (internal net: http://api:8080)
                                │                              ▼
                                │                  Supabase PostgreSQL (:6543) & Storage
```

- **Zero exposed app ports**: Only Caddy binds `:80`/`:443`; `api` and `web` stay on private Docker networks.
- **Same-origin FE + BE**: `web/` is built with `NEXT_PUBLIC_API_BASE_URL=same-origin` (browser calls `/api/v1/...`; SSR calls `http://api:8080`), eliminating CORS overhead. *(For full custom-domain migration steps including Clerk & OAuth cutover, see [Troubleshooting §5A](./troubleshooting.md#5a-duckdns--real-custom-domain-removing-__clerk-proxy).)*
- **Zero on-VPS builds**: GitHub Actions builds and pushes multi-stage distroless images (`~15–20 MB` API, `~80–110 MB` Web) to GHCR.

---

## 2. External Setup (One-Time)

### A. DuckDNS
1. Register **one** personal domain at [duckdns.org](https://www.duckdns.org) (e.g. `<your_name>.duckdns.org`) pointing to your VPS public IPv4.
2. **Do not register `postcard` separately** — DuckDNS automatically resolves all sub-subdomains (`*.<your_name>.duckdns.org`) to your IP. Verify with:
   ```bash
   dig +short postcard.<your_name>.duckdns.org
   ```

### B. Tailscale OAuth (for GitHub Actions Deploy)
1. In [Tailscale Admin → Access Controls](https://login.tailscale.com/admin/acls), define `tag:ci` and save:
   ```json
   "tagOwners": {
     "tag:ci": ["autogroup:admin"]
   }
   ```
2. Open [Settings → Trust credentials → OAuth](https://login.tailscale.com/admin/settings/oauth) → **Generate OAuth client**:
   - **Scope**: `Keys → Auth Keys: Write` (`auth_keys`)
   - **Tag**: `tag:ci`
   - Save **Client ID** (`TS_OAUTH_CLIENT_ID`) and **Client Secret** (`TS_OAUTH_SECRET`).

### C. Deploy SSH Keypair (Run on Local Machine)
```bash
ssh-keygen -t ed25519 -C "github-actions-deploy" -f ~/.ssh/lighthouse_deploy -N ""
```
- **Public key** (`~/.ssh/lighthouse_deploy.pub`) → goes on the **VPS** (`/home/deploy/.ssh/authorized_keys`).
- **Private key** (`~/.ssh/lighthouse_deploy`) → goes into **GitHub Secret** `VPS_SSH_KEY`.

---

## 3. One-Time VPS Bootstrap (Debian 13.2 Lighthouse)

Run as `root` (or with `sudo`) on the VPS:

### A. Verify 2 GB Swap
```bash
swapon --show
```
Tencent Lighthouse Debian 13 typically ships with an active `2G` `/swapfile`. If none exists, create one:
```bash
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

### B. Install Docker Engine & Compose Plugin
```bash
apt-get update && apt-get install -y ca-certificates curl gnupg
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/debian/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/debian $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  > /etc/apt/sources.list.d/docker.list
apt-get update && apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
```

### C. Create `deploy` User & Install Public SSH Key
```bash
useradd -m -s /bin/bash -G docker deploy
mkdir -p /opt/infra /opt/service-postcard /home/deploy/.ssh
echo 'PASTE_LIGHTHOUSE_DEPLOY_PUB_KEY_HERE' > /home/deploy/.ssh/authorized_keys
chmod 700 /home/deploy/.ssh && chmod 600 /home/deploy/.ssh/authorized_keys
chown -R deploy:deploy /opt/infra /opt/service-postcard /home/deploy/.ssh
```

### D. Install Tailscale & Close Public Port 22
```bash
curl -fsSL https://tailscale.com/install.sh | sh
tailscale up
tailscale ip -4   # Save this 100.x.y.z IP as VPS_TAILSCALE_HOST
```
> **Note:** Keep Tailscale's built-in SSH off (`tailscale set --ssh=false` if previously enabled) so standard `sshd` authenticates `VPS_SSH_KEY` against `/home/deploy/.ssh/authorized_keys` over the encrypted Tailscale tunnel. Also open **Tailscale Admin → Machines → your VPS → `...` → Disable key expiry** so the VPS doesn't drop off your tailnet after 180 days.

1. From your **local machine** (connected to Tailscale), verify login before touching the firewall:
   ```bash
   ssh -i ~/.ssh/lighthouse_deploy deploy@<VPS_TAILSCALE_HOST>
   ```
2. In **Tencent Cloud Lighthouse Console → Firewall**, keep **only** `TCP 80`, `TCP 443`, `UDP 443`, and **delete `TCP 22`**.

### E. Start Shared Caddy Edge Proxy (`/opt/infra`)
From your **local machine** (over Tailscale), the fastest and safest way to bootstrap `/opt/infra` on DuckDNS is the automated script [`deploy/infra/setup-clerk-proxy.sh`](../deploy/infra/setup-clerk-proxy.sh). It automatically binds Caddy to the VPS's primary non-Tailscale IPv4 (avoiding port `:443` conflicts with Tailscale Serve), configures `/__clerk*` on both the app subdomain and Clerk Primary domain when they differ, validates the `Caddyfile`, and smoke-checks JWKS:

```bash
scp -i ~/.ssh/lighthouse_deploy deploy/infra/setup-clerk-proxy.sh deploy@<VPS_TAILSCALE_HOST>:/tmp/setup-clerk-proxy.sh
ssh -i ~/.ssh/lighthouse_deploy deploy@<VPS_TAILSCALE_HOST> "bash /tmp/setup-clerk-proxy.sh && rm -f /tmp/setup-clerk-proxy.sh"
```

*(Manual alternative: copy `deploy/infra/compose.yaml`, `Caddyfile.example`, and `.env.example` into `/opt/infra`, bind ports to your non-Tailscale IPv4 if Tailscale Serve is enabled, set `chmod 600 /opt/infra/.env`, run `docker network create edge`, and `docker compose up -d`.)*

#### Clerk Production Proxy & OAuth Configuration (DuckDNS without CNAMEs)
DuckDNS does not support `CNAME` records or sub-subdomain `TXT` records, so Caddy proxies `/__clerk/*` to `https://frontend-api.clerk.dev` with Clerk's required headers (`Clerk-Proxy-Url`, `Clerk-Secret-Key`). Here `<clerk-primary-domain>` is the Primary domain configured in Clerk (typically your root `<your_name>.duckdns.org`, rather than `postcard.<your_name>.duckdns.org`). Once Caddy is running over HTTPS:
1. Verify the proxy endpoint responds before switching Clerk:
   ```bash
   curl -i https://<clerk-primary-domain>/__clerk/.well-known/jwks.json
   ```
2. In **Clerk Dashboard (Production) → Configure → Domains → Frontend API**, choose **Set proxy configuration** and enter:
   `https://<clerk-primary-domain>/__clerk`
3. In Infisical `prod`:
   - `/web`: set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (`pk_live_...`), `CLERK_SECRET_KEY` (`sk_live_...`), and `NEXT_PUBLIC_CLERK_PROXY_URL=https://<clerk-primary-domain>/__clerk`. *(Note: `NEXT_PUBLIC_*` values are baked at Docker build time — trigger `deploy.yml` after changing them.)*
   - `/api`: set `CLERK_JWKS_URL=https://<clerk-primary-domain>/__clerk/.well-known/jwks.json` and `CLERK_ISSUER=https://<clerk-primary-domain>/__clerk`.
4. **Google OAuth (Production):** Clerk Production requires your own Google OAuth Client ID & Secret (shared dev credentials are disabled). Configure a Web OAuth client in Google Cloud Console with Authorized redirect URI `https://<clerk-primary-domain>/__clerk/v1/oauth_callback` and enable **Use custom credentials** in Clerk → **SSO connections → Google**.

> **Troubleshooting:** Hit a `:443` bind conflict, `Error 400: Missing required parameter: client_id`, or unverified `_dmarc`/`clk*` DNS records? See the [Infrastructure Troubleshooting & Migration Runbook](./troubleshooting.md).

---

## 4. GitHub Actions CI/CD & Secrets (Infisical OIDC)

Workflows (triggered on **`master`**):
- [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) — Runs `go vet`, `go test -race` (with Postgres service), `bun test`, and `bun run build` on PRs and pushes to `master`. Cancels stale in-progress runs per ref.
- [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) — Triggered automatically only after **`CI` succeeds** on a push to `master` (or manually via `workflow_dispatch`). Builds & pushes `api` + `web` images in parallel to GHCR (`<sha>` and `latest`), fetches `/api` and `/web` secrets from **Infisical via GitHub OIDC** (no Infisical credentials stored in GitHub), connects via Tailscale, ensures the `edge` Docker network exists, syncs `compose.prod.yaml` + `.env.api` + `.env.web` (`chmod 600`), restarts containers, verifies `postcard-api` reaches Docker `healthy` status via the internal `/readyz` probe, prunes old images, and smoke-checks public `/healthz` + `/api/v1/catalog`.

### A. Infisical Setup (One-Time)
1. Create a project in [Infisical](https://app.infisical.com) with a **`prod`** environment and two folders:
   - **`/api`** — `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET`, `SUPABASE_PUBLIC_BASE_URL` *(optional)*, `CLERK_JWKS_URL`, `CLERK_ISSUER`, `CORS_ALLOWED_ORIGINS`, `CLERK_AUTHORIZED_PARTIES`, `TRUSTED_PROXIES` (`172.16.0.0/12`), `UPLOAD_RATE_LIMIT_PER_MIN` (`10`), `RSVP_RATE_LIMIT_PER_MIN` (`20`), plus optional observability vars (`LOG_LEVEL`, `OTEL_ENABLED`, `OTEL_LOG_ENABLED`, `OTEL_EXPORTER_OTLP_ENDPOINT`). All values are interpolated into `/app/etc/conf.yaml` via `${VAR}` / `${VAR:-default}` placeholders.
   - **`/web`** — `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PROXY_URL` *(when proxying Clerk via Caddy `/__clerk`)*, plus any future frontend secrets.
2. Under **Access Control → Machine Identities**, create an identity (e.g., `service-postcard-deploy`):
   - Add **OIDC Auth** with:
     - **OIDC Discovery URL / Issuer:** `https://token.actions.githubusercontent.com`
     - **Audiences:** `https://github.com/<your-github-owner>`
     - **Subject:** `repo:<owner>/<repo>:environment:production` *(for repos created after July 15, 2026, check immutable subject format via `gh api repos/<owner>/<repo>/actions/oidc/customization/sub`)*
   - Remove the default **Universal Auth** method so this identity can only authenticate via GitHub OIDC.
   - Add the identity to your Infisical project with read-only access to `prod`.
3. Copy the **Machine Identity ID** and **Project Slug** (both are public identifiers, not secrets).

### B. GitHub `production` Environment Variables & Secrets
Configure only CI/VPS plumbing in **Settings → Environments → `production`** — all application runtime secrets live in Infisical:

| Name | Secret / Var | Value |
| --- | --- | --- |
| `INFISICAL_IDENTITY_ID` | Var | Machine Identity ID from Infisical |
| `INFISICAL_PROJECT_SLUG` | Var | Project slug from Infisical |
| `INFISICAL_ENV_SLUG` *(optional)* | Var | Defaults to `prod` |
| `INFISICAL_DOMAIN` *(optional)* | Var | Defaults to `https://app.infisical.com` (set `https://eu.infisical.com` for EU Cloud or your self-hosted URL) |
| `TS_OAUTH_CLIENT_ID` | Secret | Tailscale OAuth client ID (`auth_keys: write`, `tag:ci`) |
| `TS_OAUTH_SECRET` | Secret | Tailscale OAuth client secret |
| `VPS_TAILSCALE_HOST` | Secret | VPS Tailscale IP (`100.x.y.z`) |
| `VPS_SSH_USER` | Secret | `deploy` |
| `VPS_SSH_KEY` | Secret | Contents of private key `~/.ssh/lighthouse_deploy` |
| `VPS_SSH_KNOWN_HOSTS` *(optional)* | Secret | Output of `ssh-keyscan <VPS_TAILSCALE_HOST>` |

> **Fail-fast guard:** `compose.prod.yaml` enforces `APP_ENV=production`. The Go API aborts startup if Supabase Storage, Clerk JWKS/Issuer, or a non-localhost `CORS_ALLOWED_ORIGINS` are missing.

**Triggering a deploy:** Push to `master` (auto-deploys after `CI` passes), or open **Actions → Build & Deploy to VPS → Run workflow**.

---

## 5. Day-2 Operations & Observability

- **Probes & Ordered Shutdown**:
  - `GET /healthz` is the **public liveness** probe (no DB I/O; proxied by Caddy).
  - `GET /readyz` is the **internal readiness** probe (verifies Postgres connectivity and non-draining state; used by Docker `HEALTHCHECK` via `/app/server -healthcheck` and verified by `deploy.yml`, never exposed through Caddy).
  - On `SIGTERM`, `grace` flips `/readyz` to `503`, drains in-flight HTTP requests, closes Postgres, and flushes OTel providers last.
- **Structured Audit Logs & Fluent Bit**:
  - `postcard-api` writes single-line JSON logs to `stdout` (`event: "http.audit"`, `trace_id`, `span_id`, `method`, `pattern`, `status`, `duration_ms`, `client_ip`, `user_id`, bounded `req_body`/`res_body`), ready for Docker `json-file` + Fluent Bit ingestion.
  - At `LOG_LEVEL=info` (production default), sensitive headers (`Authorization`, `Cookie`, `X-Host-Token`, `X-Api-Key`) and configured JSON fields (`hostToken`, `token`, `secret`, `password`, `apiKey`) are redacted to `"[REDACTED]"`. Binary/multipart uploads are always omitted.
- **OpenTelemetry (Local-First, OTLP-Ready)**:
  - W3C `trace_id`/`span_id` generation and `X-Trace-Id` response headers work out of the box with `OTEL_ENABLED=false` (zero network overhead).
  - To ship traces/logs to an OTLP collector later, set `OTEL_ENABLED=true` (and optionally `OTEL_LOG_ENABLED=true`) plus standard `OTEL_EXPORTER_OTLP_ENDPOINT` in Infisical `/api`.
- **Rollback to a previous commit SHA** *(if GHCR packages are private, run `docker login ghcr.io` first; `<github-owner>` must be lowercase)*:
  ```bash
  cd /opt/service-postcard
  GHCR_IMAGE_PREFIX=ghcr.io/<github-owner> IMAGE_TAG=<previous-12-char-sha> docker compose -f compose.prod.yaml pull
  GHCR_IMAGE_PREFIX=ghcr.io/<github-owner> IMAGE_TAG=<previous-12-char-sha> docker compose -f compose.prod.yaml up -d
  ```
- **Add another app on the same VPS:** Attach its container to the external `edge` network, add a site block (`app2.<your_name>.duckdns.org { reverse_proxy app2:8080 }`) to `/opt/infra/Caddyfile`, and reload without downtime:
  ```bash
  docker exec edge-caddy caddy reload --config /etc/caddy/Caddyfile
  ```
- **Migrations & Troubleshooting:** For step-by-step **DuckDNS → Custom Domain**, **VPS → VPS**, and **Docker Compose → `k3s`/Kubernetes** migration guides (including 2 GB vs 4 GB RAM sizing) plus Caddy/Clerk/network diagnostics, see [Troubleshooting & Migration Runbook](./troubleshooting.md).

---

## 6. Pre-Launch Checklist

- [ ] `curl -fsS https://postcard.<your_name>.duckdns.org/healthz` returns `{"trace_id":"...","timestamp":"...","message":"success","data":{"status":"ok"}}`
- [ ] `docker inspect --format='{{.State.Health.Status}}' postcard-api` reports `healthy` (backed by internal `/readyz`)
- [ ] `curl -fsS https://postcard.<your_name>.duckdns.org/api/v1/catalog` returns starter Theme Worlds and Fonts
- [ ] `docker logs postcard-api` shows `configured Supabase Storage media store` and `configured Clerk JWKS verifier`
- [ ] Tencent Lighthouse Firewall exposes only `80`/`443` (`22`, `3000`, `8080` closed)
- [ ] Unauthenticated `/create`, `/dashboard`, `/admin` redirect to sign-in; non-admin gets `403` on `/admin`
- [ ] Photo upload in `/create` returns a Supabase Storage URL with zero EXIF metadata; copy-link works over HTTPS
- [ ] Full recipient flow verified: `/p/<slug>` (unseal, flip, stickers, audio, RSVP) → `/manage/<slug>`
- [ ] Supabase Dashboard confirms RLS is enabled on all 6 tables with zero public/anon policies
