# backend-observability Specification

## Purpose

Provides local-first distributed tracing across inbound HTTP, database, media processing, and outbound service calls, together with structured JSON audit logging designed for downstream log processors such as Fluent Bit.

## Requirements

### Requirement: Local-first distributed trace context generation
The backend service SHALL generate W3C trace context (`trace_id` and `span_id`) for every inbound HTTP request even when remote OTLP export is disabled, and SHALL honor incoming W3C `traceparent` and `baggage` headers when present.

#### Scenario: Request without incoming traceparent when OTLP export is disabled
- **WHEN** an HTTP client sends a request without a `traceparent` header while remote OTLP export is disabled
- **THEN** the backend generates a valid 32-character hex `trace_id` and 16-character hex `span_id`, attaches them to the request context, and performs no outbound OTLP network calls

#### Scenario: Request with incoming traceparent header
- **WHEN** an upstream caller sends a request with a valid W3C `traceparent` header
- **THEN** the backend continues that trace using the incoming `trace_id` as parent for its root HTTP span

### Requirement: Toggleable OTLP telemetry export
The backend service SHALL export traces over OTLP gRPC only when OTLP tracing export is explicitly enabled, and SHALL export structured logs over OTLP gRPC only when OTLP log export is explicitly enabled, reading endpoint and TLS settings from standard `OTEL_EXPORTER_OTLP_*` environment variables.

#### Scenario: OTLP disabled in local or default deployment
- **WHEN** the service starts with OTLP trace and log export disabled
- **THEN** the service starts cleanly without attempting gRPC connections or emitting exporter connection errors

#### Scenario: OTLP enabled with collector endpoint
- **WHEN** the service starts with OTLP export enabled and a collector endpoint configured
- **THEN** spans and/or logs are batched and exported to the configured OTLP endpoint and flushed on graceful shutdown

### Requirement: Low-cardinality end-to-end span instrumentation
The backend service SHALL record low-cardinality root HTTP spans using the matched route pattern (rather than raw URL paths containing dynamic slugs or IDs) and child spans for database operations, image sanitization, outbound object storage uploads, and outbound JWKS key fetches.

#### Scenario: Parameterized postcard route span naming
- **WHEN** a client requests `GET /api/v1/postcards/my-birthday-2026`
- **THEN** the recorded HTTP span name reflects the matched route pattern `GET /api/v1/postcards/{slug}` rather than the literal slug

#### Scenario: Upload request produces nested child spans
- **WHEN** an authenticated user uploads an image via `POST /api/v1/uploads`
- **THEN** child spans are recorded under the HTTP trace for image sanitization and the outbound object storage upload

### Requirement: Trace-correlated structured JSON logging to stdout
The backend service SHALL emit single-line JSON log records to `stdout` formatted for log collectors such as Fluent Bit, automatically including `trace_id` and `span_id` whenever a log record is emitted with an active span context.

#### Scenario: Log emitted during an HTTP request
- **WHEN** a handler or middleware emits a structured log record using the request context
- **THEN** the JSON line written to `stdout` includes valid `trace_id` and `span_id` fields matching the active request span

### Requirement: HTTP audit logging with bounded payload capture
The backend service SHALL emit a structured audit log record (`event: "http.audit"`) for each handled HTTP request containing method, route pattern, path, status code, duration in milliseconds, client IP, authenticated user ID and role (when present), `trace_id`, `span_id`, and bounded JSON/text request and response bodies.

#### Scenario: Standard JSON API request is audited
- **WHEN** a client sends a JSON request to an API endpoint and receives a JSON response
- **THEN** the backend writes a single `http.audit` JSON record to `stdout` containing request metadata and captured request/response payloads

#### Scenario: Binary or multipart payload is omitted from body capture
- **WHEN** a client sends a `multipart/form-data` upload or requests a binary asset under `/media/{path...}`
- **THEN** the audit record omits raw binary bytes and records a placeholder noting the content type and byte length

#### Scenario: Oversized JSON payload is truncated
- **WHEN** a request or response JSON payload exceeds the configured audit body byte cap
- **THEN** the audit record truncates the captured body at the cap and appends a truncation marker without altering the actual HTTP payload

#### Scenario: Health and readiness probes avoid info-level audit spam
- **WHEN** `/healthz` or `/readyz` returns `200 OK` at `INFO` log level
- **THEN** the backend suppresses routine `INFO` audit log entries for the probe while still logging non-200 probe responses or logging probes at `DEBUG` level

### Requirement: Level-aware audit redaction
The backend service SHALL redact sensitive headers and configured sensitive JSON payload fields in audit logs when running at `INFO` level or higher, while permitting unredacted JSON/text request and response payloads at `DEBUG` level for local and troubleshooting audits.

#### Scenario: Sensitive credentials and tokens redacted at INFO level
- **WHEN** the service runs at `INFO` level and processes `POST /api/v1/postcards` with an `Authorization` header that returns a `hostToken` field
- **THEN** the audit log replaces `Authorization`, `Cookie`, `Set-Cookie`, `X-Host-Token`, `X-Api-Key`, and configured sensitive JSON keys (including `hostToken`, `host_token`, `token`, `secret`, `password`, `apiKey`, `api_key`) with `"[REDACTED]"`

#### Scenario: Unredacted payloads allowed at DEBUG level
- **WHEN** the service runs at `DEBUG` level and processes a JSON API request
- **THEN** the audit log records the bounded JSON request and response bodies without masking fields, while still omitting binary/multipart streams
