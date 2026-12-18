package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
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

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	ctx := context.Background()

	port := envOrDefault("PORT", "8080")
	dbURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if dbURL == "" {
		logger.Error("DATABASE_URL is required (set a Supabase or local PostgreSQL connection URL)")
		os.Exit(1)
	}
	allowedOrigins := strings.Split(envOrDefault("CORS_ALLOWED_ORIGINS", "http://localhost:3000"), ",")
	trustedProxies := splitNonEmptyCSV(os.Getenv("TRUSTED_PROXIES"))
	authorizedParties := splitNonEmptyCSV(os.Getenv("CLERK_AUTHORIZED_PARTIES"))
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
	supabaseURL := strings.TrimSpace(os.Getenv("SUPABASE_URL"))
	supabaseSecretKey := strings.TrimSpace(os.Getenv("SUPABASE_SECRET_KEY"))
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
	if jwksURL := strings.TrimSpace(os.Getenv("CLERK_JWKS_URL")); jwksURL != "" {
		v, err := httpapi.NewJWKSVerifier(httpapi.JWKSConfig{
			JWKSURL:           jwksURL,
			Issuer:            os.Getenv("CLERK_ISSUER"),
			AuthorizedParties: authorizedParties,
		})
		if err != nil {
			logger.Error("failed to initialize Clerk JWKS verifier", "error", err)
			os.Exit(1)
		}
		tokenVerifier = v
		logger.Info("configured Clerk JWKS verifier", "jwksUrl", jwksURL)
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
