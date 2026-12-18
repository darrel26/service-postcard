# Production Deployment Guide

How to build, harden, and deploy `service-postcard` (`web/` + `api/`) onto a **single multi-app VPS** (Tencent Cloud Lighthouse, Debian 13.2, 2 vCPU / 2 GB RAM / 40 GB SSD) using **Docker Compose + shared Caddy Ingress + DuckDNS + Tailscale + GitHub Actions (GHCR)**, with a clean one-way migration path to **`k3s` / Kubernetes** later.

Before deploying, complete the Clerk and Supabase (PostgreSQL + Storage) prerequisites in [Setup & Configuration](./setup.md).

---

## 1. Production Architecture (Multi-App VPS)

```text
                       Internet (HTTPS :443 only)
                                   │
  postcard.<name>.duckdns.org ─────┼─────▶ Tencent Lighthouse VPS (Jakarta)
  app2.<name>.duckdns.org     ─────┘       Firewall: ONLY 80/tcp & 443/tcp
                                           (SSH port 22 closed — Tailscale only)
                                                   │
                                                   ▼
                                   +-------------------------------+
                                   |  /opt/infra (Shared Caddy)    | ~20 MB RAM
                                   |  Auto Let's Encrypt HTTPS     |
                                   |  External Docker net: `edge`  |
                                   +-------+---------------+-------+
                                           │               │
                        /api/*, /healthz   │               │  /* (pages)
                                           ▼               ▼
                           +-------------------+       +-------------------+
                           | postcard-api:8080 |◀─────▶| postcard-web:3000 |
                           | Go 1.26 distroless|  SSR  | Next 15 + Bun     |
                           | ~20 MB RAM        | (int) | distroless ~150MB |
                           +---------+---------+       +-------------------+
                                     │ HTTPS
                       ┌─────────────┴─────────────┐
                       ▼                           ▼
             Supabase PostgreSQL           Supabase Storage
             (Supavisor :6543 + RLS)      (Isolated Public Bucket)
```

**Why this layout:**
- **Ingress-equivalent edge**: Caddy terminates TLS per hostname and routes by `Host` header + path over the shared `edge` network — identical in structure to a Kubernetes `Ingress` controller (`Traefik` in `k3s`).
- **Zero exposed app ports**: Neither `:3000` nor `:8080` is published on the host.
- **Same-origin FE + BE**: `web/` is built with `NEXT_PUBLIC_API_BASE_URL=same-origin`, so browser requests hit `/api/v1/...` on the current HTTPS origin while SSR calls `http://api:8080` over the private internal Docker network. Changing domains later requires **zero image rebuilds**.
- **Off-VPS builds**: GitHub Actions builds the multi-stage distroless images (`~15–20 MB` API, `~80–110 MB` Web) and pushes them to GHCR so the 2 GB VPS never runs `next build`.

---

## 2. One-Time VPS Bootstrap (Debian 13.2 Lighthouse)

### A. Add a 2 GB Swapfile (Memory Spike Safety Net)

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### B. Install Docker Engine & Compose Plugin

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/debian/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/debian $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
```

Create a dedicated non-root deploy user:

```bash
sudo useradd -m -s /bin/bash -G docker deploy
sudo mkdir -p /opt/infra /opt/service-postcard
sudo chown -R deploy:deploy /opt/infra /opt/service-postcard
```

### C. Install Tailscale & Lock Down Firewall (Close Public Port 22)

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up --ssh
```

1. Verify you can SSH into the VPS over its Tailscale IP/MagicDNS name (`ssh deploy@<tailscale-host>`).
2. Harden `/etc/ssh/sshd_config` (`PasswordAuthentication no`, `PermitRootLogin no`) and restart `sshd`.
3. In the **Tencent Cloud Lighthouse Console Firewall**, allow **only**:
   - `TCP 80` (HTTP → ACME challenge & HTTPS redirect)
   - `TCP 443` and `UDP 443` (HTTPS / HTTP3)
   - **Remove `TCP 22`** from the public firewall once Tailscale SSH is verified.

### D. Register DuckDNS (Multi-App Subdomains)

