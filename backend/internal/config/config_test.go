package config

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestLoad_DefaultsFromYAML(t *testing.T) {
	cfg, err := Load(filepath.Join("..", "..", "etc", "conf.yaml"), func(string) string { return "" })
	if err != nil {
		t.Fatalf("Load returned error: %v", err)
	}

	if cfg.App.Env != "development" {
		t.Fatalf("expected app.env=development, got %q", cfg.App.Env)
	}
	if cfg.Server.Port != "8080" {
		t.Fatalf("expected server.port=8080, got %q", cfg.Server.Port)
	}
	if cfg.Grace.ShutdownTimeout != 10*time.Second {
		t.Fatalf("expected shutdown_timeout=10s, got %v", cfg.Grace.ShutdownTimeout)
	}
	if cfg.Log.Level != "info" {
		t.Fatalf("expected log.level=info, got %q", cfg.Log.Level)
	}
	if cfg.Log.Audit.MaxBodyBytes != 4096 {
		t.Fatalf("expected max_body_bytes=4096, got %d", cfg.Log.Audit.MaxBodyBytes)
	}
	if !cfg.Log.Audit.RedactPayloads {
		t.Fatalf("expected redact_payloads=true by default")
	}
	if cfg.Otel.Enabled || cfg.Log.Otel.Enabled {
		t.Fatalf("expected OTel flags disabled by default")
	}
	if len(cfg.Log.Audit.RedactFields) == 0 {
		t.Fatalf("expected default redact_fields to be populated")
	}
}

func TestLoad_EnvOverridesAndCustomConfigPath(t *testing.T) {
	dir := t.TempDir()
	yamlContent := `
app:
  env: staging
server:
  port: "9000"
log:
  level: warn
`
	if err := os.WriteFile(filepath.Join(dir, "conf.yaml"), []byte(yamlContent), 0o600); err != nil {
		t.Fatalf("write temp conf.yaml: %v", err)
	}

	env := map[string]string{
		"CONFIG_PATH":              dir,
		"APP_ENV":                  "production",
		"PORT":                     "8088",
		"DATABASE_URL":             "postgres://user:p#ss:word@db.example.com:5432/app?sslmode=require",
		"CORS_ALLOWED_ORIGINS":     "https://postcard.example.com",
		"SUPABASE_URL":             "https://abc.supabase.co",
		"SUPABASE_SECRET_KEY":      "sb_secret",
		"CLERK_JWKS_URL":           "https://clerk.example.com/.well-known/jwks.json",
		"CLERK_ISSUER":             "https://clerk.example.com",
		"OTEL_ENABLED":             "true",
		"OTEL_LOG_ENABLED":         "true",
		"LOG_LEVEL":                "debug",
		"UPLOAD_RATE_LIMIT_PER_MIN": "25",
		"RSVP_RATE_LIMIT_PER_MIN":   "40",
	}

	cfg, err := Load("", func(k string) string { return env[k] })
	if err != nil {
		t.Fatalf("Load returned error: %v", err)
	}

	if !cfg.IsProduction() {
		t.Fatalf("expected IsProduction=true")
	}
	if cfg.Server.Port != "8088" {
		t.Fatalf("expected PORT override 8088, got %q", cfg.Server.Port)
	}
	if cfg.Database.URL != env["DATABASE_URL"] {
		t.Fatalf("unexpected DATABASE_URL: %q", cfg.Database.URL)
	}
	if !cfg.Otel.Enabled || !cfg.Log.Otel.Enabled {
		t.Fatalf("expected OTel flags enabled via env")
	}
	if cfg.Log.Level != "debug" {
		t.Fatalf("expected LOG_LEVEL=debug, got %q", cfg.Log.Level)
	}
	if cfg.RateLimit.UploadPerMin != 25 || cfg.RateLimit.RSVPPerMin != 40 {
		t.Fatalf("unexpected rate limits: upload=%d rsvp=%d", cfg.RateLimit.UploadPerMin, cfg.RateLimit.RSVPPerMin)
	}
	if err := cfg.ValidateProduction(); err != nil {
		t.Fatalf("expected valid production config, got: %v", err)
	}
}

func TestValidateProduction_RejectsMissingRequirements(t *testing.T) {
	cfg := &Config{
		App: AppConfig{Env: "production"},
		CORS: CORSConfig{
			AllowedOrigins: "http://localhost:3000,*",
		},
	}

	err := cfg.ValidateProduction()
	if err == nil {
		t.Fatalf("expected error for invalid production config")
	}
	msg := err.Error()
	for _, substr := range []string{"DATABASE_URL", "SUPABASE_URL", "CLERK_JWKS_URL", "must not contain '*'", "non-localhost"} {
		if !strings.Contains(msg, substr) {
			t.Fatalf("expected error to mention %q, got %q", substr, msg)
		}
	}
}
