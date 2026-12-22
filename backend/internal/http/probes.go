package httpapi

import (
	"context"
	"net/http"
	"time"
)

const defaultReadinessPingTimeout = 2 * time.Second

// handleHealth is the public liveness probe. It performs no external I/O so
// transient database hiccups do not trigger container restart loops.
func (s *server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// handleReady is the internal readiness probe used by Docker HEALTHCHECK and
// CI/CD verification. It returns 503 when draining or when PostgreSQL cannot be
// reached within the ping timeout.
func (s *server) handleReady(w http.ResponseWriter, r *http.Request) {
	if s.draining != nil && s.draining.Load() {
		writeError(w, http.StatusServiceUnavailable, "service is draining")
		return
	}
	if s.store != nil {
		pingCtx, cancel := context.WithTimeout(r.Context(), defaultReadinessPingTimeout)
		defer cancel()
		if err := s.store.PingContext(pingCtx); err != nil {
			writeError(w, http.StatusServiceUnavailable, "database unavailable")
			return
		}
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ready"})
}
