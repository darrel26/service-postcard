package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"strings"
	"sync/atomic"
	"time"

	"github.com/service-postcard/api/internal/config"
	"github.com/service-postcard/api/internal/grace"
	httpapi "github.com/service-postcard/api/internal/http"
	"github.com/service-postcard/api/internal/media"
	"github.com/service-postcard/api/internal/store"
	"github.com/service-postcard/api/internal/telemetry"
)

func probePathForFlag(probe string) string {
	switch strings.ToLower(strings.TrimSpace(probe)) {
	case "live", "health", "healthz":
		return "/healthz"
	default:
		return "/readyz"
	}
}

func runHealthcheck(ctx context.Context, healthURL string) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, healthURL, nil)
	if err != nil {
		return fmt.Errorf("create healthcheck request: %w", err)
	}
	client := &http.Client{Timeout: 3 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return fmt.Errorf("healthcheck request failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("healthcheck returned unexpected status %d", resp.StatusCode)
	}
	return nil
}

type httpGraceServer struct {
	srv *http.Server
}

func (h *httpGraceServer) Name() string { return "http" }

func (h *httpGraceServer) Start() error {
	slog.Info("starting api server", "addr", h.srv.Addr)
	err := h.srv.ListenAndServe()
	if errors.Is(err, http.ErrServerClosed) {
		return nil
	}
	return err
}

func (h *httpGraceServer) Shutdown(ctx context.Context) error {
	slog.Info("draining api server")
	return h.srv.Shutdown(ctx)
}

