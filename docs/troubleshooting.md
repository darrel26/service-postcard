# Infrastructure Troubleshooting & Migration Runbook

Operational guide for engineers and AI agents diagnosing **Caddy**, **Docker networking**, **Tailscale**, **Clerk Production (Proxy & OAuth)**, **CI/CD**, and **local development** issues, plus step-by-step **migration guides** (DuckDNS → Custom Domain, VPS → VPS, Docker Compose → `k3s`/Kubernetes).

For initial setup and architecture, see [Production Deployment](./production.md) and [Setup & Configuration](./setup.md).

---

## 1. Quick Triage (Run First)

When something breaks in production, run these checks on the VPS (as `deploy` over Tailscale SSH) or from your local machine to narrow the layer in under 30 seconds:

```bash
# 1. Container status & healthchecks (expect edge-caddy, service-postcard-backend healthy, service-postcard-frontend healthy)
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

# 2. Check which processes own :80 and :443 (use sudo for process names like tailscaled vs docker-proxy)
sudo ss -tulpn | grep -E ':80|:443'

# 3. Verify Docker network membership (`edge` connects Caddy <-> api & web)
docker network inspect edge --format '{{range .Containers}}{{.Name}} ({{.IPv4Address}}) {{end}}'

# 4. Validate Caddyfile syntax and check recent Caddy logs (TLS / proxy errors)
docker exec edge-caddy caddy validate --config /etc/caddy/Caddyfile
docker logs --tail 50 edge-caddy

# 5. Smoke-check app + Clerk proxy endpoints over HTTPS
curl -fsS https://postcard.<your_name>.duckdns.org/healthz
curl -fsS https://postcard.<your_name>.duckdns.org/api/v1/catalog >/dev/null && echo "catalog OK"
curl -fsS https://<your_name>.duckdns.org/__clerk/.well-known/jwks.json | head -c 120; echo ""

# 6. Check API & Web startup logs
docker logs --tail 50 service-postcard-backend
docker logs --tail 50 service-postcard-frontend
```

---

## 2. Caddy, Ports & Network Troubleshooting

### 2.1 Port `:443` Conflict with Tailscale Serve (`bind: address already in use`)

- **Symptom:** `edge-caddy` fails to start with `Error response from daemon: failed to bind host port for 0.0.0.0:443: address already in use`, even though no other web server (nginx/apache) is installed.
- **Root Cause:** Tailscale Serve (or Funnel) listens on `<tailscale-ip>:443` (`tailscale0`), which conflicts with Docker publishing `0.0.0.0:443` (wildcard on all interfaces).
- **Fix:** Bind Caddy explicitly to the VPS's primary non-Tailscale IPv4 address in `/opt/infra/compose.yaml` (this is done automatically by [`deploy/infra/setup-clerk-proxy.sh`](../deploy/infra/setup-clerk-proxy.sh)):
  ```bash
  # Find the VPS primary non-Tailscale IPv4
  BIND_IP="$(ip -4 route get 1.1.1.1 | awk '{for(i=1;i<=NF;i++) if($i=="src") {print $(i+1); exit}}')"
  echo "$BIND_IP"
  ```
  Update `/opt/infra/compose.yaml` ports with that literal IPv4 (replace `<BIND_IP>` with the printed IP; do not leave an unexported `${BIND_IP}` shell variable in YAML):
  ```yaml
  ports:
    - "<BIND_IP>:80:80"
    - "<BIND_IP>:443:443"
    - "<BIND_IP>:443:443/udp"
  ```
  Then recreate Caddy: `cd /opt/infra && docker compose up -d --force-recreate`.
- **Verify:** `sudo ss -tulpn | grep ':443'` shows Caddy bound only to `<BIND_IP>:443` and Tailscale (if active) on `<100.x.y.z>:443`.

### 2.2 Stale `/opt/infra/compose.yml` Loaded Instead of `compose.yaml`

