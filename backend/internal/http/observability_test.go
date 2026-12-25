package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/service-postcard/api/internal/telemetry"
)

func decodeEnvelopeData(t *testing.T, raw []byte, dst any) {
	t.Helper()
	var env struct {
		TraceID   string          `json:"trace_id"`
		Timestamp string          `json:"timestamp"`
		Message   string          `json:"message"`
		Data      json.RawMessage `json:"data"`
	}
	if err := json.Unmarshal(raw, &env); err != nil {
		t.Fatalf("decode envelope (%s): %v", string(raw), err)
	}
	if env.Timestamp == "" || env.Message == "" {
		t.Fatalf("envelope missing required fields: %+v", env)
	}
	if dst != nil && len(env.Data) > 0 {
		if err := json.Unmarshal(env.Data, dst); err != nil {
			t.Fatalf("decode envelope data (%s): %v", string(env.Data), err)
		}
	}
}

func setupTestTelemetry(t *testing.T, level string) *bytes.Buffer {
	t.Helper()
	shutdownTracer, err := telemetry.InitTracer(context.Background(), telemetry.TracerConfig{
		ServiceName: "test-api",
		Enabled:     false,
	})
	if err != nil {
		t.Fatalf("InitTracer: %v", err)
	}
	t.Cleanup(func() { _ = shutdownTracer(context.Background()) })

	var buf bytes.Buffer
	shutdownLog, err := telemetry.InitLog(context.Background(), telemetry.LogConfig{
		Level:       level,
		ServiceName: "test-api",
		OtelEnabled: false,
		Output:      &buf,
	})
	if err != nil {
		t.Fatalf("InitLog: %v", err)
	}
	t.Cleanup(func() {
		if shutdownLog != nil {
			_ = shutdownLog(context.Background())
		}
	})
	return &buf
}

func TestProbesAndEnvelopeAndCORSExposeTraceID(t *testing.T) {
	logBuf := setupTestTelemetry(t, "info")

	var draining atomic.Bool
	h := NewRouter(Config{
		AllowedOrigins: []string{"https://postcard.example.com"},
		Draining:       &draining,
	})

	// 1. /healthz returns 200 envelope + X-Trace-Id + CORS expose header
	req := httptest.NewRequest(http.MethodGet, "/healthz", nil)
	req.Header.Set("Origin", "https://postcard.example.com")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 on /healthz, got %d: %s", rec.Code, rec.Body.String())
	}
	traceHdr := rec.Header().Get(HeaderTraceID)
	if len(traceHdr) != 32 {
		t.Fatalf("expected 32-char X-Trace-Id header, got %q", traceHdr)
	}
	if !strings.Contains(rec.Header().Get("Access-Control-Expose-Headers"), HeaderTraceID) {
		t.Fatalf("expected Access-Control-Expose-Headers to include %s", HeaderTraceID)
	}

	var env Envelope
	if err := json.Unmarshal(rec.Body.Bytes(), &env); err != nil {
		t.Fatalf("unmarshal /healthz envelope: %v", err)
	}
	if env.TraceID != traceHdr || env.Message != "success" || env.Timestamp == "" {
		t.Fatalf("unexpected envelope: %+v", env)
	}

	// Routine 200 /healthz should not emit INFO audit logs
	if strings.Contains(logBuf.String(), `"event":"http.audit"`) {
		t.Fatalf("expected routine /healthz 200 to be suppressed at INFO, got %s", logBuf.String())
	}

	// 2. /readyz returns 200 when not draining (nil store in unit test)
	readyRec := httptest.NewRecorder()
	h.ServeHTTP(readyRec, httptest.NewRequest(http.MethodGet, "/readyz", nil))
	if readyRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on /readyz, got %d: %s", readyRec.Code, readyRec.Body.String())
	}

	// 3. /readyz returns 503 when draining is true and DOES log the non-200 probe
	draining.Store(true)
	drainRec := httptest.NewRecorder()
	h.ServeHTTP(drainRec, httptest.NewRequest(http.MethodGet, "/readyz", nil))
	if drainRec.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 on draining /readyz, got %d", drainRec.Code)
	}
	if !strings.Contains(logBuf.String(), `"event":"http.audit"`) {
		t.Fatalf("expected non-200 /readyz to be audit-logged")
	}
}

func TestPanicRecoveryReturnsStandardized500(t *testing.T) {
	logBuf := setupTestTelemetry(t, "info")

	s := &server{
		allowedOrigins:    map[string]bool{"http://localhost:3000": true},
		auditMaxBodyBytes: defaultAuditMaxBodyBytes,
		auditRedactFields: buildRedactFieldSet(nil),
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /boom", func(http.ResponseWriter, *http.Request) {
		panic("unexpected kaboom")
	})
	h := s.withMiddleware(mux)

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/boom", nil))

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500 on panic, got %d", rec.Code)
	}
	var env Envelope
	if err := json.Unmarshal(rec.Body.Bytes(), &env); err != nil {
		t.Fatalf("unmarshal 500 envelope: %v", err)
	}
	if env.Message != "internal server error" || len(env.TraceID) != 32 {
		t.Fatalf("unexpected panic envelope: %+v", env)
	}
	if !strings.Contains(logBuf.String(), `"event":"http.panic"`) || !strings.Contains(logBuf.String(), "unexpected kaboom") {
		t.Fatalf("expected panic log with stack and trace_id, got %s", logBuf.String())
	}
}

