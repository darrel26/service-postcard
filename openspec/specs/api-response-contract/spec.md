# api-response-contract Specification

## Purpose

Defines the standardized `snake_case` JSON response envelope, trace ID response header, panic recovery error contract, and client-side unwrapping behavior shared between the Go API, Next.js frontend, and catalog CLI.

## Requirements

### Requirement: Standardized snake_case JSON response envelope
All JSON HTTP responses from the backend service SHALL use a uniform `snake_case` envelope containing `trace_id` (string), `timestamp` (RFC3339 string), `message` (string), and `data` (present on successful responses, omitted when empty on errors).

#### Scenario: Successful JSON API response
- **WHEN** a JSON API endpoint completes with a 2xx status (other than `204 No Content`)
- **THEN** the response body is a JSON object with `trace_id`, RFC3339 `timestamp`, `message` set to `"success"`, and `data` containing the endpoint payload

#### Scenario: Client or server error JSON response
- **WHEN** an endpoint returns a 4xx or 5xx error
- **THEN** the response body is a JSON object with `trace_id`, RFC3339 `timestamp`, and `message` describing the error, without leaking internal stack traces

#### Scenario: Binary and no-content responses remain unwrapped
- **WHEN** an endpoint returns `204 No Content` (such as `DELETE` routes or `OPTIONS` preflight) or serves binary media under `/media/{path...}`
- **THEN** the backend does not wrap the body in a JSON envelope

### Requirement: Trace ID response header propagation
The backend service SHALL include an `X-Trace-Id` HTTP header on every response carrying the active request's `trace_id`, and CORS responses SHALL expose `X-Trace-Id` to browser clients.

#### Scenario: Browser client inspects response trace header
- **WHEN** a browser sends a cross-origin request from an allowed origin
- **THEN** the response includes `X-Trace-Id` matching the JSON envelope's `trace_id` and `Access-Control-Expose-Headers` includes `X-Trace-Id`

### Requirement: Panic recovery returns standardized error envelope
The backend service SHALL recover from unexpected panics inside any HTTP handler, log the panic value and stack trace correlated with `trace_id`, and return a `500 Internal Server Error` response using the standardized JSON envelope.

#### Scenario: Handler panics during request processing
- **WHEN** an HTTP handler panics before writing a response
- **THEN** the server process remains alive, logs an `ERROR` record containing the panic value, stack trace, and `trace_id`, and responds with HTTP `500` and a JSON envelope with `message: "internal server error"`

### Requirement: Frontend and CLI clients unwrap standardized envelope
Both the Next.js API client (`frontend/src/lib/api.ts`) and the catalog bundle CLI (`catalog/scripts/push-bundle.ts`) SHALL unwrap `data` from successful standardized responses and extract `message` and `trace_id` from error responses.

#### Scenario: Frontend receives successful enveloped response
- **WHEN** `frontend/src/lib/api.ts` receives a `200 OK` JSON envelope with `data`
- **THEN** `parseResponse` returns the unwrapped `data` payload matching existing TypeScript domain types

#### Scenario: Frontend receives enveloped error response
- **WHEN** `frontend/src/lib/api.ts` receives a 4xx or 5xx JSON envelope with `message` and `trace_id`
- **THEN** `parseResponse` throws an `ApiError` containing the HTTP status, `message`, and `traceId`

#### Scenario: Catalog bundle CLI parses enveloped admin responses
- **WHEN** `catalog/scripts/push-bundle.ts` calls admin catalog or upload endpoints
- **THEN** it unwraps `data` on success and reports `message` (and `trace_id` when present) on failure