- **Symptom:** Changes made to `/opt/infra/compose.yaml` appear to have no effect when running `docker compose up -d`.
- **Root Cause:** Docker Compose checks multiple filenames (`compose.yaml`, `compose.yml`, `docker-compose.yml`). A leftover `compose.yml` from an earlier bootstrap can shadow or conflict with `compose.yaml`.
- **Fix:** Remove `/opt/infra/compose.yml` (`rm -f /opt/infra/compose.yml`) and keep `/opt/infra/compose.yaml` as the single source of truth.

### 2.3 Caddy `502 Bad Gateway` to `service-postcard-backend` or `service-postcard-frontend`

- **Symptom:** HTTPS works, but `/` or `/api/*` returns `502 Bad Gateway`.
- **Root Cause:** Either (a) `service-postcard-backend` / `service-postcard-frontend` is not attached to the external `edge` Docker network, (b) the container crashed on startup, or (c) `edge` was recreated without reattaching containers.
- **Fix:**
  1. Check container health and logs: `docker ps -a` and `docker logs --tail 50 service-postcard-backend` / `service-postcard-frontend`.
  2. Confirm both containers and `edge-caddy` appear in `docker network inspect edge`.
  3. If missing, re-apply the app stack (pass `GHCR_IMAGE_PREFIX` explicitly, or re-run `deploy.yml`):
     ```bash
     cd /opt/service-postcard
     GHCR_IMAGE_PREFIX=ghcr.io/<lowercase-github-owner> docker compose -f compose.prod.yaml up -d
     ```

### 2.4 Client IP Rate Limiting Uses Caddy's Docker IP Instead of Real Client IP

- **Symptom:** All users share a single rate-limit bucket (e.g., `429 Too Many Requests` on `/api/v1/uploads` or `/rsvps` across different visitors).
- **Root Cause:** `TRUSTED_PROXIES` in the `BACKEND_ENV` GitHub variable does not cover the Docker `edge` bridge subnet, so the Go API ignores `X-Forwarded-For` from Caddy.
- **Fix:**
  1. Inspect the `edge` subnet: `docker network inspect edge --format '{{(index .IPAM.Config 0).Subnet}}'` (typically `172.18.0.0/16` or similar inside `172.16.0.0/12`).
  2. Set `TRUSTED_PROXIES=172.16.0.0/12` in the `BACKEND_ENV` GitHub variable (or Infisical `prod` → `/backend` if it is a secret) and redeploy.
  3. Do **not** override `header_up X-Forwarded-For` in Caddy unless needed; Caddy automatically appends the client IP to `X-Forwarded-For` on `reverse_proxy`.

### 2.5 Let's Encrypt TLS Certificate Issuance Fails

- **Symptom:** Browser shows TLS handshake failure or `curl` fails with certificate errors; `docker logs edge-caddy` shows ACME HTTP-01 challenge timeouts.
- **Root Cause:**
  1. DuckDNS IP does not match the VPS public IPv4 (`dig +short postcard.<your_name>.duckdns.org`).
  2. VPS firewall (Tencent Cloud Lighthouse Console → Firewall) is blocking `TCP 80` or `TCP 443`.
  3. Rate limit hit on Let's Encrypt from repeated invalid retries.
- **Fix:**
  1. Verify DNS points to the VPS public IPv4 and ports `80` + `443` are open in the cloud firewall.
  2. Validate `/opt/infra/Caddyfile` (`docker exec edge-caddy caddy validate --config /etc/caddy/Caddyfile`) and reload: `docker exec edge-caddy caddy reload --config /etc/caddy/Caddyfile`.

### 2.6 Next.js SSR Fails to Reach Go API (`ECONNREFUSED` / Fetch Error)

- **Symptom:** Browser `/api/v1/*` works, but server-rendered pages (`/p/[slug]`, `/dashboard`) fail to load data.
- **Root Cause:** `service-postcard-frontend` talks to `service-postcard-backend` over the private `internal` Docker network (`internal: true`) using `BACKEND_URL=http://backend:8080` (defined in [`deploy/compose.prod.yaml`](../deploy/compose.prod.yaml)). Overriding `BACKEND_URL` in Infisical `/frontend` to `localhost:8080` or an external URL breaks internal SSR routing.
- **Fix:** Keep `BACKEND_URL` unset in Infisical `/frontend` so `compose.prod.yaml`'s `BACKEND_URL: http://backend:8080` takes effect.

