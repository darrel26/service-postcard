package telemetry

import (
	"bytes"
	"context"
	"encoding/json"
	"log/slog"
	"testing"

	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/trace"
)

func TestInitTracer_LocalFirstGeneratesValidTraceIDs(t *testing.T) {
	shutdownTracer, err := InitTracer(context.Background(), TracerConfig{
		ServiceName: "test-api",
		Enabled:     false,
	})
	if err != nil {
		t.Fatalf("InitTracer failed: %v", err)
	}
	defer func() {
		if err := shutdownTracer(context.Background()); err != nil {
			t.Fatalf("tracer shutdown failed: %v", err)
		}
	}()

	ctx, span := otel.Tracer("test").Start(context.Background(), "test-op")
	defer span.End()

	sc := trace.SpanContextFromContext(ctx)
	if !sc.IsValid() {
		t.Fatalf("expected valid local SpanContext when OTLP export is disabled")
	}
	if len(sc.TraceID().String()) != 32 {
		t.Fatalf("expected 32-char hex trace_id, got %q", sc.TraceID().String())
	}
	if len(sc.SpanID().String()) != 16 {
		t.Fatalf("expected 16-char hex span_id, got %q", sc.SpanID().String())
	}
}

func TestInitLog_CorrelatesTraceIDAndRespectsLevel(t *testing.T) {
	shutdownTracer, err := InitTracer(context.Background(), TracerConfig{
		ServiceName: "test-api",
		Enabled:     false,
	})
	if err != nil {
		t.Fatalf("InitTracer failed: %v", err)
	}
	defer func() { _ = shutdownTracer(context.Background()) }()

	var buf bytes.Buffer
	shutdownLog, err := InitLog(context.Background(), LogConfig{
		Level:       "info",
		ServiceName: "test-api",
		OtelEnabled: false,
		Output:      &buf,
	})
	if err != nil {
		t.Fatalf("InitLog failed: %v", err)
	}
	defer func() {
		if shutdownLog != nil {
			_ = shutdownLog(context.Background())
		}
	}()

	if IsDebugEnabled() {
		t.Fatalf("expected IsDebugEnabled=false at info level")
	}

	ctx, span := otel.Tracer("test").Start(context.Background(), "log-op")
	sc := trace.SpanContextFromContext(ctx)
	slog.InfoContext(ctx, "hello correlated log", "k", "v")
	span.End()

	var record map[string]any
	if err := json.Unmarshal(bytes.TrimSpace(buf.Bytes()), &record); err != nil {
		t.Fatalf("expected valid JSON log line, got %q: %v", buf.String(), err)
	}
	if record["trace_id"] != sc.TraceID().String() {
		t.Fatalf("trace_id = %v, want %s", record["trace_id"], sc.TraceID().String())
	}
	if record["span_id"] != sc.SpanID().String() {
		t.Fatalf("span_id = %v, want %s", record["span_id"], sc.SpanID().String())
	}
	if record["msg"] != "hello correlated log" {
		t.Fatalf("msg = %v, want 'hello correlated log'", record["msg"])
	}
}
