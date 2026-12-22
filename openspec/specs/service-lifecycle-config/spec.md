# service-lifecycle-config Specification

## Purpose

Defines structured YAML-plus-environment configuration management, ordered graceful shutdown orchestration, separate public liveness and internal readiness probes, and CI/CD deployment readiness verification.

## Requirements

### Requirement: Structured YAML configuration with environment overrides
The backend service SHALL load non-secret defaults from a YAML configuration file (`conf.yaml`) resolved via `CONFIG_PATH` (or local `etc/` directory when running from source), load optional local `.env` files without overwriting existing process environment variables, and allow environment variables to override any setting while preserving existing production environment variable names (`APP_ENV`, `PORT`, `DATABASE_URL`, `CORS_ALLOWED_ORIGINS`, `TRUSTED_PROXIES`, `SUPABASE_*`, `CLERK_*`, `UPLOAD_RATE_LIMIT_PER_MIN`, `RSVP_RATE_LIMIT_PER_MIN`).

#### Scenario: Container startup with CONFIG_PATH and Infisical env file
- **WHEN** the container starts in production with `CONFIG_PATH=/app/etc` and secrets supplied via `.env.backend`
- **THEN** the service loads defaults from `/app/etc/conf.yaml`, applies all existing environment variable overrides, and passes production config validation

#### Scenario: Missing required production settings fail fast
- **WHEN** `APP_ENV=production` and required settings (such as `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CLERK_JWKS_URL`, `CLERK_ISSUER`, or valid non-localhost `CORS_ALLOWED_ORIGINS`) are missing
- **THEN** the service logs a clear validation error and exits with a non-zero status before listening

### Requirement: Ordered graceful shutdown
The backend service SHALL coordinate startup and shutdown of all runtime components via a unified lifecycle runner so that upon `SIGINT`, `SIGTERM`, or an unexpected component failure, shutdown executes in strict phases within the configured shutdown timeout: (1) mark readiness as draining, (2) drain in-flight HTTP requests, (3) close the database connection pool, and (4) flush telemetry exporters last.

#### Scenario: Graceful shutdown on SIGTERM with in-flight request
- **WHEN** the running service receives `SIGTERM` while an HTTP request is mid-flight
- **THEN** `/readyz` immediately begins returning `503`, the HTTP server stops accepting new connections and waits for the in-flight request to finish, then the database pool closes, and finally OTel tracer and logger providers flush buffered telemetry

### Requirement: Separate public liveness and internal readiness probes
The backend service SHALL expose `GET /healthz` as a lightweight liveness probe with no external I/O and `GET /readyz` as an internal readiness probe that verifies database connectivity and non-draining state.

#### Scenario: Liveness probe succeeds without database dependency
- **WHEN** a client or reverse proxy requests `GET /healthz` while the process is alive
- **THEN** the backend returns `200 OK` with `data.status` equal to `"ok"` without executing a database query

#### Scenario: Readiness probe succeeds when database is reachable
- **WHEN** the container healthcheck requests `GET /readyz` while the server is running and Postgres responds to a ping
- **THEN** the backend returns `200 OK` with `data.status` equal to `"ready"`

#### Scenario: Readiness probe fails during shutdown or database outage
- **WHEN** `GET /readyz` is requested while the server is draining or the database ping fails
- **THEN** the backend returns `503 Service Unavailable` with a standardized error envelope

### Requirement: Container healthcheck and CI/CD readiness verification
The container healthcheck binary flag (`-healthcheck`) SHALL probe the internal `/readyz` endpoint, and the VPS deployment workflow SHALL verify that the `service-postcard-backend` container reaches Docker `healthy` status (backed by `/readyz`) on the VPS in addition to public HTTPS smoke checks against `/healthz` and `/api/v1/catalog`, without exposing `/readyz` publicly through Caddy.

#### Scenario: Deployment workflow verifies internal readiness and public liveness
- **WHEN** `.github/workflows/deploy.yml` deploys updated containers to the VPS
- **THEN** the deployment waits for `service-postcard-backend` to report Docker `healthy` status via internal `/readyz` before succeeding, and verifies public HTTPS `/healthz` and `/api/v1/catalog` return valid enveloped responses
