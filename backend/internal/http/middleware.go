package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"regexp"
	"runtime/debug"
	"strings"
	"time"

	"github.com/service-postcard/api/internal/telemetry"
	"go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp"
	semconv "go.opentelemetry.io/otel/semconv/v1.26.0"
	"go.opentelemetry.io/otel/trace"
)

const (
	defaultAuditMaxBodyBytes = 4096
	redactedPlaceholder      = "[REDACTED]"
)

var defaultSensitiveHeaders = map[string]bool{
	"authorization":     true,
	"cookie":            true,
	"set-cookie":        true,
	"x-host-token":      true,
	"x-rsvp-edit-token": true,
	"x-api-key":         true,
}

var defaultRedactFields = []string{
	"hostToken",
	"host_token",
	"editToken",
	"edit_token",
	"token",
	"secret",
	"password",
	"apiKey",
	"api_key",
}

type auditMetaContextKey struct{}

type auditMeta struct {
	UserID string
	Role   string
}

func withAuditMeta(ctx context.Context, meta *auditMeta) context.Context {
	return context.WithValue(ctx, auditMetaContextKey{}, meta)
}

func setAuditUser(ctx context.Context, user *AuthUser) {
	if user == nil {
		return
	}
	if meta, ok := ctx.Value(auditMetaContextKey{}).(*auditMeta); ok && meta != nil {
		meta.UserID = user.UserID
		meta.Role = user.Role
	}
}

// withMiddleware composes the full HTTP middleware chain from outermost to innermost:
// otelhttp -> panicRecovery -> securityAndCORS -> auditLogger -> ServeMux.
func (s *server) withMiddleware(next http.Handler) http.Handler {
	handler := s.withAuditLogger(next)
	handler = s.withSecurityAndCORS(handler)
	handler = s.withPanicRecovery(handler)
	handler = otelhttp.NewHandler(handler, "http.server", otelhttp.WithSpanNameFormatter(
		func(_ string, r *http.Request) string {
			if r.Pattern != "" {
				return r.Pattern
			}
			return r.Method
		},
	))
	return handler
}

func (s *server) withPanicRecovery(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if sc := trace.SpanContextFromContext(r.Context()); sc.HasTraceID() {
			w.Header().Set(HeaderTraceID, sc.TraceID().String())
		}

		rw := &headerTrackWriter{ResponseWriter: w}
		defer func() {
			if rec := recover(); rec != nil {
				slog.ErrorContext(r.Context(), "http panic recovered",
					"event", "http.panic",
					"method", r.Method,
					"path", r.URL.Path,
					"panic", fmt.Sprint(rec),
					"stack", string(debug.Stack()),
				)
				if !rw.wroteHeader {
					writeError(rw, http.StatusInternalServerError, "internal server error")
				}
			}
		}()

		next.ServeHTTP(rw, r)
	})
}

func (s *server) withSecurityAndCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		if w.Header().Get(HeaderTraceID) == "" {
			if sc := trace.SpanContextFromContext(r.Context()); sc.HasTraceID() {
				w.Header().Set(HeaderTraceID, sc.TraceID().String())
			}
		}

		origin := r.Header.Get("Origin")
		if origin != "" && (s.allowAllOrigin || s.allowedOrigins[origin]) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Host-Token, X-RSVP-Edit-Token")
			w.Header().Set("Access-Control-Expose-Headers", HeaderTraceID)
		}

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}

		next.ServeHTTP(w, r)
	})
}

