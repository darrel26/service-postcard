package grace

import (
	"context"
	"errors"
	"reflect"
	"sync"
	"testing"
	"time"
)

type fakeServer struct {
	name       string
	stop       chan struct{}
	startErr   error
	shutdownFn func(context.Context) error
	once       sync.Once
}

func newFakeServer(name string, shutdownFn func(context.Context) error) *fakeServer {
	return &fakeServer{
		name:       name,
		stop:       make(chan struct{}),
		shutdownFn: shutdownFn,
	}
}

func (f *fakeServer) Name() string { return f.name }

func (f *fakeServer) Start() error {
	if f.startErr != nil {
		return f.startErr
	}
	<-f.stop
	return nil
}

func (f *fakeServer) Shutdown(ctx context.Context) error {
	f.once.Do(func() { close(f.stop) })
	if f.shutdownFn != nil {
		return f.shutdownFn(ctx)
	}
	return nil
}

func TestApp_OrderedShutdownAndDrainHook(t *testing.T) {
	var mu sync.Mutex
	var order []string
	record := func(event string) {
		mu.Lock()
		defer mu.Unlock()
		order = append(order, event)
	}

	httpSrv := newFakeServer("http", func(context.Context) error {
		time.Sleep(15 * time.Millisecond)
		record("http")
		return nil
	})
	dbSrv := NewCloser("postgres", func(context.Context) error {
		record("postgres")
		return nil
	})
	otelSrv := NewCloser("otel", func(context.Context) error {
		record("otel")
		return nil
	})

	ctx, cancel := context.WithCancel(context.Background())
	go func() {
		time.Sleep(20 * time.Millisecond)
		cancel()
	}()

	app := New(2*time.Second, httpSrv, dbSrv, otelSrv).WithOnShutdown(func() {
		record("drain")
	})

	if err := app.RunContext(ctx); err != nil {
		t.Fatalf("unexpected RunContext error: %v", err)
	}

	want := []string{"drain", "http", "postgres", "otel"}
	if !reflect.DeepEqual(order, want) {
		t.Fatalf("shutdown order = %v, want %v", order, want)
	}
}

func TestApp_UnexpectedServerFailureTriggersShutdown(t *testing.T) {
	boom := errors.New("listen failed")
	failing := &fakeServer{name: "http", startErr: boom, stop: make(chan struct{})}
	closed := false
	dbSrv := NewCloser("postgres", func(context.Context) error {
		closed = true
		return nil
	})

	app := New(2*time.Second, failing, dbSrv)
	err := app.RunContext(context.Background())
	if !errors.Is(err, boom) {
		t.Fatalf("expected error wrapping %v, got %v", boom, err)
	}
	if !closed {
		t.Fatalf("expected downstream closer to be shut down on failure")
	}
}
