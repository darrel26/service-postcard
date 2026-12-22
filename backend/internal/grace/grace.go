// Package grace runs one or more servers and shuts them down in strict
// sequential order when the process receives a termination signal, its context
// is canceled, or any server stops on its own.
package grace

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"os/signal"
	"sync"
	"syscall"
	"time"
)

// Server is any long-lived component that can be started and shut down cleanly.
type Server interface {
	Name() string
	Start() error
	Shutdown(ctx context.Context) error
}

// App owns a set of servers, an optional pre-shutdown drain hook, and a shared
// shutdown timeout. Servers are shut down sequentially in the order they were
// passed to New (for example: HTTP -> DB -> Tracer -> Logger).
type App struct {
	servers         []Server
	shutdownTimeout time.Duration
	onShutdown      func()
}

// New returns an App that manages servers in the given shutdown order.
func New(shutdownTimeout time.Duration, servers ...Server) *App {
	if shutdownTimeout <= 0 {
		shutdownTimeout = 10 * time.Second
	}
	return &App{
		servers:         servers,
		shutdownTimeout: shutdownTimeout,
	}
}

// WithOnShutdown registers a callback invoked immediately when shutdown begins
// (before draining servers), e.g. to flip /readyz into draining state.
func (a *App) WithOnShutdown(fn func()) *App {
	a.onShutdown = fn
	return a
}

type startResult struct {
	name string
	err  error
}

// Run starts every server and blocks until SIGINT/SIGTERM arrives or a server
// stops on its own.
func (a *App) Run() error {
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	return a.RunContext(ctx)
}

// RunContext starts every server and blocks until ctx is canceled or a server
// stops on its own, then shuts all servers down sequentially in registration
// order within the configured shutdown timeout.
func (a *App) RunContext(ctx context.Context) error {
	results := make(chan startResult, len(a.servers))
	for _, s := range a.servers {
		go func(s Server) {
			results <- startResult{name: s.Name(), err: s.Start()}
		}(s)
	}

	pending := len(a.servers)
	var errs []error

	select {
	case <-ctx.Done():
		slog.Info("shutdown signal received")
	case r := <-results:
		pending--
		if r.err != nil {
			errs = append(errs, fmt.Errorf("%s: %w", r.name, r.err))
		}
		slog.Warn("component stopped unexpectedly, initiating shutdown", "component", r.name, "error", r.err)
	}

	if a.onShutdown != nil {
		a.onShutdown()
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), a.shutdownTimeout)
	defer cancel()

	// Shut down sequentially so upstream servers (e.g. HTTP) finish draining
	// before downstream dependencies (e.g. DB, OTel exporters) are closed.
	for _, s := range a.servers {
		if err := s.Shutdown(shutdownCtx); err != nil {
			errs = append(errs, fmt.Errorf("%s shutdown: %w", s.Name(), err))
		}
	}

	for pending > 0 {
		select {
		case r := <-results:
			pending--
			if r.err != nil {
				errs = append(errs, fmt.Errorf("%s: %w", r.name, r.err))
			}
		case <-shutdownCtx.Done():
			errs = append(errs, fmt.Errorf("%d server(s) did not stop: %w", pending, shutdownCtx.Err()))
			pending = 0
		}
	}

	return errors.Join(errs...)
}

// CloserServer wraps a cleanup function (such as closing a DB pool) as a
// grace.Server whose Start blocks until Shutdown is invoked.
type CloserServer struct {
	name    string
	closeFn func(context.Context) error
	stop    chan struct{}
	once    sync.Once
}

func NewCloser(name string, closeFn func(context.Context) error) *CloserServer {
	return &CloserServer{
		name:    name,
		closeFn: closeFn,
		stop:    make(chan struct{}),
	}
}

func (c *CloserServer) Name() string { return c.name }

func (c *CloserServer) Start() error {
	<-c.stop
	return nil
}

func (c *CloserServer) Shutdown(ctx context.Context) error {
	c.once.Do(func() { close(c.stop) })
	if c.closeFn == nil {
		return nil
	}
	return c.closeFn(ctx)
}

var _ os.Signal // keep os import semantics clear for callers
