# syntax=docker/dockerfile:1.7

# ==========================================
# Stage 1: Install dependencies with latest Bun 1.x
# ==========================================
FROM oven/bun:1-alpine AS deps

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# ==========================================
# Stage 2: Build Next.js standalone bundle
# ==========================================
FROM oven/bun:1-alpine AS builder

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Ensure public/ exists even when the repo has no static public assets yet
RUN mkdir -p /app/public

# Build-time public configuration (defaults to hostname-agnostic same-origin mode)
ARG NEXT_PUBLIC_BACKEND_URL=same-origin
ARG SITE_URL=http://localhost:3000
ARG NEXT_PUBLIC_SITE_URL=${SITE_URL}
ARG NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_CLERK_PROXY_URL
ARG NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
ARG NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up

ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_BACKEND_URL=${NEXT_PUBLIC_BACKEND_URL} \
    NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL} \
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=${NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY} \
    NEXT_PUBLIC_CLERK_PROXY_URL=${NEXT_PUBLIC_CLERK_PROXY_URL} \
    NEXT_PUBLIC_CLERK_SIGN_IN_URL=${NEXT_PUBLIC_CLERK_SIGN_IN_URL} \
    NEXT_PUBLIC_CLERK_SIGN_UP_URL=${NEXT_PUBLIC_CLERK_SIGN_UP_URL}

RUN bun run build

# ==========================================
# Stage 3: Minimal non-root distroless Bun runtime (~80-110 MB)
# Fallback (if a Node-specific runtime edge case ever appears):
#   FROM gcr.io/distroless/nodejs22-debian12:nonroot AS runner
#   (and change ENTRYPOINT/CMD to ["server.js"])
# ==========================================
FROM oven/bun:1-distroless AS runner

WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME="0.0.0.0"

COPY --from=builder --chown=65532:65532 /app/public ./public
COPY --from=builder --chown=65532:65532 /app/.next/standalone ./
COPY --from=builder --chown=65532:65532 /app/.next/static ./.next/static

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD ["/usr/local/bin/bun", "-e", "fetch('http://127.0.0.1:3000/').then(r => process.exit(r.status < 500 ? 0 : 1)).catch(() => process.exit(1))"]

USER 65532:65532
ENTRYPOINT ["/usr/local/bin/bun"]
CMD ["server.js"]