1. Go to [duckdns.org](https://www.duckdns.org) and register **one** personal domain: `<your_name>.duckdns.org` pointing to your Lighthouse public IPv4.
2. DuckDNS automatically resolves **all sub-subdomains** to that same IP:
   - `postcard.<your_name>.duckdns.org` → `service-postcard`
   - `k8s-lab.<your_name>.duckdns.org` → future apps
3. Caddy automatically provisions a separate Let's Encrypt certificate for each subdomain block.

### E. Start the Shared Edge Proxy (`/opt/infra`)

```bash
docker network create edge
```

Copy [`deploy/infra/compose.yaml`](../deploy/infra/compose.yaml) to `/opt/infra/compose.yaml` and [`deploy/infra/Caddyfile.example`](../deploy/infra/Caddyfile.example) to `/opt/infra/Caddyfile` (replace `<your_name>` with your DuckDNS domain), then start Caddy:

```bash
cd /opt/infra
docker compose up -d
```

### F. Application Secrets (Managed Automatically by GitHub Actions)

You do **not** need to manually create `.env.api` or `.env.web` on the VPS. On every deploy, [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) generates two strictly separated secret files (`chmod 600`) from GitHub Actions Secrets and syncs them over Tailscale SSH to `/opt/service-postcard/`:

- `/opt/service-postcard/.env.api` — mounted **only** into `api` (`DATABASE_URL`, `SUPABASE_*`, `CLERK_JWKS_URL`, `CLERK_ISSUER`, `CORS_ALLOWED_ORIGINS`, `TRUSTED_PROXIES`)
- `/opt/service-postcard/.env.web` — mounted **only** into `web` (`NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`)

*(Reference templates remain in [`deploy/.env.api.example`](../deploy/.env.api.example) and [`deploy/.env.web.example`](../deploy/.env.web.example) for local or manual debugging.)*

> **Production fail-fast guard:** `compose.prod.yaml` sets `APP_ENV=production`. The Go API will refuse to start if `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CLERK_JWKS_URL`, `CLERK_ISSUER`, or a valid non-localhost `CORS_ALLOWED_ORIGINS` are missing.

---

## 3. GitHub Actions CI/CD Setup

The repository includes two workflows:
- [`.github/workflows/ci.yml`](../.github/workflows/ci.yml): Runs Go tests (against a `postgres:16-alpine` service container), `go vet`, `bun test`, and `bun run build` on PRs and pushes to `main`.
- [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml): Builds and pushes multi-stage images to GHCR (`ghcr.io/<owner>/service-postcard-{api,web}:<sha>` and `:latest`), connects over Tailscale, deploys `deploy/compose.prod.yaml` to `/opt/service-postcard/`, prunes dangling images, and runs live `/healthz` + `/api/v1/catalog` smoke checks.

Configure these in **GitHub Repository Settings → Secrets and variables → Actions** (and create a `production` Environment):

| Type | Name | Example / Purpose |
| --- | --- | --- |
| **Variable** | `NEXT_PUBLIC_SITE_URL` | `https://postcard.<your_name>.duckdns.org` (also sets `CORS_ALLOWED_ORIGINS` & `CLERK_AUTHORIZED_PARTIES`) |
| **Variable** *(optional)* | `SUPABASE_STORAGE_BUCKET` | Defaults to `service-postcard-media` |
| **Variable** *(optional)* | `SUPABASE_PUBLIC_BASE_URL` | Optional custom public media origin |
| **Secret** | `DATABASE_URL` | Supabase Supavisor Transaction Pooler URL (`:6543`) |
| **Secret** | `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| **Secret** | `SUPABASE_SECRET_KEY` | `sb_secret_...` |
| **Secret** | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `pk_test_...` (DuckDNS) or `pk_live_...` (custom domain) |
| **Secret** | `CLERK_SECRET_KEY` | `sk_test_...` (DuckDNS) or `sk_live_...` (custom domain) |
| **Secret** | `CLERK_JWKS_URL` | `https://<your-clerk-domain>/.well-known/jwks.json` |
| **Secret** | `CLERK_ISSUER` | `https://<your-clerk-domain>` |
| **Secret** | `TS_OAUTH_CLIENT_ID` | Tailscale OAuth client ID (`auth_keys: write`, `tag:ci`) |
| **Secret** | `TS_OAUTH_SECRET` | Tailscale OAuth client secret |
| **Secret** | `VPS_TAILSCALE_HOST` | Tailscale IP or MagicDNS name (e.g. `100.x.y.z`) |
| **Secret** | `VPS_SSH_USER` | `deploy` |
| **Secret** | `VPS_SSH_KEY` | Private SSH key matching `/home/deploy/.ssh/authorized_keys` |
| **Secret** *(optional)* | `VPS_SSH_KNOWN_HOSTS` | Output of `ssh-keyscan <tailscale-host>` for strict host verification |

---

## 4. Rollback & Operations

- **Rollback to a previous commit SHA:**
  ```bash
  cd /opt/service-postcard
  GHCR_IMAGE_PREFIX=ghcr.io/<github-owner> IMAGE_TAG=<previous-12-char-sha> docker compose -f compose.prod.yaml pull
  GHCR_IMAGE_PREFIX=ghcr.io/<github-owner> IMAGE_TAG=<previous-12-char-sha> docker compose -f compose.prod.yaml up -d
  ```
- **Adding a second app on the same VPS:**
  1. Attach the new app's container to the external `edge` network.
  2. Add a 4-line site block (`app2.<your_name>.duckdns.org { reverse_proxy app2:8080 }`) to `/opt/infra/Caddyfile`.
  3. Reload Caddy without downtime: `docker exec edge-caddy caddy reload --config /etc/caddy/Caddyfile`.

---

## 5. Future Migration to `k3s` (Kubernetes)

When you are ready to move the VPS to `k3s`:
1. **Container images**: Reuse `ghcr.io/<owner>/service-postcard-api` and `ghcr.io/<owner>/service-postcard-web` unchanged — both are already non-root distroless images with `/healthz` and `output: "standalone"`.
2. **Routing**: Replace `/opt/infra/Caddyfile` with a Kubernetes `Ingress` (Traefik) using the exact same DuckDNS/custom hostname and path rules (`/healthz` & `/api/*` → `api` Service, `/` → `web` Service).
3. **Probes & limits**: Map `GET /healthz` to K8s `livenessProbe` / `readinessProbe`, and keep the same memory limits (`api: 256Mi`, `web: 512Mi`).

---

## 6. Database Operations & Supabase Notes

- **Stateless Go API:** Because persistence lives in Supabase PostgreSQL, `api` can be redeployed or scaled without persistent local volumes.
- **Automatic schema migrations, RLS & seeding:** On startup, `api/` idempotently ensures all 6 tables and indexes exist, enables Row-Level Security (`ENABLE ROW LEVEL SECURITY`) with zero public/anon policies, and seeds the six starter Theme Worlds and default fonts when empty.
- **Connection pooling:** `pgx/v5` runs with `QueryExecModeSimpleProtocol` and `MaxOpenConns(10)`, compatible with both Supavisor Transaction Pooler (`:6543`) and Session Pooler (`:5432`).
- **Free-tier caveat:** Supabase free-tier projects auto-pause after 7 days of inactivity.

---

## 7. Pre-Launch Checklist

- [ ] `curl -fsS https://postcard.<your_name>.duckdns.org/healthz` returns `{"status":"ok"}`
- [ ] `curl -fsS https://postcard.<your_name>.duckdns.org/api/v1/catalog` returns the seeded starter Theme Worlds and Fonts
- [ ] `docker logs postcard-api` confirms both `configured Supabase Storage media store` and `configured Clerk JWKS verifier`
- [ ] `CORS_ALLOWED_ORIGINS` matches your exact `https://` origin
- [ ] Public port `22`, `3000`, and `8080` are closed on the Tencent Lighthouse Firewall (only `80`/`443` open)
- [ ] Unauthenticated requests to `/create`, `/dashboard`, and `/admin` redirect to sign-in; non-admin users get `403` on `/admin`
- [ ] Uploading a photo in `/create` returns a public Supabase Storage URL with zero EXIF metadata (`exiftool` check)
- [ ] Copy-link buttons work over HTTPS (`navigator.clipboard.writeText`)
- [ ] Full recipient flow verified: `/p/<slug>` (unseal + flip + stickers + audio + RSVP) → `/manage/<slug>` (signed-in owner/admin and legacy `?token=`)
- [ ] Supabase Dashboard confirms all 6 tables (`postcards`, `rsvps`, `fonts`, `sticker_packs`, `stickers`, `theme_worlds`) have Row-Level Security enabled with zero public/anon policies
