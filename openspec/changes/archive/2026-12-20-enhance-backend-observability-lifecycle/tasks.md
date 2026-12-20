# Tasks

## 1. Dependencies & Structured Configuration (`viper` + `conf.yaml`)

- [x] 1.1 Add `viper`, `godotenv`, and OpenTelemetry (`otel`, `sdk`, `sdk/log`, `otlptracegrpc`, `otlploggrpc`, `otelhttp`, `otelslog`) to `api/go.mod` and verify `cd api && go mod tidy` succeeds cleanly
- [x] 1.2 Create `api/etc/conf.yaml` with non-secret defaults (`app`, `server`, `grace`, `log`, `log.audit`, `otel`, `rate_limit`) and verify YAML parses cleanly
- [x] 1.3 Implement `api/internal/config/config.go` (`InitConfig`, `CONFIG_PATH` / source-root fallback, `godotenv`, backward-compatible Infisical env bindings, and `ValidateProduction()`) with unit tests in `api/internal/config/config_test.go` covering defaults, env overrides, and production validation; verify `cd api && go test ./internal/config/...` passes

## 2. Ordered Lifecycle (`grace`) & Local-First Telemetry (`otel` + `slog`)

- [x] 2.1 Implement `api/internal/grace/grace.go` supporting `Server` registration and ordered phased shutdown (draining hook -> HTTP drain -> DB close -> telemetry flush) with unit tests in `api/internal/grace/grace_test.go` verifying shutdown ordering and timeout handling; verify `cd api && go test ./internal/grace/...` passes
- [x] 2.2 Implement `api/internal/telemetry/tracer.go` (local-first SDK `TracerProvider` with W3C propagators, optional `otlptracegrpc` when `otel.enabled` is true, and `grace.Server` wrapper) with unit tests verifying valid local `trace_id` generation when OTLP is disabled; verify `cd api && go test ./internal/telemetry/...` passes
- [x] 2.3 Implement `api/internal/telemetry/log.go` (`slog` JSON to `stdout` with `traceHandler` injecting `trace_id`/`span_id`, dynamic `LevelVar`, optional `otelslog` + `otlploggrpc` fanout when `log.otel.enabled` is true, and `grace.Server` wrapper) with unit tests verifying trace-correlated JSON output and level behavior; verify `cd api && go test ./internal/telemetry/...` passes

## 3. Standardized `snake_case` Response Envelope, Probes & Audit Middleware

- [x] 3.1 Implement `api/internal/http/envelope.go` (`Envelope{trace_id, timestamp, message, data}`, `writeJSON`, `writeError`, `X-Trace-Id` header) and update all JSON handlers in `api/internal/http/` to use it while keeping `204 No Content` and `/media/{path...}` raw; verify `cd api && go test ./internal/http/...` compiles
- [x] 3.2 Implement `api/internal/http/middleware.go` with `otelhttp` (`r.Pattern` span naming), panic recovery (logs stack + `trace_id`, returns `500` envelope), CORS (`Access-Control-Expose-Headers: X-Trace-Id`), and level-aware HTTP audit logging (`event: "http.audit"`, bounded body capture, binary/multipart omission, probe noise suppression, unredacted at `DEBUG`, redacted headers & JSON keys at `INFO+`)
- [x] 3.3 Implement `GET /healthz` (public liveness, no DB I/O) and `GET /readyz` (internal readiness checking non-draining state + `store.PingContext`), and add/update tests in `api/internal/http/` covering envelope structure, `X-Trace-Id`, panic recovery, redaction at `INFO` vs `DEBUG`, binary omission, `/healthz`, and `/readyz`; verify `cd api && go test ./internal/http/...` passes

## 4. End-to-End Child Spans (DB, Image Sanitization, Outbound HTTP)

- [x] 4.1 Instrument `api/internal/media/storage.go` (`otelhttp.NewTransport` on `SupabaseStore` HTTP client) and `api/internal/media/sanitize.go` (child span `media.SanitizeImage`), and verify `cd api && go test ./internal/media/...` passes
- [x] 4.2 Instrument `api/internal/http/auth.go` (`otelhttp.NewTransport` on `JWKSVerifier` HTTP client) and `api/internal/store/` (`PingContext` + child spans on Postgres operations), and verify `cd api && go test ./internal/store/... ./internal/http/...` passes

## 5. Server Wiring, Dockerfile & CI/CD Deployment Verification

- [x] 5.1 Wire `internal/config`, `internal/telemetry`, `internal/grace`, and `-healthcheck` (probing `/readyz` with optional `-probe=live|ready`) in `api/cmd/server/main.go`, update `api/cmd/server/main_test.go`, and verify `cd api && go test ./...` passes
- [x] 5.2 Update `api/Dockerfile` to copy `etc/conf.yaml` to `/app/etc/conf.yaml` and set `ENV CONFIG_PATH=/app/etc`, and update `api/.env.example` / `docs/production.md` for new optional config env vars; verify `docker build -f api/Dockerfile api` succeeds (if Docker is available locally)
- [x] 5.3 Update `.github/workflows/deploy.yml` to verify `postcard-api` container Docker `healthy` status (internal `/readyz`) on the VPS after `docker compose up -d` and update the public `/healthz` smoke check for the `snake_case` envelope

## 6. Frontend & Catalog CLI Envelope Updates

- [x] 6.1 Update `web/src/lib/api.ts` (`parseResponse` unwrapping `data` and attaching `trace_id` to `ApiError`) and `web/src/lib/api.test.ts`; verify `cd web && bun test` and `bun run build` pass
- [x] 6.2 Update `catalog/scripts/push-bundle.ts` and `catalog/scripts/push-bundle.test.ts` to unwrap the standardized `snake_case` envelope and surface `message`/`trace_id` on errors; verify `bun test catalog/scripts/push-bundle.test.ts` passes

## 7. Final Integration Verification

- [x] 7.1 Run full test suites (`cd api && go test -race ./...`, `cd web && bun test`, `bun test catalog/scripts/push-bundle.test.ts`) and validate the OpenSpec change with `openspec validate "enhance-backend-observability-lifecycle"`
