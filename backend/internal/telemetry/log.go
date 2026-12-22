package telemetry

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"os"
	"strings"
	"sync"

	"go.opentelemetry.io/contrib/bridges/otelslog"
	"go.opentelemetry.io/otel/exporters/otlp/otlplog/otlploggrpc"
	sdklog "go.opentelemetry.io/otel/sdk/log"
	"go.opentelemetry.io/otel/sdk/resource"
	semconv "go.opentelemetry.io/otel/semconv/v1.26.0"
	"go.opentelemetry.io/otel/trace"
)

type LogConfig struct {
	Level           string
	Instrumentation string
	ServiceName     string
	OtelEnabled     bool
	Output          io.Writer // defaults to os.Stdout when nil
}

// levelVar is shared across handlers so log level can be inspected or adjusted.
var levelVar = new(slog.LevelVar)

// LevelVar returns the active dynamic log level.
func LevelVar() *slog.LevelVar {
	return levelVar
}

// IsDebugEnabled reports whether the active log level is DEBUG or lower.
func IsDebugEnabled() bool {
	return levelVar.Level() <= slog.LevelDebug
}

// LogServer manages the optional OTel LoggerProvider under grace.
type LogServer struct {
	lp   *sdklog.LoggerProvider
	stop chan struct{}
	once sync.Once
}

// InitLog configures the default slog logger to emit Fluent Bit-ready JSON
// records to stdout with trace_id and span_id correlation. When OtelEnabled is
// true, records also fan out to an OTLP gRPC log exporter.
func InitLog(ctx context.Context, cfg LogConfig) (*LogServer, error) {
	level, err := ParseLevel(cfg.Level)
	if err != nil {
		return nil, err
	}
	levelVar.Set(level)

	out := cfg.Output
	if out == nil {
		out = os.Stdout
	}

	stdoutHandler := traceHandler{
		Handler: slog.NewJSONHandler(out, &slog.HandlerOptions{
			AddSource: true,
			Level:     levelVar,
		}),
	}

	if !cfg.OtelEnabled {
		slog.SetDefault(slog.New(stdoutHandler))
		return &LogServer{stop: make(chan struct{})}, nil
	}

	exporter, err := otlploggrpc.New(ctx)
	if err != nil {
		return nil, fmt.Errorf("create otlp log exporter: %w", err)
	}

	serviceName := cfg.ServiceName
	if serviceName == "" {
		serviceName = "service-postcard-backend"
	}
	res, err := resource.New(ctx,
		resource.WithFromEnv(),
		resource.WithTelemetrySDK(),
		resource.WithAttributes(semconv.ServiceName(serviceName)),
	)
	if err != nil {
		return nil, fmt.Errorf("create log resource: %w", err)
	}

	lp := sdklog.NewLoggerProvider(
		sdklog.WithProcessor(sdklog.NewBatchProcessor(exporter)),
		sdklog.WithResource(res),
	)

	instr := cfg.Instrumentation
	if instr == "" {
		instr = "github.com/service-postcard/api"
	}
	otelHandler := otelslog.NewHandler(instr, otelslog.WithLoggerProvider(lp))

	slog.SetDefault(slog.New(fanoutHandler{
		handlers: []slog.Handler{stdoutHandler, otelHandler},
	}))

	return &LogServer{
		lp:   lp,
		stop: make(chan struct{}),
	}, nil
}

func (l *LogServer) Name() string { return "otel-log" }

func (l *LogServer) Start() error {
	<-l.stop
	return nil
}

func (l *LogServer) Shutdown(ctx context.Context) error {
	l.once.Do(func() { close(l.stop) })
	if l.lp == nil {
		return nil
	}
	return l.lp.Shutdown(ctx)
}

func ParseLevel(s string) (slog.Level, error) {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "", "info":
		return slog.LevelInfo, nil
	case "debug":
		return slog.LevelDebug, nil
	case "warn", "warning":
		return slog.LevelWarn, nil
	case "error":
		return slog.LevelError, nil
	default:
		return 0, fmt.Errorf("unknown log level %q", s)
	}
}

type traceHandler struct {
	slog.Handler
}

func (h traceHandler) Handle(ctx context.Context, r slog.Record) error {
	if sc := trace.SpanContextFromContext(ctx); sc.IsValid() {
		r.AddAttrs(
			slog.String("trace_id", sc.TraceID().String()),
			slog.String("span_id", sc.SpanID().String()),
		)
	}
	return h.Handler.Handle(ctx, r)
}

func (h traceHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	return traceHandler{Handler: h.Handler.WithAttrs(attrs)}
}

func (h traceHandler) WithGroup(name string) slog.Handler {
	return traceHandler{Handler: h.Handler.WithGroup(name)}
}

type fanoutHandler struct {
	handlers []slog.Handler
}

func (f fanoutHandler) Enabled(ctx context.Context, level slog.Level) bool {
	if level < levelVar.Level() {
		return false
	}
	for _, h := range f.handlers {
		if h.Enabled(ctx, level) {
			return true
		}
	}
	return false
}

func (f fanoutHandler) Handle(ctx context.Context, r slog.Record) error {
	var firstErr error
	for _, h := range f.handlers {
		if !h.Enabled(ctx, r.Level) {
			continue
		}
		if err := h.Handle(ctx, r.Clone()); err != nil && firstErr == nil {
			firstErr = err
		}
	}
	return firstErr
}

func (f fanoutHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	hs := make([]slog.Handler, len(f.handlers))
	for i, h := range f.handlers {
		hs[i] = h.WithAttrs(attrs)
	}
	return fanoutHandler{handlers: hs}
}

func (f fanoutHandler) WithGroup(name string) slog.Handler {
	hs := make([]slog.Handler, len(f.handlers))
	for i, h := range f.handlers {
		hs[i] = h.WithGroup(name)
	}
	return fanoutHandler{handlers: hs}
}