---

## 3. Clerk Production, Proxy & OAuth Troubleshooting

### 3.1 Clerk Dashboard Proxy Verification Fails on Subdomain (`postcard.<name>.duckdns.org`)

- **Symptom:** Clerk Dashboard → **Domains → Frontend API → Set proxy configuration** rejects `https://postcard.<your_name>.duckdns.org/__clerk`, or Clerk expects the proxy on the root DuckDNS domain (`https://<your_name>.duckdns.org/__clerk`).
- **Root Cause:** Clerk binds a Production instance to a **Primary domain** (often `<your_name>.duckdns.org`), while the app runs on a subdomain (`postcard.<your_name>.duckdns.org`). If Caddy only serves `handle_path /__clerk*` on the app subdomain, requests to `https://<your_name>.duckdns.org/__clerk` fail with `404` or TLS mismatch.
- **Fix:**
  1. Run [`deploy/infra/setup-clerk-proxy.sh`](../deploy/infra/setup-clerk-proxy.sh) — it automatically configures `handle_path /__clerk*` on **both** `postcard.<your_name>.duckdns.org` and `<your_name>.duckdns.org` when they differ, using `Clerk-Proxy-Url https://<clerk-primary-domain>/__clerk`.
  2. Verify the proxy returns valid JWKS JSON:
     ```bash
     curl -fsS https://<your_name>.duckdns.org/__clerk/.well-known/jwks.json
     # Expect JSON containing {"keys":[...]}
     ```
  3. Confirm `/opt/infra/.env` contains the **Production** `CLERK_SECRET_KEY=sk_live_...` (not `sk_test_...`) and has `chmod 600`.
  4. Verify `CLERK_ISSUER`, `CLERK_JWKS_URL` (in the `BACKEND_ENV` GitHub variable), and `NEXT_PUBLIC_CLERK_PROXY_URL` (in the `FRONTEND_BUILD_ARGS` GitHub variable) all use the **exact same** `https://<clerk-primary-domain>/__clerk` base URL (no trailing slash).

### 3.2 `NEXT_PUBLIC_CLERK_PROXY_URL` or `NEXT_PUBLIC_SITE_URL` Change Not Taking Effect

