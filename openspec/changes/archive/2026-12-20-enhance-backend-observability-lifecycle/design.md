# Design

## Context

See [proposal.md](proposal.md) for motivation. Currently `api/cmd/server/main.go` wires raw `os.Getenv`, manual `os.Signal` shutdown, and plain `slog.NewJSONHandler(os.Stdout)` with no OpenTelemetry tracing, no request/response audit middleware, no panic recovery, and a single `/healthz` endpoint. The API runs in a `read_only: true`, `256m` memory-limited distroless container on a VPS via Docker Compose behind Caddy, receiving runtime secrets from Infisical (`.env.api`).

This design adapts proven patterns from `go-service-k8s` (`grace`, `otel`, `otelslog`, `viper` + `conf.yaml`, typed response envelope) and hardens them for `service-postcard`'s production constraints.

## Goals / Non-Goals

**Goals:**
- Generate real W3C `trace_id` / `span_id` locally with zero network overhead when OTLP export is off, and flip on OTLP gRPC export purely via config/env when a collector is deployed.
- Emit Fluent Bit-ready single-line JSON audit logs to `stdout` with level-aware redaction (unredacted at `DEBUG`, redacted at `INFO+`) and strict memory bounds for a `256m` container.
- Standardize all JSON responses into a `snake_case` envelope (`trace_id`, `timestamp`, `message`, `data`) across Go API, Next.js (`web/src/lib/api.ts`), and catalog CLI (`catalog/scripts/push-bundle.ts`).
- Prevent dropped in-flight requests or lost telemetry during shutdown via phased `grace` ordering and internal `/readyz` readiness checks.
- Adopt `viper` + `api/etc/conf.yaml` with zero breaking changes to existing Infisical `.env.api` variable names.

**Non-Goals:**
- Deploying or configuring a specific OTel collector or Fluent Bit daemon on the VPS (this change makes the service ready for them).
- Adding Prometheus `/metrics` scraping endpoints or OTel metrics SDK (can be added cleanly on top of `internal/telemetry` later).
- Exposing `/readyz` publicly through Caddy (remains internal-only for Docker `HEALTHCHECK` and CI/CD verification).

## Decisions

### 1. Local-first OpenTelemetry TracerProvider & Optional OTLP Fanout
- **Decision**: Always construct an `sdktrace.TracerProvider` with `resource.WithFromEnv()` and W3C `TraceContext` + `Baggage` propagators. Only attach `otlptracegrpc` (`WithBatcher`) when `otel.enabled` is `true`. Likewise, only initialize `otlploggrpc` + `otelslog` fanout when `log.otel.enabled` is `true`.
- **Rationale**: In `go-service-k8s`, `otlptracegrpc.New` and `otlploggrpc.New` are always created, which logs background gRPC retry errors when no collector runs on `localhost:4317`. Using an SDK `TracerProvider` with no exporter when disabled still generates valid W3C `trace_id`/`span_id` on every span (so logs and `trace_id` envelopes work identically locally and in prod) with zero network I/O.
- **Alternative considered**: Using the OTel no-op `TracerProvider` when disabled -> rejected because no-op produces empty `0000...` trace IDs, breaking local log correlation and audit `trace_id` responses.

### 2. Span Instrumentation Scope & Low-Cardinality Naming
- **Decision**:
  - Inbound HTTP: wrap `ServeMux` with `otelhttp.NewHandler` using a custom span name formatter that reads `r.Pattern` (populated by Go 1.22+ `ServeMux`, falling back to `r.Method` if unmatched) so parameterized routes produce `GET /api/v1/postcards/{slug}` instead of high-cardinality slugs.
  - Outbound HTTP: wrap the `http.Client.Transport` in `media.SupabaseStore` and `httpapi.JWKSVerifier` with `otelhttp.NewTransport(http.DefaultTransport)`.
  - CPU & DB spans: add a lightweight `otel.Tracer("service-postcard/media").Start(ctx, "media.SanitizeImage")` span around image decode/re-encode, and store-level spans (`otel.Tracer("service-postcard/store")`) around `internal/store` Postgres methods (recording `db.system=postgresql` and `db.operation.name`).
- **Rationale**: Covers every I/O and CPU bottleneck in `service-postcard` without pulling in heavy SQL driver wrappers or breaking `pgx/v5/stdlib` Supavisor compatibility.