func TestAuditLogging_ExplicitRedactionDecoupledFromLogLevel(t *testing.T) {
	s := &server{
		allowedOrigins:      map[string]bool{"http://localhost:3000": true},
		auditMaxBodyBytes:   64,
		auditRedactFields:   buildRedactFieldSet(nil),
		redactAuditPayloads: true,
	}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /echo", func(w http.ResponseWriter, r *http.Request) {
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		writeJSON(w, http.StatusOK, map[string]any{
			"hostToken": "super-secret-host-token",
			"ok":        true,
		})
	})
	mux.HandleFunc("POST /upload", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusCreated, map[string]string{"url": "https://cdn.example/a.jpg"})
	})
	h := s.withMiddleware(mux)

	// 1. At INFO level: headers & JSON secrets must be redacted
	infoBuf := setupTestTelemetry(t, "info")
	req := httptest.NewRequest(http.MethodPost, "/echo", strings.NewReader(`{"token":"abc123","title":"hi"}`))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer jwt-secret-value")
	req.Header.Set("X-Host-Token", "raw-host-secret")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	infoLogs := infoBuf.String()
	for _, secret := range []string{"jwt-secret-value", "raw-host-secret", "abc123", "super-secret-host-token"} {
		if strings.Contains(infoLogs, secret) {
			t.Fatalf("INFO audit log leaked secret %q: %s", secret, infoLogs)
		}
	}
	if !strings.Contains(infoLogs, redactedPlaceholder) {
		t.Fatalf("expected [REDACTED] placeholder in INFO audit log: %s", infoLogs)
	}

	// 2. At DEBUG level with redactAuditPayloads=true: secrets STILL stay redacted!
	debugRedactedBuf := setupTestTelemetry(t, "debug")
	s.auditMaxBodyBytes = 4096
	reqDebugSafe := httptest.NewRequest(http.MethodPost, "/echo", strings.NewReader(`{"token":"abc123","title":"hi"}`))
	reqDebugSafe.Header.Set("Content-Type", "application/json")
	reqDebugSafe.Header.Set("Authorization", "Bearer jwt-secret-value")
	recDebugSafe := httptest.NewRecorder()
	h.ServeHTTP(recDebugSafe, reqDebugSafe)

	for _, secret := range []string{"jwt-secret-value", "abc123", "super-secret-host-token"} {
		if strings.Contains(debugRedactedBuf.String(), secret) {
			t.Fatalf("DEBUG log leaked secret %q while redactAuditPayloads=true: %s", secret, debugRedactedBuf.String())
		}
	}

	// 3. Only when redactAuditPayloads=false is explicitly configured are payloads unredacted
	debugBuf := setupTestTelemetry(t, "debug")
	s.redactAuditPayloads = false
	req2 := httptest.NewRequest(http.MethodPost, "/echo", strings.NewReader(`{"token":"abc123","title":"hi"}`))
	req2.Header.Set("Content-Type", "application/json")
	req2.Header.Set("Authorization", "Bearer jwt-secret-value")
	rec2 := httptest.NewRecorder()
	h.ServeHTTP(rec2, req2)

	debugLogs := debugBuf.String()
	if !strings.Contains(debugLogs, "abc123") || !strings.Contains(debugLogs, "super-secret-host-token") {
		t.Fatalf("expected unredacted payload when redactAuditPayloads=false, got: %s", debugLogs)
	}
	s.redactAuditPayloads = true

	// 3. Multipart upload body is omitted even at DEBUG level
	debugBuf.Reset()
	mpReq := httptest.NewRequest(http.MethodPost, "/upload", strings.NewReader("RAW-BINARY-IMAGE-DATA"))
	mpReq.Header.Set("Content-Type", "multipart/form-data; boundary=xyz")
	mpRec := httptest.NewRecorder()
	h.ServeHTTP(mpRec, mpReq)

	mpLogs := debugBuf.String()
	if strings.Contains(mpLogs, "RAW-BINARY-IMAGE-DATA") {
		t.Fatalf("multipart payload must never be logged: %s", mpLogs)
	}
	if !strings.Contains(mpLogs, "[OMITTED: multipart/form-data") {
		t.Fatalf("expected omitted placeholder for multipart upload, got: %s", mpLogs)
	}

	// 4. Truncated JSON payload at INFO level must still redact secrets
	truncBuf := setupTestTelemetry(t, "info")
	s.auditMaxBodyBytes = 80
	longReq := httptest.NewRequest(
		http.MethodPost,
		"/echo",
		strings.NewReader(`{"token":"truncated-secret-123","padding":"`+strings.Repeat("x", 200)+`"}`),
	)
	longReq.Header.Set("Content-Type", "application/json")
	longRec := httptest.NewRecorder()
	h.ServeHTTP(longRec, longReq)

	truncLogs := truncBuf.String()
	if strings.Contains(truncLogs, "truncated-secret-123") || strings.Contains(truncLogs, "super-secret-host-token") {
		t.Fatalf("truncated JSON audit log leaked secret at INFO level: %s", truncLogs)
	}
	if !strings.Contains(truncLogs, "...[truncated]") {
		t.Fatalf("expected truncation marker in audit log, got: %s", truncLogs)
	}
}