func (s *server) withAuditLogger(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		meta := &auditMeta{}
		r = r.WithContext(withAuditMeta(r.Context(), meta))

		reqCT := r.Header.Get("Content-Type")
		var reqCapture *boundedTeeReadCloser
		if r.Body != nil && r.Body != http.NoBody && isAuditableContentType(reqCT) {
			reqCapture = newBoundedTeeReadCloser(r.Body, s.auditMaxBodyBytes)
			r.Body = reqCapture
		}

		resCapture := &auditResponseWriter{
			ResponseWriter: w,
			status:         http.StatusOK,
			maxBodyBytes:   s.auditMaxBodyBytes,
		}

		next.ServeHTTP(resCapture, r)

		// ServeMux populates r.Pattern during ServeHTTP; update the active span
		// name and http.route attribute before otelhttp ends the span.
		pattern := r.Pattern
		if pattern != "" {
			span := trace.SpanFromContext(r.Context())
			span.SetName(pattern)
			span.SetAttributes(semconv.HTTPRoute(pattern))
		}

		debugMode := telemetry.IsDebugEnabled()
		if isProbePath(r.URL.Path) && resCapture.status == http.StatusOK && !debugMode {
			return
		}

		redact := s.redactAuditPayloads

		var reqBodyVal any
		switch {
		case reqCapture != nil:
			if reqCapture.totalBytes > 0 {
				reqBodyVal = formatAuditBody(reqCapture.buf.Bytes(), reqCapture.truncated, reqCT, redact, s.auditRedactFields)
			}
		case r.ContentLength > 0 || strings.HasPrefix(strings.ToLower(reqCT), "multipart/"):
			reqBodyVal = fmt.Sprintf("[OMITTED: %s, %dB]", cleanContentType(reqCT), max(r.ContentLength, 0))
		}

		resCT := resCapture.Header().Get("Content-Type")
		var resBodyVal any
		switch {
		case resCapture.omitted:
			resBodyVal = fmt.Sprintf("[OMITTED: %s, %dB]", cleanContentType(resCT), resCapture.bytesWritten)
		case resCapture.buf.Len() > 0:
			resBodyVal = formatAuditBody(resCapture.buf.Bytes(), resCapture.truncated, resCT, redact, s.auditRedactFields)
		}

		attrs := []any{
			"event", "http.audit",
			"method", r.Method,
			"pattern", pattern,
			"path", r.URL.Path,
			"status", resCapture.status,
			"duration_ms", time.Since(start).Milliseconds(),
			"client_ip", s.extractClientIP(r),
			"bytes_in", requestBytesCount(reqCapture, r.ContentLength),
			"bytes_out", resCapture.bytesWritten,
			"req_headers", captureAuditHeaders(r.Header, redact),
		}
		if meta.UserID != "" {
			attrs = append(attrs, "user_id", meta.UserID, "role", meta.Role)
		}
		if reqBodyVal != nil {
			attrs = append(attrs, "req_body", reqBodyVal)
		}
		if resBodyVal != nil {
			attrs = append(attrs, "res_body", resBodyVal)
		}

		switch {
		case resCapture.status >= 500:
			slog.ErrorContext(r.Context(), "http request completed", attrs...)
		case resCapture.status >= 400:
			slog.WarnContext(r.Context(), "http request completed", attrs...)
		default:
			slog.InfoContext(r.Context(), "http request completed", attrs...)
		}
	})
}

func isProbePath(path string) bool {
	return path == "/healthz" || path == "/readyz"
}

func isAuditableContentType(ct string) bool {
	lower := strings.ToLower(strings.TrimSpace(ct))
	if lower == "" {
		return false
	}
	if strings.HasPrefix(lower, "multipart/") {
		return false
	}
	return strings.Contains(lower, "application/json") ||
		strings.Contains(lower, "+json") ||
		strings.HasPrefix(lower, "text/")
}

func cleanContentType(ct string) string {
	ct = strings.TrimSpace(ct)
	if idx := strings.Index(ct, ";"); idx >= 0 {
		ct = strings.TrimSpace(ct[:idx])
	}
	if ct == "" {
		return "binary"
	}
	return ct
}

func requestBytesCount(cap *boundedTeeReadCloser, contentLen int64) int64 {
	if cap != nil {
		return cap.totalBytes
	}
	if contentLen > 0 {
		return contentLen
	}
	return 0
}

func captureAuditHeaders(h http.Header, redact bool) map[string]string {
	out := make(map[string]string, len(h))
	for k, vals := range h {
		if redact && defaultSensitiveHeaders[strings.ToLower(k)] {
			out[k] = redactedPlaceholder
			continue
		}
		out[k] = strings.Join(vals, ", ")
	}
	return out
}

var jsonKVRedactionPattern = regexp.MustCompile(`"([^"\\]+)"(\s*:\s*)("(?:[^"\\]|\\.)*"|[^,}\]\s]+)`)

func formatAuditBody(raw []byte, truncated bool, contentType string, redact bool, redactFields map[string]bool) string {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 {
		return ""
	}
	isJSON := strings.Contains(strings.ToLower(contentType), "json")
	if !truncated && redact && isJSON {
		var parsed any
		if err := json.Unmarshal(trimmed, &parsed); err == nil {
			redacted := redactJSONValue(parsed, redactFields)
			if encoded, err := json.Marshal(redacted); err == nil {
				return string(encoded)
			}
		}
	}
	out := string(trimmed)
	if redact && isJSON {
		out = redactTruncatedJSON(out, redactFields)
	}
	if truncated {
		return out + "...[truncated]"
	}
	return out
}

