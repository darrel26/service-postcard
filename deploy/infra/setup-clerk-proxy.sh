#!/usr/bin/env bash
# Sets up or updates /opt/infra (shared Caddy edge proxy) on the VPS
# to proxy Clerk Production Frontend API at /__clerk/* on DuckDNS (no CNAMEs needed).
#
# Usage (run on the VPS as `deploy` or `root`):
#   bash setup-clerk-proxy.sh
#
# Optional non-interactive env vars:
#   POSTCARD_DOMAIN=postcard.<your_name>.duckdns.org
#   CLERK_SECRET_KEY=sk_live_...
#   INFRA_DIR=/opt/infra

set -euo pipefail

INFRA_DIR="${INFRA_DIR:-/opt/infra}"
POSTCARD_DOMAIN="${POSTCARD_DOMAIN:-}"
CLERK_PROXY_DOMAIN="${CLERK_PROXY_DOMAIN:-}"
CLERK_SECRET_KEY="${CLERK_SECRET_KEY:-}"

if ! command -v docker >/dev/null 2>&1; then
  echo "Error: docker is not installed or not in PATH." >&2
  exit 1
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "Error: docker compose plugin is not available." >&2
  exit 1
fi

# 1. Prompt for app domain if not provided
if [ -z "$POSTCARD_DOMAIN" ]; then
  read -r -p "Enter your app DuckDNS hostname (e.g. postcard.myname.duckdns.org): " POSTCARD_DOMAIN
fi
POSTCARD_DOMAIN="${POSTCARD_DOMAIN#https://}"
POSTCARD_DOMAIN="${POSTCARD_DOMAIN#http://}"
POSTCARD_DOMAIN="${POSTCARD_DOMAIN%/}"

if [ -z "$POSTCARD_DOMAIN" ] || [[ ! "$POSTCARD_DOMAIN" =~ ^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$ ]]; then
  echo "Error: invalid hostname '${POSTCARD_DOMAIN}'." >&2
  exit 1
fi

# 2. Prompt for Clerk primary domain (defaults to root DuckDNS domain if 4+ labels, else same as app)
DEFAULT_CLERK_DOMAIN="$POSTCARD_DOMAIN"
if [[ "$POSTCARD_DOMAIN" =~ ^[^.]+\.([^.]+\.duckdns\.org)$ ]]; then
  DEFAULT_CLERK_DOMAIN="${BASH_REMATCH[1]}"
fi
if [ -z "$CLERK_PROXY_DOMAIN" ]; then
  read -r -p "Enter your Clerk Primary domain [${DEFAULT_CLERK_DOMAIN}]: " CLERK_PROXY_DOMAIN
  CLERK_PROXY_DOMAIN="${CLERK_PROXY_DOMAIN:-$DEFAULT_CLERK_DOMAIN}"
fi
CLERK_PROXY_DOMAIN="${CLERK_PROXY_DOMAIN#https://}"
CLERK_PROXY_DOMAIN="${CLERK_PROXY_DOMAIN#http://}"
CLERK_PROXY_DOMAIN="${CLERK_PROXY_DOMAIN%/}"

# 3. Reuse existing /opt/infra/.env if CLERK_SECRET_KEY not provided
if [ -z "$CLERK_SECRET_KEY" ] && [ -f "${INFRA_DIR}/.env" ]; then
  EXISTING_KEY="$(grep -E '^CLERK_SECRET_KEY=' "${INFRA_DIR}/.env" | head -n 1 | cut -d= -f2- || true)"
  if [[ "$EXISTING_KEY" =~ ^sk_(live|test)_ ]]; then
    echo "==> Reusing existing CLERK_SECRET_KEY from ${INFRA_DIR}/.env"
    CLERK_SECRET_KEY="$EXISTING_KEY"
  fi
fi

if [ -z "$CLERK_SECRET_KEY" ]; then
  read -r -s -p "Enter your Clerk Production Secret Key (sk_live_...): " CLERK_SECRET_KEY
  echo ""
fi

if [[ ! "$CLERK_SECRET_KEY" =~ ^sk_(live|test)_ ]]; then
  echo "Error: CLERK_SECRET_KEY must start with 'sk_live_' (or 'sk_test_')." >&2
  exit 1
fi

PROXY_URL="https://${CLERK_PROXY_DOMAIN}/__clerk"

echo ""
echo "==> Configuring ${INFRA_DIR} for ${POSTCARD_DOMAIN}..."
mkdir -p "$INFRA_DIR"
rm -f "${INFRA_DIR}/compose.yml"

# Bind Caddy to the primary non-Tailscale IPv4 so Tailscale Serve on tailscale0:443 doesn't conflict.
BIND_IP="${BIND_IP:-$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src") {print $(i+1); exit}}')}"
PORT_PREFIX=""
if [ -n "$BIND_IP" ]; then
  PORT_PREFIX="${BIND_IP}:"
  echo "==> Binding Caddy to ${BIND_IP}:80 and ${BIND_IP}:443"
fi

# Backup existing Caddyfile if present
if [ -f "${INFRA_DIR}/Caddyfile" ]; then
  BACKUP="${INFRA_DIR}/Caddyfile.bak.$(date +%Y%m%d%H%M%S)"
  cp "${INFRA_DIR}/Caddyfile" "$BACKUP"
  echo "==> Backed up existing Caddyfile to ${BACKUP}"
fi

# 3. Write /opt/infra/compose.yaml
cat > "${INFRA_DIR}/compose.yaml" <<EOF
# Shared edge reverse proxy (Ingress-equivalent for single-VPS multi-app hosting).
# Lives once on the VPS at /opt/infra/compose.yaml.

