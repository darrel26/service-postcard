package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestValidateProductionConfig(t *testing.T) {
	validProd := runtimeConfig{
		AppEnv:            "production",
		RawCORSOrigins:    "https://postcard.example.duckdns.org",
		SupabaseURL:       "https://project.supabase.co",
		SupabaseSecretKey: "sb_secret_test",
		ClerkJWKSURL:      "https://clerk.example.dev/.well-known/jwks.json",
		ClerkIssuer:       "https://clerk.example.dev",
	}

	t.Run("development mode skips strict production checks", func(t *testing.T) {
		if err := validateProductionConfig(runtimeConfig{AppEnv: ""}); err != nil {
			t.Fatalf("expected nil error in default dev mode, got %v", err)
		}
		if err := validateProductionConfig(runtimeConfig{AppEnv: "development"}); err != nil {
			t.Fatalf("expected nil error in explicit dev mode, got %v", err)
		}
	})

	t.Run("valid production config passes", func(t *testing.T) {
		if err := validateProductionConfig(validProd); err != nil {
			t.Fatalf("expected valid prod config to pass, got %v", err)
		}
	})

	t.Run("missing supabase storage fails in production", func(t *testing.T) {
		cfg := validProd
		cfg.SupabaseURL = ""
		err := validateProductionConfig(cfg)
		if err == nil || !strings.Contains(err.Error(), "SUPABASE_URL") {
			t.Fatalf("expected SUPABASE_URL error, got %v", err)
		}
	})

	t.Run("missing clerk jwks or issuer fails in production", func(t *testing.T) {
		cfg := validProd
		cfg.ClerkIssuer = ""
		err := validateProductionConfig(cfg)
		if err == nil || !strings.Contains(err.Error(), "CLERK_JWKS_URL") {
			t.Fatalf("expected CLERK error, got %v", err)
		}
	})

	t.Run("wildcard CORS fails in production", func(t *testing.T) {
		cfg := validProd
		cfg.RawCORSOrigins = "*"
		err := validateProductionConfig(cfg)
		if err == nil || !strings.Contains(err.Error(), "must not contain '*'") {
			t.Fatalf("expected wildcard CORS error, got %v", err)
		}
	})

	t.Run("localhost-only CORS fails in production", func(t *testing.T) {
		cfg := validProd
		cfg.RawCORSOrigins = "http://localhost:3000,http://127.0.0.1:3000"
		err := validateProductionConfig(cfg)
		if err == nil || !strings.Contains(err.Error(), "non-localhost") {
			t.Fatalf("expected non-localhost CORS error, got %v", err)
		}
	})

	t.Run("empty CORS fails in production", func(t *testing.T) {
		cfg := validProd
		cfg.RawCORSOrigins = ""
		err := validateProductionConfig(cfg)
		if err == nil || !strings.Contains(err.Error(), "CORS_ALLOWED_ORIGINS must be explicitly set") {
			t.Fatalf("expected empty CORS error, got %v", err)
		}
	})
}

func TestRunHealthcheck(t *testing.T) {
	t.Run("succeeds on 200 OK", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path != "/healthz" {
				w.WriteHeader(http.StatusNotFound)
				return
			}
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"status":"ok"}`))
		}))
		defer srv.Close()

		if err := runHealthcheck(context.Background(), srv.URL+"/healthz"); err != nil {
			t.Fatalf("expected healthcheck to succeed, got %v", err)
		}
	})

	t.Run("fails on non-200 status", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusServiceUnavailable)
		}))
		defer srv.Close()

		if err := runHealthcheck(context.Background(), srv.URL+"/healthz"); err == nil {
			t.Fatalf("expected healthcheck to fail on 503")
		}
	})

	t.Run("fails when server is unreachable", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusOK)
		}))
		url := srv.URL + "/healthz"
		srv.Close()

		if err := runHealthcheck(context.Background(), url); err == nil {
			t.Fatalf("expected healthcheck to fail on closed server")
		}
	})
}
