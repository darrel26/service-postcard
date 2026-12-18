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
- **Same-origin FE + BE**: `web/` is built with `NEXT_PUBLIC_API_BASE_URL=same-origin` (browser calls `/api/v1/...`; SSR calls `http://api:8080`), eliminating CORS overhead. *(Changing domains only requires updating `NEXT_PUBLIC_SITE_URL` + `Caddyfile` and re-running `deploy.yml`.)*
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
From your **local machine** (over Tailscale), copy the edge proxy files to the VPS:
```bash
scp -i ~/.ssh/lighthouse_deploy deploy/infra/compose.yaml deploy@<VPS_TAILSCALE_HOST>:/opt/infra/compose.yaml
scp -i ~/.ssh/lighthouse_deploy deploy/infra/Caddyfile.example deploy@<VPS_TAILSCALE_HOST>:/opt/infra/Caddyfile
```
Then SSH in as `deploy`, update the DuckDNS hostname in `/opt/infra/Caddyfile`, create the shared network, and start Caddy:
```bash
docker network create edge
cd /opt/infra && docker compose up -d
```

---

## 4. GitHub Actions CI/CD & Secrets

Workflows (triggered on **`master`**):
- [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) — Runs `go vet`, `go test -race` (with Postgres service), `bun test`, and `bun run build` on PRs and pushes to `master`.
- [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) — Builds & pushes `api` + `web` images to GHCR (`<sha>` and `latest`), connects via Tailscale, auto-generates separated `/opt/service-postcard/.env.api` and `.env.web` (`chmod 600`), restarts containers, prunes old images, and smoke-checks `/healthz` + `/api/v1/catalog`. *(Ignores docs-only pushes matching `docs/**`, `openspec/**`, or `*.md`.)*

You do **not** create `.env.api` or `.env.web` manually on the VPS — GitHub Actions manages them from your **`production` Environment** secrets/variables (**Settings → Environments → `production`**):

| Name | Secret / Var | Value |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Secret or Var | `https://postcard.<your_name>.duckdns.org` *(also sets `CORS_ALLOWED_ORIGINS` & `CLERK_AUTHORIZED_PARTIES`)* |
| `DATABASE_URL` | Secret | Supabase Supavisor Transaction Pooler URL (`:6543`) |
| `SUPABASE_URL` | Secret | `https://<project-ref>.supabase.co` |
| `SUPABASE_SECRET_KEY` | Secret | `sb_secret_...` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Secret | `pk_test_...` (DuckDNS) or `pk_live_...` (custom domain) |
| `CLERK_SECRET_KEY` | Secret | `sk_test_...` (DuckDNS) or `sk_live_...` (custom domain) |
| `CLERK_JWKS_URL` | Secret | `https://<your-clerk-domain>/.well-known/jwks.json` |
| `CLERK_ISSUER` | Secret | `https://<your-clerk-domain>` |
| `TS_OAUTH_CLIENT_ID` | Secret | Tailscale OAuth client ID (`auth_keys: write`, `tag:ci`) |
| `TS_OAUTH_SECRET` | Secret | Tailscale OAuth client secret |
| `VPS_TAILSCALE_HOST` | Secret | VPS Tailscale IP (`100.x.y.z`) |
| `VPS_SSH_USER` | Secret | `deploy` |
| `VPS_SSH_KEY` | Secret | Contents of private key `~/.ssh/lighthouse_deploy` |
| `VPS_SSH_KNOWN_HOSTS` *(optional)* | Secret | Output of `ssh-keyscan <VPS_TAILSCALE_HOST>` |
| `SUPABASE_STORAGE_BUCKET` *(optional)* | Var *(must be Var)* | Defaults to `service-postcard-media` |
| `SUPABASE_PUBLIC_BASE_URL` *(optional)* | Var *(must be Var)* | Optional custom public media origin |

> **Fail-fast guard:** `compose.prod.yaml` enforces `APP_ENV=production`. The Go API aborts startup if Supabase Storage, Clerk JWKS/Issuer, or a non-localhost `CORS_ALLOWED_ORIGINS` are missing.

**Triggering a deploy:** Push to `master`, or open **Actions → Build & Deploy to VPS → Run workflow**.

---

## 5. Day-2 Operations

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
- **Migrate to `k3s` later:** Reuse the same `ghcr.io/<owner>/service-postcard-{api,web}` images unchanged; replace `/opt/infra` + `compose.prod.yaml` with `k3s` Traefik `Ingress` (`/healthz` & `/api/*` → `api`, `/` → `web`), two separate K8s Secrets (`postcard-api-secret`, `postcard-web-secret`), and `GET /healthz` probes.

---

## 6. Pre-Launch Checklist

- [ ] `curl -fsS https://postcard.<your_name>.duckdns.org/healthz` returns `{"status":"ok"}`
- [ ] `curl -fsS https://postcard.<your_name>.duckdns.org/api/v1/catalog` returns starter Theme Worlds and Fonts
- [ ] `docker logs postcard-api` shows `configured Supabase Storage media store` and `configured Clerk JWKS verifier`
- [ ] Tencent Lighthouse Firewall exposes only `80`/`443` (`22`, `3000`, `8080` closed)
- [ ] Unauthenticated `/create`, `/dashboard`, `/admin` redirect to sign-in; non-admin gets `403` on `/admin`
- [ ] Photo upload in `/create` returns a Supabase Storage URL with zero EXIF metadata; copy-link works over HTTPS
- [ ] Full recipient flow verified: `/p/<slug>` (unseal, flip, stickers, audio, RSVP) → `/manage/<slug>`
- [ ] Supabase Dashboard confirms RLS is enabled on all 6 tables with zero public/anon policies