// redactTruncatedJSON masks sensitive JSON key/value pairs even when the
// captured payload was truncated at maxBodyBytes and cannot be parsed as JSON.
func redactTruncatedJSON(raw string, redactFields map[string]bool) string {
	return jsonKVRedactionPattern.ReplaceAllStringFunc(raw, func(match string) string {
		parts := jsonKVRedactionPattern.FindStringSubmatch(match)
		if len(parts) < 3 {
			return match
		}
		if redactFields[strings.ToLower(parts[1])] {
			return `"` + parts[1] + `"` + parts[2] + `"` + redactedPlaceholder + `"`
		}
		return match
	})
}

func redactJSONValue(v any, redactFields map[string]bool) any {
	switch val := v.(type) {
	case map[string]any:
		out := make(map[string]any, len(val))
		for k, child := range val {
			if redactFields[strings.ToLower(k)] {
				out[k] = redactedPlaceholder
			} else {
				out[k] = redactJSONValue(child, redactFields)
			}
		}
		return out
	case []any:
		out := make([]any, len(val))
		for i, child := range val {
			out[i] = redactJSONValue(child, redactFields)
		}
		return out
	default:
		return v
	}
}

func buildRedactFieldSet(fields []string) map[string]bool {
	source := fields
	if len(source) == 0 {
		source = defaultRedactFields
	}
	set := make(map[string]bool, len(source))
	for _, f := range source {
		if trimmed := strings.ToLower(strings.TrimSpace(f)); trimmed != "" {
			set[trimmed] = true
		}
	}
	return set
}

type headerTrackWriter struct {
	http.ResponseWriter
	wroteHeader bool
}

func (w *headerTrackWriter) WriteHeader(code int) {
	w.wroteHeader = true
	w.ResponseWriter.WriteHeader(code)
}

func (w *headerTrackWriter) Write(p []byte) (int, error) {
	w.wroteHeader = true
	return w.ResponseWriter.Write(p)
}

func (w *headerTrackWriter) Unwrap() http.ResponseWriter {
	return w.ResponseWriter
}

type boundedTeeReadCloser struct {
	src        io.ReadCloser
	buf        bytes.Buffer
	maxBytes   int
	truncated  bool
	totalBytes int64
}

func newBoundedTeeReadCloser(src io.ReadCloser, maxBytes int) *boundedTeeReadCloser {
	return &boundedTeeReadCloser{src: src, maxBytes: maxBytes}
}

func (b *boundedTeeReadCloser) Read(p []byte) (int, error) {
	n, err := b.src.Read(p)
	if n > 0 {
		b.totalBytes += int64(n)
		remaining := b.maxBytes - b.buf.Len()
		if remaining > 0 {
			toWrite := min(n, remaining)
			b.buf.Write(p[:toWrite])
			if n > remaining {
				b.truncated = true
			}
		} else {
			b.truncated = true
		}
	}
	return n, err
}

func (b *boundedTeeReadCloser) Close() error {
	return b.src.Close()
}

type auditResponseWriter struct {
	http.ResponseWriter
	status       int
	wroteHeader  bool
	bytesWritten int64
	buf          bytes.Buffer
	maxBodyBytes int
	truncated    bool
	omitted      bool
}

func (w *auditResponseWriter) WriteHeader(code int) {
	if !w.wroteHeader {
		w.status = code
		w.wroteHeader = true
	}
	w.ResponseWriter.WriteHeader(code)
}

func (w *auditResponseWriter) Write(p []byte) (int, error) {
	if !w.wroteHeader {
		w.WriteHeader(http.StatusOK)
	}
	n, err := w.ResponseWriter.Write(p)
	if n > 0 {
		w.bytesWritten += int64(n)
		ct := w.Header().Get("Content-Type")
		if !isAuditableContentType(ct) {
			w.omitted = true
			w.buf.Reset()
		} else if !w.omitted {
			remaining := w.maxBodyBytes - w.buf.Len()
			if remaining > 0 {
				toWrite := min(n, remaining)
				w.buf.Write(p[:toWrite])
				if n > remaining {
					w.truncated = true
				}
			} else {
				w.truncated = true
			}
		}
	}
	return n, err
}

func (w *auditResponseWriter) Unwrap() http.ResponseWriter {
	return w.ResponseWriter
}
