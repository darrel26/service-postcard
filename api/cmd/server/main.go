package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	httpapi "github.com/service-postcard/api/internal/http"
	"github.com/service-postcard/api/internal/media"
	"github.com/service-postcard/api/internal/store"
)

type runtimeConfig struct {
	AppEnv             string
	Port               string
	DatabaseURL        string
	RawCORSOrigins     string
	AllowedOrigins     []string
	TrustedProxies     []string
	AuthorizedParties  []string
	SupabaseURL        string
	SupabaseSecretKey  string
	ClerkJWKSURL       string
	ClerkIssuer        string
}

func validateProductionConfig(cfg runtimeConfig) error {
	if !strings.EqualFold(strings.TrimSpace(cfg.AppEnv), "production") {
		return nil
	}

	var errs []string
	if strings.TrimSpace(cfg.SupabaseURL) == "" || strings.TrimSpace(cfg.SupabaseSecretKey) == "" {
		errs = append(errs, "SUPABASE_URL and SUPABASE_SECRET_KEY are required in production (local disk media fallback is disabled)")
	}
	if strings.TrimSpace(cfg.ClerkJWKSURL) == "" || strings.TrimSpace(cfg.ClerkIssuer) == "" {
		errs = append(errs, "CLERK_JWKS_URL and CLERK_ISSUER are required in production")
	}

	origins := splitNonEmptyCSV(cfg.RawCORSOrigins)
	if len(origins) == 0 {
		errs = append(errs, "CORS_ALLOWED_ORIGINS must be explicitly set in production")
	} else {
		hasNonLocalOrigin := false
		for _, origin := range origins {
			if origin == "*" {
				errs = append(errs, "CORS_ALLOWED_ORIGINS must not contain '*' in production")
				continue
			}
			parsed, err := url.Parse(origin)
			if err != nil || parsed.Scheme == "" || parsed.Host == "" {
				errs = append(errs, fmt.Sprintf("CORS_ALLOWED_ORIGINS contains invalid origin %q", origin))
				continue
			}
			host := strings.ToLower(parsed.Hostname())
			if host != "localhost" && host != "127.0.0.1" && host != "::1" {
				hasNonLocalOrigin = true
			}
		}
		if !hasNonLocalOrigin {
			errs = append(errs, "CORS_ALLOWED_ORIGINS must include at least one non-localhost origin in production")
		}
	}

	if len(errs) > 0 {
		return errors.New(strings.Join(errs, "; "))
	}
	return nil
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

func main() {
	healthcheckFlag := flag.Bool("healthcheck", false, "run HTTP healthcheck against local /healthz endpoint and exit")
	flag.Parse()

	port := envOrDefault("PORT", "8080")
	if *healthcheckFlag {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		if err := runHealthcheck(ctx, "http://127.0.0.1:"+port+"/healthz"); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		os.Exit(0)
	}

	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	ctx := context.Background()

	dbURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if dbURL == "" {
		logger.Error("DATABASE_URL is required (set a Supabase or local PostgreSQL connection URL)")
		os.Exit(1)
	}
	rawCORS := strings.TrimSpace(os.Getenv("CORS_ALLOWED_ORIGINS"))
	allowedOrigins := splitNonEmptyCSV(envOrDefault("CORS_ALLOWED_ORIGINS", "http://localhost:3000"))
	trustedProxies := splitNonEmptyCSV(os.Getenv("TRUSTED_PROXIES"))
	authorizedParties := splitNonEmptyCSV(os.Getenv("CLERK_AUTHORIZED_PARTIES"))
	supabaseURL := strings.TrimSpace(os.Getenv("SUPABASE_URL"))
	supabaseSecretKey := strings.TrimSpace(os.Getenv("SUPABASE_SECRET_KEY"))
	clerkJWKSURL := strings.TrimSpace(os.Getenv("CLERK_JWKS_URL"))
	clerkIssuer := strings.TrimSpace(os.Getenv("CLERK_ISSUER"))

	cfg := runtimeConfig{
		AppEnv:            strings.TrimSpace(os.Getenv("APP_ENV")),
		Port:              port,
		DatabaseURL:       dbURL,
		RawCORSOrigins:    rawCORS,
		AllowedOrigins:    allowedOrigins,
		TrustedProxies:    trustedProxies,
		AuthorizedParties: authorizedParties,
		SupabaseURL:       supabaseURL,
		SupabaseSecretKey: supabaseSecretKey,
		ClerkJWKSURL:      clerkJWKSURL,
		ClerkIssuer:       clerkIssuer,
	}
	if err := validateProductionConfig(cfg); err != nil {
		logger.Error("invalid production configuration", "error", err)
		os.Exit(1)
	}
	rateLimit := 10
	if rawLimit := os.Getenv("UPLOAD_RATE_LIMIT_PER_MIN"); rawLimit != "" {
		if n, err := strconv.Atoi(rawLimit); err == nil && n > 0 {
			rateLimit = n
		}
	}
	rsvpRateLimit := 20
	if rawLimit := os.Getenv("RSVP_RATE_LIMIT_PER_MIN"); rawLimit != "" {
		if n, err := strconv.Atoi(rawLimit); err == nil && n > 0 {
			rsvpRateLimit = n
		}
	}

	st, err := store.Open(ctx, dbURL)
	if err != nil {
		logger.Error("failed to open store", "error", err)
		os.Exit(1)
	}
	defer st.Close()

	var (
		mediaStore    media.ObjectStore
		localMediaDir string
	)
	if supabaseURL != "" || supabaseSecretKey != "" {
		sbStore, err := media.NewSupabaseStore(media.SupabaseConfig{
			ProjectURL:    supabaseURL,
			SecretKey:     supabaseSecretKey,
			BucketName:    envOrDefault("SUPABASE_STORAGE_BUCKET", "service-postcard-media"),
			PublicBaseURL: strings.TrimSpace(os.Getenv("SUPABASE_PUBLIC_BASE_URL")),
		})
		if err != nil {
			logger.Error("failed to initialize Supabase Storage store", "error", err)
			os.Exit(1)
		}
		mediaStore = sbStore
		logger.Info("configured Supabase Storage media store")
	} else {
		localMediaDir = envOrDefault("LOCAL_MEDIA_DIR", "./data/uploads")
		localBaseURL := envOrDefault("LOCAL_MEDIA_BASE_URL", "http://localhost:"+port+"/media")
		diskStore, err := media.NewLocalDiskStore(localMediaDir, localBaseURL)
		if err != nil {
			logger.Error("failed to initialize local media store", "error", err)
			os.Exit(1)
		}
		mediaStore = diskStore
		logger.Info("Supabase Storage credentials not set; using local disk media store", "dir", localMediaDir)
	}

	var tokenVerifier httpapi.TokenVerifier
	if clerkJWKSURL != "" {
		v, err := httpapi.NewJWKSVerifier(httpapi.JWKSConfig{
			JWKSURL:           clerkJWKSURL,
			Issuer:            clerkIssuer,
			AuthorizedParties: authorizedParties,
		})
		if err != nil {
			logger.Error("failed to initialize Clerk JWKS verifier", "error", err)
			os.Exit(1)
		}
		tokenVerifier = v
		logger.Info("configured Clerk JWKS verifier", "jwksUrl", clerkJWKSURL)
	} else {
		logger.Warn("CLERK_JWKS_URL not set; protected endpoints will reject bearer tokens")
	}

	router := httpapi.NewRouter(httpapi.Config{
		Store:           st,
		MediaStore:      mediaStore,
		TokenVerifier:   tokenVerifier,
		LocalMediaDir:   localMediaDir,
		AllowedOrigins:  allowedOrigins,
		TrustedProxies:  trustedProxies,
		UploadRateLimit: rateLimit,
		UploadWindow:    time.Minute,
		RSVPRateLimit:   rsvpRateLimit,
		RSVPWindow:      time.Minute,
	})

	srv := &http.Server{
		Addr:              ":" + port,
		Handler:           router,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		logger.Info("starting api server", "addr", srv.Addr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("server listen failed", "error", err)
			os.Exit(1)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	logger.Info("shutting down api server")
	if err := srv.Shutdown(shutdownCtx); err != nil {
		logger.Error("graceful shutdown failed", "error", err)
	}
}

func envOrDefault(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func splitNonEmptyCSV(raw string) []string {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if trimmed := strings.TrimSpace(p); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}
