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
	dbURL := envOrDefault("DATABASE_URL", "./data/postcards.db")
	allowedOrigins := strings.Split(envOrDefault("CORS_ALLOWED_ORIGINS", "http://localhost:3000"), ",")
	rateLimit := 10
	if rawLimit := os.Getenv("UPLOAD_RATE_LIMIT_PER_MIN"); rawLimit != "" {
		if n, err := strconv.Atoi(rawLimit); err == nil && n > 0 {
			rateLimit = n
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
	if os.Getenv("R2_ACCOUNT_ID") != "" && os.Getenv("R2_ACCESS_KEY_ID") != "" && os.Getenv("R2_SECRET_ACCESS_KEY") != "" {
		r2Store, err := media.NewR2Store(ctx, media.R2Config{
			AccountID:       os.Getenv("R2_ACCOUNT_ID"),
			AccessKeyID:     os.Getenv("R2_ACCESS_KEY_ID"),
			SecretAccessKey: os.Getenv("R2_SECRET_ACCESS_KEY"),
			BucketName:      envOrDefault("R2_BUCKET_NAME", "service-postcard-media"),
			PublicBaseURL:   os.Getenv("R2_PUBLIC_BASE_URL"),
		})
		if err != nil {
			logger.Error("failed to initialize R2 store", "error", err)
			os.Exit(1)
		}
		mediaStore = r2Store
		logger.Info("configured Cloudflare R2 media store")
	} else {
		localMediaDir = envOrDefault("LOCAL_MEDIA_DIR", "./data/uploads")
		localBaseURL := envOrDefault("LOCAL_MEDIA_BASE_URL", "http://localhost:"+port+"/media")
		diskStore, err := media.NewLocalDiskStore(localMediaDir, localBaseURL)
		if err != nil {
			logger.Error("failed to initialize local media store", "error", err)
			os.Exit(1)
		}
		mediaStore = diskStore
		logger.Info("R2 credentials not set; using local disk media store", "dir", localMediaDir)
	}

	var tokenVerifier httpapi.TokenVerifier
	if jwksURL := strings.TrimSpace(os.Getenv("CLERK_JWKS_URL")); jwksURL != "" {
		v, err := httpapi.NewJWKSVerifier(httpapi.JWKSConfig{
			JWKSURL: jwksURL,
			Issuer:  os.Getenv("CLERK_ISSUER"),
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
		UploadRateLimit: rateLimit,
		UploadWindow:    time.Minute,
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