func main() {
	healthcheckFlag := flag.Bool("healthcheck", false, "run HTTP healthcheck against local probe endpoint and exit")
	probeFlag := flag.String("probe", "ready", "probe target for -healthcheck: ready (/readyz) or live (/healthz)")
	flag.Parse()

	if *healthcheckFlag {
		port := strings.TrimSpace(os.Getenv("PORT"))
		if port == "" {
			port = "8080"
		}
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		probeURL := "http://127.0.0.1:" + port + probePathForFlag(*probeFlag)
		if err := runHealthcheck(ctx, probeURL); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		os.Exit(0)
	}

	cfg, err := config.InitConfig()
	if err != nil {
		fmt.Fprintf(os.Stderr, "load config: %v\n", err)
		os.Exit(1)
	}

	ctx := context.Background()

	shutdownLog, err := telemetry.InitLog(ctx, telemetry.LogConfig{
		Level:           cfg.Log.Level,
		Instrumentation: cfg.Log.Instrumentation,
		ServiceName:     cfg.App.ServiceName,
		OtelEnabled:     cfg.Log.Otel.Enabled,
	})
	if err != nil {
		fmt.Fprintf(os.Stderr, "init logger: %v\n", err)
		os.Exit(1)
	}

	if cfg.IsProduction() && !cfg.Log.Audit.RedactPayloads {
		slog.Warn("LOG_AUDIT_REDACT_PAYLOADS=false in production; HTTP audit logs will not redact payloads")
	}

	if cfg.Database.URL == "" {
		slog.Error("DATABASE_URL is required (set a Supabase connection URL)")
		os.Exit(1)
	}
	if err := cfg.ValidateProduction(); err != nil {
		slog.Error("invalid production configuration", "error", err)
		os.Exit(1)
	}

	shutdownTracer, err := telemetry.InitTracer(ctx, telemetry.TracerConfig{
		ServiceName: cfg.App.ServiceName,
		Enabled:     cfg.Otel.Enabled,
	})
	if err != nil {
		slog.Error("failed to initialize tracer", "error", err)
		os.Exit(1)
	}

	st, err := store.Open(ctx, cfg.Database.URL)
	if err != nil {
		slog.Error("failed to open store", "error", err)
		os.Exit(1)
	}

	var (
		mediaStore    media.ObjectStore
		localMediaDir string
	)
	if cfg.Media.SupabaseURL != "" || cfg.Media.SupabaseSecretKey != "" {
		sbStore, err := media.NewSupabaseStore(media.SupabaseConfig{
			ProjectURL:    cfg.Media.SupabaseURL,
			SecretKey:     cfg.Media.SupabaseSecretKey,
			BucketName:    cfg.Media.SupabaseStorageBucket,
			PublicBaseURL: cfg.Media.SupabasePublicBaseURL,
		})
		if err != nil {
			slog.Error("failed to initialize Supabase Storage store", "error", err)
			os.Exit(1)
		}
		mediaStore = sbStore
		slog.Info("configured Supabase Storage media store")
	} else {
		localMediaDir = cfg.Media.LocalDir
		diskStore, err := media.NewLocalDiskStore(localMediaDir, cfg.LocalMediaBaseURL())
		if err != nil {
			slog.Error("failed to initialize local media store", "error", err)
			os.Exit(1)
		}
		mediaStore = diskStore
		slog.Info("Supabase Storage credentials not set; using local disk media store", "dir", localMediaDir)
	}

	var tokenVerifier httpapi.TokenVerifier
	if cfg.Clerk.JWKSURL != "" {
		v, err := httpapi.NewJWKSVerifier(httpapi.JWKSConfig{
			JWKSURL:           cfg.Clerk.JWKSURL,
			Issuer:            cfg.Clerk.Issuer,
			AuthorizedParties: cfg.AuthorizedPartiesList(),
		})
		if err != nil {
			slog.Error("failed to initialize Clerk JWKS verifier", "error", err)
			os.Exit(1)
		}
		tokenVerifier = v
		slog.Info("configured Clerk JWKS verifier", "jwksUrl", cfg.Clerk.JWKSURL)
	} else {
		slog.Warn("CLERK_JWKS_URL not set; protected endpoints will reject bearer tokens")
	}

	redactPayloads := cfg.Log.Audit.RedactPayloads
	var draining atomic.Bool
	router := httpapi.NewRouter(httpapi.Config{
		Store:               st,
		MediaStore:          mediaStore,
		TokenVerifier:       tokenVerifier,
		LocalMediaDir:       localMediaDir,
		AllowedOrigins:      cfg.AllowedOriginsList(),
		TrustedProxies:      cfg.TrustedProxiesList(),
		UploadRateLimit:     cfg.RateLimit.UploadPerMin,
		UploadWindow:        time.Minute,
		RSVPRateLimit:       cfg.RateLimit.RSVPPerMin,
		RSVPWindow:          time.Minute,
		AuditMaxBodyBytes:   cfg.Log.Audit.MaxBodyBytes,
		AuditRedactFields:   cfg.Log.Audit.RedactFields,
		RedactAuditPayloads: &redactPayloads,
		Draining:            &draining,
	})

	httpSrv := &httpGraceServer{
		srv: &http.Server{
			Addr:              cfg.Server.Address + ":" + cfg.Server.Port,
			Handler:           router,
			ReadHeaderTimeout: cfg.Server.ReadHeaderTimeout,
			ReadTimeout:       cfg.Server.ReadTimeout,
			WriteTimeout:      cfg.Server.WriteTimeout,
			IdleTimeout:       cfg.Server.IdleTimeout,
		},
	}

	// Ordered shutdown: drain /readyz -> HTTP -> Postgres -> OTel Tracer -> OTel Logger
	app := grace.New(cfg.Grace.ShutdownTimeout, httpSrv).
		WithOnShutdown(func() {
			draining.Store(true)
		}).
		AddShutdown("postgres", func(context.Context) error {
			slog.Info("closing postgres connection pool")
			return st.Close()
		}).
		AddShutdown("otel-tracer", shutdownTracer).
		AddShutdown("otel-log", shutdownLog)

	if err := app.Run(); err != nil {
		slog.Error("server exited with errors", "error", err)
		os.Exit(1)
	}

	slog.Info("server exited gracefully")
}