### 3. Middleware Ordering & Level-Aware Audit Redaction
- **Decision**: Compose the HTTP handler stack from outermost to innermost as:
  `otelhttp` -> `panicRecovery` -> `securityAndCORS` -> `auditLogger` -> `ServeMux`.
- **Details**:
  - `panicRecovery` catches any panic, logs `slog.ErrorContext(ctx, "http panic recovered", ...)` with stack trace, and writes a `500` standardized envelope.
  - `securityAndCORS` sets `X-Content-Type-Options: nosniff`, `X-Trace-Id`, and `Access-Control-Expose-Headers: X-Trace-Id` alongside existing CORS headers.
  - `auditLogger`:
    - Skips `INFO` logging for `200 OK` on `/healthz` and `/readyz` (still logs on non-200 or when `DEBUG` is enabled).
    - Reads request body only for JSON/text `Content-Type` up to `log.audit.maxBodyBytes` (default `4096` bytes), restoring `r.Body` for the handler; wraps `http.ResponseWriter` to capture status, byte count, and up to `maxBodyBytes` of JSON/text responses. Binary/multipart payloads are never buffered and log `[OMITTED: <content-type>, <bytes>B]`.
    - When `levelVar.Level() <= slog.LevelDebug`, logs captured JSON bodies unredacted. When `levelVar.Level() > slog.LevelDebug` (`INFO+`), masks sensitive headers (`Authorization`, `Cookie`, `Set-Cookie`, `X-Host-Token`, `X-Api-Key`) and recursively masks configured JSON keys (`hostToken`, `host_token`, `token`, `secret`, `password`, `apiKey`, `api_key`, plus any extra keys configured in `log.audit.redactFields`) with `"[REDACTED]"`.
    - Emits one JSON record to `stdout` (`event: "http.audit"`) so Fluent Bit can parse and route audit records cleanly.
- **Alternative considered**: Logging bodies on every child span -> rejected because DB/storage payloads include raw image bytes and duplicate PII; logging bounded req/res on the root HTTP audit record while child spans carry timing and operation metadata gives full visibility within the `256m` RAM budget.

### 4. Standardized `snake_case` Response Envelope
- **Decision**: Centralize JSON response writing in `internal/http/envelope.go`:
  ```go
  type Envelope struct {
      TraceID   string `json:"trace_id"`
      Timestamp string `json:"timestamp"`
      Message   string `json:"message"`
      Data      any    `json:"data,omitempty"`
  }
  ```
  `writeJSON(w, r, status, data)` sets `X-Trace-Id` and writes `Envelope{TraceID, Timestamp, Message: "success", Data: data}`. `writeError(w, r, status, msg)` writes `Envelope{TraceID, Timestamp, Message: msg}`.
- **Client updates**:
  - `web/src/lib/api.ts`: update `parseResponse<T>` to unwrap `parsed.data` on 2xx and read `parsed.message` + `parsed.trace_id` into `ApiError(status, message, traceId)`.
  - `catalog/scripts/push-bundle.ts`: update its HTTP helper to unwrap `data` and surface `message`/`trace_id` on errors.
- **Alternative considered**: Adopting `go-service-k8s`'s generic `lib.Wrap[Req, Res]` for every handler -> rejected because `service-postcard` has multipart upload handlers, static media streaming, and custom status codes (`201`, `204`, `429`) that are simpler and safer to keep as standard `http.HandlerFunc`s calling `writeJSON`/`writeError`.

### 5. Ordered Phased Shutdown in `internal/grace`
- **Decision**: Extend `go-service-k8s`'s `grace.Server` (`Name()`, `Start() error`, `Shutdown(ctx) error`) with **ordered shutdown** (reverse registration order or explicit phases) rather than parallel `sync.WaitGroup` shutdown:
  1. Trigger draining callback (`readyFlag.Store(false)`) so `/readyz` immediately returns `503`.
  2. Shut down HTTP server (drains in-flight requests).
  3. Close Postgres pool (`store.Close()`).
  4. Flush OTel `TracerProvider` and `LoggerProvider` last.
