// Package grace runs long-lived servers and executes ordered shutdown hooks
// when the process receives SIGINT/SIGTERM, its context is canceled, or any
// server stops on its own.
package grace

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os/signal"
	"syscall"
	"time"
)

// Server is a long-lived blocking component (for example an HTTP server).
type Server interface {
	Name() string
	Start() error
	Shutdown(ctx context.Context) error
}

// ShutdownHook is a cleanup function executed sequentially after servers drain.
type ShutdownHook struct {
	Name string
	Fn   func(context.Context) error
}

// App owns running servers, an optional pre-shutdown drain hook, and ordered
// shutdown hooks (for example: HTTP -> Postgres -> OTel Tracer -> OTel Logger).
type App struct {
	servers         []Server
	shutdownHooks   []ShutdownHook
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

// AddShutdown appends a cleanup hook that runs sequentially after all servers
// have finished draining. Nil functions are ignored.
func (a *App) AddShutdown(name string, fn func(context.Context) error) *App {
	if fn == nil {
		return a
	}
	a.shutdownHooks = append(a.shutdownHooks, ShutdownHook{Name: name, Fn: fn})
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
// stops on its own, then drains servers and runs shutdown hooks sequentially
// within the configured shutdown timeout.
func (a *App) RunContext(ctx context.Context) error {
	results := make(chan startResult, len(a.servers))
	for _, s := range a.servers {
		go func(s Server) {
			results <- startResult{name: s.Name(), err: s.Start()}
		}(s)
	}

	pending := len(a.servers)
	var errs []error

	if pending > 0 {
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
	} else {
		<-ctx.Done()
		slog.Info("shutdown signal received")
	}

	if a.onShutdown != nil {
		a.onShutdown()
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), a.shutdownTimeout)
	defer cancel()

	// 1. Drain servers sequentially.
	for _, s := range a.servers {
		if err := s.Shutdown(shutdownCtx); err != nil {
			errs = append(errs, fmt.Errorf("%s shutdown: %w", s.Name(), err))
		}
	}

	// 2. Wait for all Start goroutines to finish.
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

	// 3. Run downstream cleanup hooks sequentially (DB -> Tracer -> Logger).
	for _, h := range a.shutdownHooks {
		if err := h.Fn(shutdownCtx); err != nil {
			errs = append(errs, fmt.Errorf("%s shutdown: %w", h.Name, err))
		}
	}

	return errors.Join(errs...)
}