- **Symptom:** You updated `NEXT_PUBLIC_CLERK_PROXY_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, or `NEXT_PUBLIC_SITE_URL` in Infisical `/frontend` and restarted `service-postcard-frontend`, but the browser still calls the old URL or Clerk's default domain.
- **Root Cause:** Next.js inlines `NEXT_PUBLIC_*` variables into the client JS bundle at **image build time** (passed as `build-args` in [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml)). Restarting the container does not change compiled client bundles.
- **Fix:** Trigger **GitHub Actions → Build & Deploy to VPS → Run workflow** so `build-web` fetches the updated Infisical `/frontend` values and rebuilds the `service-postcard-frontend` image.

### 3.3 Next.js Middleware Intercepts `/__clerk/*` Requests

- **Symptom:** Redirect loop or `404` when Clerk hits `/__clerk/*` on the app domain.
- **Root Cause:** `clerkMiddleware` in [`frontend/src/middleware.ts`](../frontend/src/middleware.ts) must never intercept `/__clerk`.
- **Fix:** Ensure `config.matcher` in `frontend/src/middleware.ts` retains `__clerk` in its negative lookahead:
  ```ts
  "/((?!_next|__clerk|[^?]*\\.(?:html?|css|js(?!on)|...)).*)"
  ```
  And ensure Caddy's `handle_path /__clerk*` block appears **before** the catch-all `handle { reverse_proxy service-postcard-frontend:3000 }` block.

### 3.4 Google Sign-In Fails with `Error 400: invalid_request` — `Missing required parameter: client_id`

- **Symptom:** Clicking "Continue with Google" in Production opens Google's error page:
  > `Missing required parameter: client_id` — `Error 400: invalid_request`
- **Root Cause:** Clerk's shared Google OAuth credentials only work in **Development** instances. In **Production**, Clerk requires your own Google Cloud OAuth Client ID & Secret. If Google SSO is enabled without custom credentials filled in, Clerk redirects to Google with an empty `client_id`. *(This is NOT a DNS issue.)*
- **Fix:**
  1. In [Google Cloud Console](https://console.cloud.google.com/) → **Google Auth Platform / OAuth consent screen**: configure the app as **External**, and either **Publish** it or add your Google accounts under **Test users** (otherwise Google will block login with *"Access blocked: has not completed the Google verification process"*).
  2. Go to **Credentials → Create Credentials → OAuth client ID → Web application**:
     - **Authorized redirect URIs:**
       - *When using Caddy proxy:* `https://<clerk-primary-domain>/__clerk/v1/oauth_callback`
       - *When using native custom domain:* `https://clerk.<your-domain>/v1/oauth_callback`
     - **Authorized JavaScript origins:** `https://postcard.<your_name>.duckdns.org` (and `https://<your_name>.duckdns.org` if different)
  3. In **Clerk Dashboard (Production) → Configure → SSO connections → Google**:
     - Enable **Use custom credentials**.
     - Paste the **Client ID** and **Client Secret** from Google Cloud Console and save.
  4. Wait 1–5 minutes for Google OAuth config propagation, then retry sign-in.

### 3.5 Clerk DNS Verification Fails for `_dmarc`, `clk._domainkey`, `clk2._domainkey`, `clkmail` on DuckDNS

- **Symptom:** Clerk Dashboard reports:
  - `_dmarc.<name>.duckdns.org` (`TXT`): unverified / no value observed.
  - `clk._domainkey`, `clk2._domainkey`, `clkmail` (`CNAME`): observed `<your-vps-ip>` instead of `*.clerk.services`.
- **Root Cause:** **DuckDNS does not support custom `CNAME` records or sub-subdomain `TXT` records.** DuckDNS resolves all `*.<name>.duckdns.org` subdomains via a wildcard `A` record to your VPS IP.
- **Impact & Fix:**
  - These 4 records are **only for Clerk outbound email delivery** (DKIM, SPF, DMARC). They do **not** break `/__clerk` proxy auth or Google/GitHub OAuth login.
  - **On DuckDNS:** Use OAuth sign-in (Google/GitHub) and ignore the 4 email DNS checks.
  - **For branded email / passwordless email codes:** Migrate to a real custom domain with full DNS support (see [§5A](#5a-duckdns--real-custom-domain-removing-__clerk-proxy)).

### 3.6 `401 Unauthorized` on API Calls or `403 Forbidden` on `/admin`

- **Symptom:** Sign-in succeeds on the frontend, but API calls return `401 Unauthorized` or `/admin` returns `403 Forbidden`.
- **Root Cause & Fix:**
  - **`401 Unauthorized`:** Check `docker logs service-postcard-backend` for JWT verification errors. Confirm `CLERK_JWKS_URL`, `CLERK_ISSUER`, and `CLERK_AUTHORIZED_PARTIES` in the `BACKEND_ENV` GitHub variable match your Production Clerk proxy/domain and frontend origin (`https://postcard.<your_name>.duckdns.org`, no trailing slash).
  - **`403 Forbidden` on `/admin`:** Ensure Clerk **Sessions → Customize session token** includes `{"public_metadata": "{{user.public_metadata}}"}` and the user has `{"role": "admin"}` in Public metadata (see [Setup §2B](./setup.md#b-expose-the-role-claim-in-session-tokens-required-for-admin)), then sign out and sign back in to mint a fresh JWT.

### 3.7 Page Hangs Forever After Google Sign-In or Clerk Handshake (`__clerk_handshake`)

- **Symptom:** Unauthenticated pages load immediately (`curl -I` returns `200 OK`), and Clerk Dashboard logs `sign_in.completed`, but opening `/` or `/create` in Firefox/Chrome after signing in hangs indefinitely (`Waiting for postcard.<your_name>.duckdns.org...`). In DevTools → **Network**, `GET /` → `307` → `/__clerk/v1/client/handshake` → `307` → the final `GET /` (carrying the `__clerk_handshake` cookie) stays stuck pending with `0 B` transferred and no errors in `service-postcard-frontend` logs.
- **Root Cause:** Older Bun runtime images (`oven/bun:1.3-distroless`) can hang inside Next.js standalone `server.js` when `@clerk/nextjs` `clerkMiddleware()` resolves `__clerk_handshake` (JWKS fetch + multi-`Set-Cookie` response headers).
- **Fix:**
  1. Keep [`frontend/Dockerfile`](../frontend/Dockerfile) on the latest Bun 1.x images (`oven/bun:1-alpine` for build stages, `oven/bun:1-distroless` for runtime) — or fall back to `gcr.io/distroless/nodejs22-debian12:nonroot` if a future Bun regression appears.
  2. Enable **networkless JWT verification** in `clerkMiddleware()` by adding `CLERK_JWT_KEY` to Infisical **`prod` → `/frontend`**:
     - Copy **Clerk Dashboard (Production) → Configure → API keys → Show JWT public key → PEM Public Key**.
     - Format it as a **single line** with literal `\n` (no raw line breaks, so Docker Compose `env_file` parses `.env.frontend` cleanly):
       ```text
       -----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A...\n-----END PUBLIC KEY-----
       ```
     - Trigger **GitHub Actions → Build & Deploy to VPS → Run workflow** to sync `.env.frontend` and rebuild/recreate `service-postcard-frontend`.
  3. **Verify on VPS:**
     ```bash
     docker exec service-postcard-frontend /usr/local/bin/bun --version
     docker exec service-postcard-frontend /usr/local/bin/bun -e "console.log('CLERK_JWT_KEY set:', Boolean(process.env.CLERK_JWT_KEY))"
     # Expect: CLERK_JWT_KEY set: true
     ```

### 3.8 `Cross-Origin Request Blocked` for `https://play.google.com/log` During Google Sign-In

- **Symptom:** Browser console shows `Cross-Origin Request Blocked: ... https://play.google.com/log?format=json&hasfast=true&authuser=0. Status code: (null)` while on Google's account chooser.
- **Root Cause & Impact:** `play.google.com/log` is Google's own internal telemetry ping sent from `accounts.google.com` and blocked locally by Firefox Enhanced Tracking Protection or an ad/privacy blocker. It is **not** a Clerk or app error and can be safely ignored.

---

## 4. CI/CD, Secrets, Database & Local Development

### 4.1 Production API Fails to Start (`APP_ENV=production` Fail-Fast Guard)

- **Symptom:** `service-postcard-backend` exits immediately on startup; `compose.prod.yaml` reports `dependency failed to start: container service-postcard-backend is unhealthy`.
- **Root Cause:** `compose.prod.yaml` enforces `APP_ENV=production`. The Go API intentionally aborts startup if any of these are missing or invalid in `/opt/service-postcard/.env.backend`:
  - `DATABASE_URL`
  - `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (both must be set together)
  - `CLERK_JWKS_URL` and `CLERK_ISSUER`
  - Non-localhost `CORS_ALLOWED_ORIGINS`
- **Fix:** Check `docker logs service-postcard-backend` for the exact missing variable, add it to the `BACKEND_ENV` GitHub variable (Infisical `prod` → `/backend` if secret), and re-run `deploy.yml`.

### 4.2 Infisical OIDC Fails in GitHub Actions

- **Symptom:** `Fetch Web build-time config from Infisical` or `Export API secrets from Infisical` fails with `401`/`403` OIDC token rejection.
- **Root Cause:** Subject or Audience mismatch in Infisical Machine Identity OIDC configuration, or wrong `INFISICAL_DOMAIN` (US vs EU cloud).
- **Fix:** Verify the Machine Identity's OIDC Auth settings match [Production §4A](./production.md#a-infisical-setup-one-time):
  - Issuer: `https://token.actions.githubusercontent.com`
  - Audience: `https://github.com/<your-github-owner>`
  - Subject: `repo:<owner>/<repo>:environment:production` (check `gh api repos/<owner>/<repo>/actions/oidc/customization/sub` for repos created after July 15, 2026)
  - Identity has read access to the `prod` environment and both `/backend` and `/frontend` folders.

### 4.3 GHCR Pull Denied During Manual Rollback

- **Symptom:** `docker compose -f compose.prod.yaml pull` fails with `denied` when rolling back manually on the VPS.
- **Root Cause:** GHCR packages are private and the VPS Docker session is logged out, or `<github-owner>` contains uppercase letters.
- **Fix:** Run `docker login ghcr.io` on the VPS with a PAT (`read:packages`) and ensure `GHCR_IMAGE_PREFIX=ghcr.io/<lowercase-owner>`.

### 4.4 Supabase Free-Tier Auto-Pause or Media 404s

- **Symptom:** API DB queries time out or uploaded media URLs fail after ~7 days of inactivity.
- **Root Cause:** Supabase Free tier auto-pauses inactive projects after 7 days.
- **Fix:** Unpause the project in Supabase Dashboard (or upgrade to Pro for always-on production traffic). Verify `DATABASE_URL` uses the Supabase Transaction Pooler (`:6543`) or Session Pooler (`:5432`) with `?sslmode=require`.

### 4.5 Local Development Troubleshooting

| Symptom | Likely Cause | Fix |
| --- | --- | --- |
| `401 Unauthorized` on `/create` publish or uploads | `CLERK_JWKS_URL` missing/wrong in `backend/.env`, or `CLERK_ISSUER` mismatch | Verify `CLERK_JWKS_URL` in `backend/.env` matches your Clerk dev instance and restart `make dev`. |
| `403 Forbidden` on `/admin` | Clerk user lacks `public_metadata.role = "admin"` or session token doesn't include `public_metadata` | Follow [Setup §2B](./setup.md#b-expose-the-role-claim-in-session-tokens-required-for-admin), then sign out and sign back in. |
| Changes in `backend/.env` have no effect | Running `go run ./cmd/server` directly instead of `make dev` / `make backend` | Use `make dev` or `make backend`, or run `set -a; source backend/.env; set +a` before `go run`. |
| Browser shows CORS error calling `:8080` | Frontend origin differs from `CORS_ALLOWED_ORIGINS` (e.g. `127.0.0.1` vs `localhost`) | Open `http://localhost:3000` or add your origin to `CORS_ALLOWED_ORIGINS`. |
| `failed to initialize Supabase Storage store: incomplete Supabase Storage configuration` | Only one of `SUPABASE_URL` or `SUPABASE_SECRET_KEY` is set | Set both `SUPABASE_URL` and `SUPABASE_SECRET_KEY`, or unset both to use local disk fallback. |
| `address already in use` on `:8080` or `:3000` | Another local process is bound to the port | Stop the conflicting process, or override `PORT` in `backend/.env` (and `NEXT_PUBLIC_BACKEND_URL` in `frontend/.env.local`). For `:3000`, run `cd web && bun run dev -- -p 3001` and update `CORS_ALLOWED_ORIGINS` + `NEXT_PUBLIC_SITE_URL`. |
| `DATABASE_URL is required` on startup | `DATABASE_URL` is unset or not a `postgres://` URL in `backend/.env` | Start local Postgres (`supabase start` or Docker `postgres:16`) and set `DATABASE_URL` in `backend/.env`. |
| Want a fresh local uploads directory | Stale local uploaded files | Stop the server and run `make clean-data`. |

---

## 5. Migration Guides

### 5A. DuckDNS → Real Custom Domain (Removing `/__clerk` Proxy)

Migrating to a domain hosted on a full DNS provider (e.g. Cloudflare, Porkbun, Namecheap, Route 53) lets you drop the Caddy `/__clerk` proxy, enable Clerk's native DNS CNAMEs (including DKIM/SPF/DMARC email delivery), and simplify `/opt/infra/Caddyfile`.

**Step-by-step cutover (target domain: `postcard.example.com`, Clerk primary domain: `example.com`):**

1. **DNS records (at your DNS provider):**
   - Point `postcard.example.com` (`A` record) to your VPS public IPv4. *(If using Cloudflare, keep this **DNS only / grey cloud** so Caddy Let's Encrypt ACME and `TRUSTED_PROXIES` work without proxy interference; if you later enable Cloudflare orange cloud, set Cloudflare SSL mode to **Full (strict)** and add Cloudflare IP ranges to `TRUSTED_PROXIES`.)*
   - In **Clerk Dashboard (Production) → Configure → Domains**, change your domain to `example.com` and disable proxy mode (use **DNS records**).
   - Add all exact DNS records Clerk provides:
     - `CNAME` `clerk` → `frontend-api.clerk.services` *(exact target from Clerk Dashboard)*
     - `CNAME` `accounts` → `accounts.clerk.services` *(exact target from Clerk Dashboard)*
     - `CNAME` `clkmail`, `clk._domainkey`, `clk2._domainkey` → exact `*.clerk.services` targets from Clerk
     - `TXT` `_dmarc` → `v=DMARC1; p=none;` *(keep existing DMARC if you already have one)*
   - **Cloudflare rule:** Set **all** Clerk `CNAME` records to **DNS only (grey cloud)** — never Proxied (orange cloud).
   - Run **Verify** in Clerk Dashboard until all DNS records pass.

2. **Google OAuth (and any other SSO providers):**
   - In Google Cloud Console → **Credentials → OAuth 2.0 Web Client**:
     - Add Authorized redirect URI: `https://clerk.example.com/v1/oauth_callback`
     - Add Authorized JavaScript origin: `https://postcard.example.com`
   - *(Keep the old DuckDNS redirect URI until cutover is verified, then remove it.)*

3. **Update `/opt/infra/Caddyfile` on the VPS:**
   - Replace the DuckDNS site block(s) with `postcard.example.com { ... }` (keeping `/healthz`, `/api/*`, and catch-all `service-postcard-frontend:3000`).
   - Remove the `handle_path /__clerk*` block and the separate `<your_name>.duckdns.org` block.
   - You can also remove `CLERK_SECRET_KEY` from `/opt/infra/.env` once `/__clerk*` is gone.
   - Validate and reload:
     ```bash
     docker exec edge-caddy caddy validate --config /etc/caddy/Caddyfile
     docker exec edge-caddy caddy reload --config /etc/caddy/Caddyfile
     ```

4. **Update Infisical `prod` secrets:**
   - **`/web`:**
     - `NEXT_PUBLIC_SITE_URL=https://postcard.example.com`
     - **Verify/update `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`:** Clerk `pk_live_...` keys base64-encode the Frontend API host — copy the updated `pk_live_...` key from Clerk Dashboard if your Frontend API domain changed to `clerk.example.com`.
     - **Delete** `NEXT_PUBLIC_CLERK_PROXY_URL`
   - **`/api`:**
     - `CORS_ALLOWED_ORIGINS=https://postcard.example.com`
     - `CLERK_AUTHORIZED_PARTIES=https://postcard.example.com`
     - `CLERK_ISSUER=https://clerk.example.com`
     - `CLERK_JWKS_URL=https://clerk.example.com/.well-known/jwks.json`

5. **Rebuild & deploy (required because `NEXT_PUBLIC_*` is baked into `web` at build time):**
   - Trigger **GitHub Actions → Build & Deploy to VPS → Run workflow**.
   - Verify: `https://postcard.example.com/healthz`, sign in with Google, create a postcard, and confirm share links use `https://postcard.example.com/p/...`.

---

### 5B. VPS → New VPS Migration

Because PostgreSQL and media storage live externally in **Supabase** and images live in **GHCR**, the VPS is stateless (only `/opt/infra` Caddy config + Let's Encrypt certs live on disk).

1. **Bootstrap the new VPS** following [Production §3](./production.md#3-one-time-vps-bootstrap-debian-132-lighthouse) (2 GB swap, Docker, admin user, `bootstrap.sh`/`add-service.sh`, Tailscale with `--ssh --advertise-tags=tag:vps`, firewall `80`/`443` only, `/opt/infra` via `setup-clerk-proxy.sh` or custom-domain `Caddyfile`).
2. **Update the GitHub `production` environment variable:**
   - Set `VPS_HOST` to the new VPS's Tailscale name or `100.x.y.z`. On the new VPS run `service-template/vps/bootstrap.sh` and `add-service.sh service-postcard` (see [`deploy-access.md`](../../service-template/docs/deploy-access.md)). No keys to move.
3. **Run `Build & Deploy to VPS`** — this deploys `compose.prod.yaml`, `.env.backend`, and `.env.frontend` to the new VPS.
4. **Switch DNS:** Update DuckDNS (or your custom domain `A` record) to the new VPS public IPv4.
5. **Verify** `/healthz`, `/api/v1/catalog`, TLS certificate issuance, and sign-in, then decommission the old VPS and remove it from Tailscale Admin.

---

### 5C. Docker Compose → `k3s` / Kubernetes Migration

Both container images (`ghcr.io/<owner>/service-postcard-backend` and `ghcr.io/<owner>/service-postcard-frontend`) are already stateless, read-only, non-root, and `k3s`-ready.

#### Resource Sizing Warning (Current 2 vCPU / 2 GB RAM VPS)

Before installing `k3s` on the existing **2 vCPU / 2 GB RAM** Lighthouse VPS, budget memory carefully:

| Component | Typical RAM Usage | Notes |
| --- | --- | --- |
| Debian OS + containerd | ~250–350 MB | Base system |
| `k3s` server + CoreDNS + Traefik + metrics-server | ~550–750 MB | Control plane overhead |
| `service-postcard-backend` (Go distroless) | ~30–80 MB | Limit `256Mi` |
| `service-postcard-frontend` (Next 15 + Bun) | ~150–350 MB | Limit `512Mi` |
| **Total** | **~1.0–1.5 GB** | Tight headroom on 2 GB RAM (relies on 2 GB swap during rollouts/image pulls) |

- **2 GB RAM VPS:** Viable only for a single lightweight app with `--disable=servicelb` and tight pod limits; rolling updates (`maxSurge: 1`) can briefly spike memory into swap.
- **4 GB RAM VPS (Recommended for `k3s`):** Comfortable headroom for `k3s` + cert-manager + multi-app rolling updates without swap thrashing.

#### Component Mapping (Compose → `k3s`)

| Current Compose Setup | `k3s` Equivalent |
| --- | --- |
| `/opt/infra` (`edge-caddy`) | `k3s` bundled **Traefik `Ingress`** (or `IngressRoute`) + **cert-manager** (Let's Encrypt) |
| Caddy `handle /healthz` + `/api/*` → `service-postcard-backend:8080` | `Ingress` path rules `/healthz` and `/api` → `Service/service-postcard-backend:8080` |
| Caddy catch-all `/` → `service-postcard-frontend:3000` | `Ingress` path `/` → `Service/service-postcard-frontend:3000` |
| Caddy `handle_path /__clerk*` (DuckDNS only) | Prefer migrating to a custom domain first ([§5A](#5a-duckdns--real-custom-domain-removing-__clerk-proxy)) so Traefik doesn't need custom Clerk proxy headers; otherwise use Traefik `Middleware` (`StripPrefix` + `Headers`) |
| `.env.backend` + `.env.frontend` (synced by `deploy.yml`) | Two K8s Secrets (`service-postcard-backend-secret`, `service-postcard-frontend-secret`) via **Infisical Kubernetes Operator** or CI `kubectl apply` |
| `internal` Docker network (`BACKEND_URL=http://backend:8080`) | ClusterIP DNS (`BACKEND_URL=http://service-postcard-backend.<namespace>.svc.cluster.local:8080`) |
| `TRUSTED_PROXIES=172.16.0.0/12` | Pod/Service CIDR of `k3s` (default `10.42.0.0/16` for pods — verify with `kubectl cluster-info dump \| grep cluster-cidr`) |
| Compose `healthcheck` | `livenessProbe` / `readinessProbe` (`HTTP GET /healthz` on API `:8080`, `HTTP GET /` on Web `:3000`) |
| `deploy/compose.prod.yaml` security flags | Pod `securityContext`: `readOnlyRootFilesystem: true`, `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`, `emptyDir` mounted at `/tmp` |
