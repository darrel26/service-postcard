package telemetry

import (
	"context"
	"fmt"
	"sync"

	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracegrpc"
	"go.opentelemetry.io/otel/propagation"
	"go.opentelemetry.io/otel/sdk/resource"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
	semconv "go.opentelemetry.io/otel/semconv/v1.26.0"
)

type TracerConfig struct {
	ServiceName string
	Enabled     bool
}

// TracerServer manages the global OpenTelemetry TracerProvider under grace.
type TracerServer struct {
	tp   *sdktrace.TracerProvider
	stop chan struct{}
	once sync.Once
}

// InitTracer installs a local-first global TracerProvider and W3C propagators.
// When cfg.Enabled is false, no OTLP exporter is created so valid trace_id and
// span_id values are still generated locally with zero network overhead.
func InitTracer(ctx context.Context, cfg TracerConfig) (*TracerServer, error) {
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
		return nil, fmt.Errorf("create tracer resource: %w", err)
	}

	opts := []sdktrace.TracerProviderOption{
		sdktrace.WithResource(res),
	}

	if cfg.Enabled {
		exporter, err := otlptracegrpc.New(ctx)
		if err != nil {
			return nil, fmt.Errorf("create otlp trace exporter: %w", err)
		}
		opts = append(opts, sdktrace.WithBatcher(exporter))
	}

	tp := sdktrace.NewTracerProvider(opts...)
	otel.SetTracerProvider(tp)
	otel.SetTextMapPropagator(propagation.NewCompositeTextMapPropagator(
		propagation.TraceContext{},
		propagation.Baggage{},
	))

	return &TracerServer{
		tp:   tp,
		stop: make(chan struct{}),
	}, nil
}

func (t *TracerServer) Name() string { return "otel-tracer" }

func (t *TracerServer) Start() error {
	<-t.stop
	return nil
}

func (t *TracerServer) Shutdown(ctx context.Context) error {
	t.once.Do(func() { close(t.stop) })
	if t.tp == nil {
		return nil
	}
	return t.tp.Shutdown(ctx)
}
