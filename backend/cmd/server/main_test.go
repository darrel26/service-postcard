package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/service-postcard/api/internal/config"
)

func TestValidateProductionConfig(t *testing.T) {
	validProd := config.Config{
		App: config.AppConfig{Env: "production"},
		Database: config.DatabaseConfig{
			URL: "postgres://postgres:postgres@db.project.supabase.co:5432/postgres",
		},
		CORS: config.CORSConfig{
			AllowedOrigins: "https://postcard.example.duckdns.org",
		},
		Media: config.MediaConfig{
			SupabaseURL:       "https://project.supabase.co",
			SupabaseSecretKey: "sb_secret_test",
		},
		Clerk: config.ClerkConfig{
			JWKSURL: "https://clerk.example.dev/.well-known/jwks.json",
			Issuer:  "https://clerk.example.dev",
		},
	}

	t.Run("development mode skips strict production checks", func(t *testing.T) {
		c1 := config.Config{App: config.AppConfig{Env: ""}}
		if err := c1.ValidateProduction(); err != nil {
			t.Fatalf("expected nil error in default dev mode, got %v", err)
		}
		c2 := config.Config{App: config.AppConfig{Env: "development"}}
		if err := c2.ValidateProduction(); err != nil {
			t.Fatalf("expected nil error in explicit dev mode, got %v", err)
		}
	})

	t.Run("valid production config passes", func(t *testing.T) {
		if err := validProd.ValidateProduction(); err != nil {
			t.Fatalf("expected valid prod config to pass, got %v", err)
		}
	})

	t.Run("missing supabase storage fails in production", func(t *testing.T) {
		cfg := validProd
		cfg.Media.SupabaseURL = ""
		err := cfg.ValidateProduction()
		if err == nil || !strings.Contains(err.Error(), "SUPABASE_URL") {
			t.Fatalf("expected SUPABASE_URL error, got %v", err)
		}
	})

	t.Run("missing clerk jwks or issuer fails in production", func(t *testing.T) {
		cfg := validProd
		cfg.Clerk.Issuer = ""
		err := cfg.ValidateProduction()
		if err == nil || !strings.Contains(err.Error(), "CLERK_JWKS_URL") {
			t.Fatalf("expected CLERK error, got %v", err)
		}
	})

	t.Run("wildcard CORS fails in production", func(t *testing.T) {
		cfg := validProd
		cfg.CORS.AllowedOrigins = "*"
		err := cfg.ValidateProduction()
		if err == nil || !strings.Contains(err.Error(), "must not contain '*'") {
			t.Fatalf("expected wildcard CORS error, got %v", err)
		}
	})

	t.Run("localhost-only CORS fails in production", func(t *testing.T) {
		cfg := validProd
		cfg.CORS.AllowedOrigins = "http://localhost:3000,http://127.0.0.1:3000"
		err := cfg.ValidateProduction()
		if err == nil || !strings.Contains(err.Error(), "non-localhost") {
			t.Fatalf("expected non-localhost CORS error, got %v", err)
		}
	})

	t.Run("empty CORS fails in production", func(t *testing.T) {
		cfg := validProd
		cfg.CORS.AllowedOrigins = ""
		err := cfg.ValidateProduction()
		if err == nil || !strings.Contains(err.Error(), "CORS_ALLOWED_ORIGINS must be explicitly set") {
			t.Fatalf("expected empty CORS error, got %v", err)
		}
	})
}

func TestProbePathForFlag(t *testing.T) {
	if got := probePathForFlag("ready"); got != "/readyz" {
		t.Fatalf("expected /readyz, got %q", got)
	}
	if got := probePathForFlag(""); got != "/readyz" {
		t.Fatalf("expected /readyz default, got %q", got)
	}
	if got := probePathForFlag("live"); got != "/healthz" {
		t.Fatalf("expected /healthz, got %q", got)
	}
}

func TestRunHealthcheck(t *testing.T) {
	t.Run("succeeds on 200 OK", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path != "/readyz" {
				w.WriteHeader(http.StatusNotFound)
				return
			}
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"trace_id":"abc","timestamp":"2026-12-20T00:00:00Z","message":"success","data":{"status":"ready"}}`))
		}))
		defer srv.Close()

		if err := runHealthcheck(context.Background(), srv.URL+"/readyz"); err != nil {
			t.Fatalf("expected healthcheck to succeed, got %v", err)
		}
	})

	t.Run("fails on non-200 status", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusServiceUnavailable)
		}))
		defer srv.Close()

		if err := runHealthcheck(context.Background(), srv.URL+"/readyz"); err == nil {
			t.Fatalf("expected healthcheck to fail on 503")
		}
	})

	t.Run("fails when server is unreachable", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusOK)
		}))
		url := srv.URL + "/readyz"
		srv.Close()

		if err := runHealthcheck(context.Background(), url); err == nil {
			t.Fatalf("expected healthcheck to fail on closed server")
		}
	})
}
