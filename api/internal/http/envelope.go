package httpapi

import (
	"encoding/json"
	"net/http"
	"time"
)

const HeaderTraceID = "X-Trace-Id"

// Envelope is the standardized snake_case JSON response contract returned by
// all JSON API endpoints.
type Envelope struct {
	TraceID   string `json:"trace_id"`
	Timestamp string `json:"timestamp"`
	Message   string `json:"message"`
	Data      any    `json:"data,omitempty"`
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	traceID := w.Header().Get(HeaderTraceID)
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(Envelope{
		TraceID:   traceID,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
		Message:   "success",
		Data:      payload,
	})
}

func writeError(w http.ResponseWriter, status int, msg string) {
	traceID := w.Header().Get(HeaderTraceID)
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(Envelope{
		TraceID:   traceID,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
		Message:   msg,
	})
}