- **Rationale**: Parallel shutdown risks closing the DB pool or OTel exporter while an in-flight HTTP request is still executing. Sequential phased shutdown within the shared `shutdownTimeout` (default `10s`) guarantees zero dropped writes and zero lost final spans/logs.

### 6. `viper` + `api/etc/conf.yaml` with Backward-Compatible Env Bindings
- **Decision**: Add `api/etc/conf.yaml` with clean nested defaults (`app`, `server`, `grace`, `log`, `otel`, `database`, `cors`, `rate_limit`, `supabase`, `clerk`). In `internal/config/config.go`:
  - Load optional `.env` from repo/api root via `godotenv.Load` (never overwrites existing env vars).
  - Resolve `conf.yaml` via `CONFIG_PATH` env var (set to `/app/etc` in `api/Dockerfile`), falling back to source-relative `api/etc` for local `go run`/`go test`.
  - Explicitly bind existing flat env vars (`APP_ENV`, `PORT`, `DATABASE_URL`, `CORS_ALLOWED_ORIGINS`, `TRUSTED_PROXIES`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET`, `SUPABASE_PUBLIC_BASE_URL`, `LOCAL_MEDIA_DIR`, `LOCAL_MEDIA_BASE_URL`, `CLERK_JWKS_URL`, `CLERK_ISSUER`, `CLERK_AUTHORIZED_PARTIES`, `UPLOAD_RATE_LIMIT_PER_MIN`, `RSVP_RATE_LIMIT_PER_MIN`, `LOG_LEVEL`, `OTEL_ENABLED`, `OTEL_LOG_ENABLED`) alongside nested `viper` keys.
  - Keep `ValidateProduction()` on the loaded `Config` struct.
- **Rationale**: Zero Infisical secret renames needed during deployment, works identically in local dev and in the `read_only: true` distroless container.

### 7. Probes & Deployment CI Verification
- **Decision**:
  - `GET /healthz` -> `200 OK` with `data: {"status":"ok"}` (no DB ping; public via Caddy).
  - `GET /readyz` -> `200 OK` with `data: {"status":"ready"}` when `!draining && store.Ping(ctx) == nil`; otherwise `503 Service Unavailable`. Not exposed in Caddy.
  - `/app/server -healthcheck` probes `http://127.0.0.1:<port>/readyz` (with `-probe=live|ready` optional flag defaulting to `ready`).
  - `.github/workflows/deploy.yml`: inside the SSH deploy step after `docker compose up -d`, poll `docker inspect --format='{{.State.Health.Status}}' postcard-api` until `healthy` (failing fast with container logs if `unhealthy` or timed out); then run the existing public HTTPS smoke checks against `${PUBLIC_URL}/healthz` and `${PUBLIC_URL}/api/v1/catalog`.

## Risks / Trade-offs

- **[Breaking API envelope requires synchronized BE + FE deploy]** → Deploy API and Web together in `.github/workflows/deploy.yml` (already atomic per workflow run) and update both `web/src/lib/api.ts` and `catalog/scripts/push-bundle.ts` in the same change.
- **[Audit body buffering could increase memory under concurrent load in 256m container]** → Strictly cap captured request/response buffers at `4 KB` (`log.audit.maxBodyBytes`) and bypass capture entirely for binary/multipart content types.
- **[Unredacted DEBUG logs could leak secrets if accidentally enabled in production]** → Default `log.level` to `info` in `conf.yaml`; log a startup `WARN` if `APP_ENV=production` and `log.level=debug`.
- **[`viper` adds transitive dependencies to a previously minimal `go.mod`]** → Acceptable trade-off for structured YAML + env config requested; static binary remains small (~20-25 MB) in distroless.

## Migration Plan

1. Implement backend config, grace, telemetry, envelope, middleware, probes, and spans with full Go unit tests.
2. Update `web/src/lib/api.ts`, `web/src/lib/api.test.ts`, `catalog/scripts/push-bundle.ts`, and `catalog/scripts/push-bundle.test.ts`.
3. Update `api/Dockerfile` (copy `etc/` + `ENV CONFIG_PATH=/app/etc`) and `.github/workflows/deploy.yml` (VPS container readiness wait + enveloped `/healthz` smoke check).
4. Verify `go test ./...`, `bun test`, and Docker build locally before deploying; rollback is a standard re-deploy of the previous GHCR image tag.
