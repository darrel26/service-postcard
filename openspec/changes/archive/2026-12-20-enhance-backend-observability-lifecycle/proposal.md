# Proposal

## Why

The Go backend (`api/`) currently lacks distributed tracing, request/response audit logging, panic recovery, dependency-aware readiness probing, unified lifecycle shutdown, and structured configuration. As `service-postcard` moves into production on a VPS, debugging latency across Postgres, image sanitization, Supabase Storage, and Clerk JWKS—or auditing API calls via downstream log processors like Fluent Bit—requires consistent `trace_id` correlation across backend logs, traces, and frontend errors.

## What Changes

- **BREAKING**: Standardize all JSON HTTP responses from the Go API into a uniform `snake_case` envelope (`trace_id`, `timestamp`, `message`, `data`) and echo `X-Trace-Id` on every response. Update `web/src/lib/api.ts` and `catalog/scripts/push-bundle.ts` to unwrap the envelope and expose `trace_id` on `ApiError`.
- Add local-first OpenTelemetry tracing (`otelhttp` with low-cardinality `r.Pattern` span names, outbound `otelhttp` transports for Supabase Storage and Clerk JWKS, custom span for `media.SanitizeImage`, and store-level Postgres query spans) that generates W3C `trace_id`/`span_id` locally with zero network overhead when OTLP export is disabled, and exports over OTLP gRPC when enabled.
- Add structured JSON logging to `stdout` (Fluent Bit compatible) with `trace_id`/`span_id` correlation, optional `otelslog` OTLP fanout, and HTTP audit logging middleware that captures bounded request/response payloads—unredacted at `DEBUG` level and redacting sensitive headers and JSON fields at `INFO` and above while always omitting binary/multipart streams.
- Add panic recovery middleware that logs stack traces with `trace_id` and returns a standardized `500` JSON envelope instead of crashing or dropping connections.
- Introduce an ordered graceful shutdown coordinator (`internal/grace`) that transitions readiness to draining, drains in-flight HTTP requests, closes the Postgres pool, and flushes OTel tracer/logger providers last.
- Split liveness (`GET /healthz`, public, no external I/O) and readiness (`GET /readyz`, internal-only, checks DB ping and drain state), point the container `-healthcheck` probe at `/readyz`, and update `.github/workflows/deploy.yml` to verify internal container readiness on the VPS alongside public `/healthz` smoke checks.
- Migrate runtime configuration to `viper` + `api/etc/conf.yaml` (bundled into `/app/etc/conf.yaml` in the distroless image) with `godotenv` for local `.env` loading, full backward-compatible bindings for existing Infisical `.env.api` environment variables, and preserved production config validation.

## Capabilities

### New Capabilities

- `backend-observability`: Local-first OpenTelemetry distributed tracing across HTTP, DB, media sanitization, and outbound HTTP calls, paired with Fluent Bit-ready structured JSON audit logging and level-aware payload redaction.
- `api-response-contract`: Standardized `snake_case` JSON response envelope (`trace_id`, `timestamp`, `message`, `data`), `X-Trace-Id` header propagation, panic recovery error responses, and client-side unwrapping.
- `service-lifecycle-config`: `viper` + `conf.yaml` configuration management with env bindings, ordered graceful shutdown (`grace`), public liveness (`/healthz`) and internal readiness (`/readyz`) probes, and CI/CD readiness verification.

### Modified Capabilities

<!-- None: existing domain specs do not define transport envelope, telemetry, or runtime lifecycle requirements. -->

## Impact

- **Backend (`api/`)**:
  - New packages: `internal/config`, `internal/grace`, `internal/telemetry`; new `etc/conf.yaml`.
  - Updated packages: `cmd/server/main.go`, `internal/http/*`, `internal/media/*`, `internal/store/*`, `api/Dockerfile`, `api/go.mod`.
  - New Go dependencies: `github.com/spf13/viper`, `github.com/joho/godotenv`, `go.opentelemetry.io/otel` (+ `sdk`, `sdk/log`, `exporters/otlp/otlptrace/otlptracegrpc`, `exporters/otlp/otlplog/otlploggrpc`, `contrib/instrumentation/net/http/otelhttp`, `contrib/bridges/otelslog`).
- **Frontend (`web/`)**:
  - `web/src/lib/api.ts` and `web/src/lib/api.test.ts` updated to unwrap `{ trace_id, timestamp, message, data }` and attach `traceId` to `ApiError`.
- **Catalog CLI (`catalog/`)**:
  - `catalog/scripts/push-bundle.ts` and `catalog/scripts/push-bundle.test.ts` updated to unwrap the standardized envelope.
- **Deployment & CI/CD (`deploy/`, `.github/workflows/`)**:
  - `api/Dockerfile` copies `etc/conf.yaml` and sets `CONFIG_PATH=/app/etc`.
  - `.github/workflows/deploy.yml` verifies internal container readiness (`/readyz` via Docker health status) on the VPS and updates the `/healthz` smoke check for the envelope format.