services:
  caddy:
    image: caddy:2.9-alpine
    container_name: edge-caddy
    restart: unless-stopped
    env_file:
      - path: .env
        required: false
    ports:
      - "${PORT_PREFIX}80:80"
      - "${PORT_PREFIX}443:443"
      - "${PORT_PREFIX}443:443/udp"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
      - caddy_config:/config
    networks:
      - edge
    cap_drop:
      - ALL
    cap_add:
      - NET_BIND_SERVICE
    security_opt:
      - no-new-privileges:true
    mem_limit: 128m
    cpus: 0.50
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"

networks:
  edge:
    external: true

volumes:
  caddy_data:
  caddy_config:
EOF

# 4. Write /opt/infra/Caddyfile
cat > "${INFRA_DIR}/Caddyfile" <<EOF
{
	# Optional: set your email for Let's Encrypt expiration notices
	# email you@example.com
}

${POSTCARD_DOMAIN} {
	encode zstd gzip

	header {
		Strict-Transport-Security "max-age=31536000; includeSubDomains"
		-Server
	}

	# Allow multipart uploads up to 25 MB (Go API enforces stricter per-type caps:
	# 5 MB images, 2 MB fonts, 15 MB audio).
	request_body {
		max_size 25MB
	}

	# Clerk Frontend API proxy — enables Clerk Production on DuckDNS without CNAME records.
	handle_path /__clerk* {
		reverse_proxy https://frontend-api.clerk.dev {
			header_up Host frontend-api.clerk.dev
			header_up Clerk-Proxy-Url ${PROXY_URL}
			header_up Clerk-Secret-Key {\$CLERK_SECRET_KEY}
		}
	}

	handle /healthz {
		reverse_proxy service-postcard-backend:8080
	}

	handle /api/* {
		reverse_proxy service-postcard-backend:8080
	}

	handle {
		reverse_proxy service-postcard-frontend:3000
	}
}
EOF

# If Clerk's Primary domain differs from the app subdomain (e.g. myname.duckdns.org vs postcard.myname.duckdns.org),
# also serve /__clerk* on the Clerk Primary domain so Clerk Dashboard's proxy check passes.
if [ "$CLERK_PROXY_DOMAIN" != "$POSTCARD_DOMAIN" ]; then
  cat >> "${INFRA_DIR}/Caddyfile" <<EOF

${CLERK_PROXY_DOMAIN} {
	handle_path /__clerk* {
		reverse_proxy https://frontend-api.clerk.dev {
			header_up Host frontend-api.clerk.dev
			header_up Clerk-Proxy-Url ${PROXY_URL}
			header_up Clerk-Secret-Key {\$CLERK_SECRET_KEY}
		}
	}
}
EOF
fi

# 5. Write /opt/infra/.env securely (600 permissions)
umask 077
printf 'CLERK_SECRET_KEY=%s\n' "$CLERK_SECRET_KEY" > "${INFRA_DIR}/.env"
chmod 600 "${INFRA_DIR}/.env"

# 6. Validate Caddyfile syntax before starting
echo "==> Validating Caddyfile..."
docker run --rm \
  -v "${INFRA_DIR}/Caddyfile:/etc/caddy/Caddyfile:ro" \
  -e CLERK_SECRET_KEY="sk_live_validate_placeholder" \
  caddy:2.9-alpine caddy validate --config /etc/caddy/Caddyfile

# 7. Ensure shared `edge` network exists and start/recreate Caddy
docker network inspect edge >/dev/null 2>&1 || docker network create edge
echo "==> Starting shared Caddy edge proxy..."
(cd "$INFRA_DIR" && docker compose up -d --force-recreate)

# 8. Smoke-check Clerk proxy endpoint over HTTPS
echo "==> Verifying ${PROXY_URL}/.well-known/jwks.json (waiting for TLS if first run)..."
OK=0
for i in $(seq 1 15); do
  if curl -fsS "${PROXY_URL}/.well-known/jwks.json" | grep -q '"keys"'; then
    OK=1
    break
  fi
  sleep 2
done

echo ""
if [ "$OK" -eq 1 ]; then
  echo "SUCCESS: Clerk proxy is live at ${PROXY_URL}"
else
  echo "WARNING: Could not verify ${PROXY_URL}/.well-known/jwks.json yet."
  echo "Check logs with: docker logs --tail 50 edge-caddy"
  echo "(Common causes: DuckDNS IP mismatch, firewall blocking 80/443, or Clerk Dashboard proxy URL not yet configured.)"
fi

cat <<EOF

Next steps:
1. Clerk Dashboard (Production) -> Configure -> Domains -> Frontend API -> Set proxy configuration:
     ${PROXY_URL}

2. Infisical (prod -> /web):
     NEXT_PUBLIC_SITE_URL=https://${POSTCARD_DOMAIN}
     NEXT_PUBLIC_CLERK_PROXY_URL=${PROXY_URL}
     NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_...
     CLERK_SECRET_KEY=<same key you entered>

3. Infisical (prod -> /api):
     CORS_ALLOWED_ORIGINS=https://${POSTCARD_DOMAIN}
     CLERK_AUTHORIZED_PARTIES=https://${POSTCARD_DOMAIN}
     CLERK_ISSUER=${PROXY_URL}
     CLERK_JWKS_URL=${PROXY_URL}/.well-known/jwks.json

4. Trigger GitHub Actions -> "Build & Deploy to VPS" (or push to master).
EOF
