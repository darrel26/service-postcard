package config

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestInitConfig_DefaultsFromYAML(t *testing.T) {
	t.Setenv("CONFIG_PATH", "")
	t.Setenv("APP_ENV", "")
	t.Setenv("PORT", "")
	t.Setenv("LOG_LEVEL", "")
	t.Setenv("OTEL_ENABLED", "")
	t.Setenv("OTEL_LOG_ENABLED", "")

	cfg, err := InitConfig()
	if err != nil {
		t.Fatalf("InitConfig returned error: %v", err)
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
	if cfg.Otel.Enabled {
		t.Fatalf("expected otel.enabled=false by default")
	}
	if cfg.Log.Otel.Enabled {
		t.Fatalf("expected log.otel.enabled=false by default")
	}
	if len(cfg.Log.Audit.RedactFields) == 0 {
		t.Fatalf("expected default redact_fields to be populated")
	}
}

func TestInitConfig_EnvOverridesAndCustomConfigPath(t *testing.T) {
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

	t.Setenv("CONFIG_PATH", dir)
	t.Setenv("APP_ENV", "production")
	t.Setenv("PORT", "8088")
	t.Setenv("DATABASE_URL", "postgres://user:pass@localhost:5432/db")
	t.Setenv("CORS_ALLOWED_ORIGINS", "https://postcard.example.com")
	t.Setenv("SUPABASE_URL", "https://abc.supabase.co")
	t.Setenv("SUPABASE_SECRET_KEY", "sb_secret")
	t.Setenv("CLERK_JWKS_URL", "https://clerk.example.com/.well-known/jwks.json")
	t.Setenv("CLERK_ISSUER", "https://clerk.example.com")
	t.Setenv("OTEL_ENABLED", "true")
	t.Setenv("OTEL_LOG_ENABLED", "true")
	t.Setenv("LOG_LEVEL", "debug")
	t.Setenv("UPLOAD_RATE_LIMIT_PER_MIN", "25")
	t.Setenv("RSVP_RATE_LIMIT_PER_MIN", "40")

	cfg, err := InitConfig()
	if err != nil {
		t.Fatalf("InitConfig returned error: %v", err)
	}

	if !cfg.IsProduction() {
		t.Fatalf("expected IsProduction=true")
	}
	if cfg.Server.Port != "8088" {
		t.Fatalf("expected PORT override 8088, got %q", cfg.Server.Port)
	}
	if cfg.Database.URL != "postgres://user:pass@localhost:5432/db" {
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
	for _, substr := range []string{"SUPABASE_URL", "CLERK_JWKS_URL", "must not contain '*'", "non-localhost"} {
		if !strings.Contains(msg, substr) {
			t.Fatalf("expected error to mention %q, got %q", substr, msg)
		}
	}
}

func TestInitConfig_ExpandsYAMLPlaceholdersAndSpecialCharSecrets(t *testing.T) {
	dir := t.TempDir()
	yamlContent := `
app:
  env: ${CUSTOM_ENV:-development}
  service_name: ${CUSTOM_SVC:-svc-default}
server:
  port: "${CUSTOM_PORT:-9090}"
grace:
  shutdown_timeout: ${CUSTOM_TIMEOUT:-15s}
otel:
  enabled: ${CUSTOM_OTEL:-true}
database:
  url: ${CUSTOM_DB_SECRET}
rate_limit:
  upload_per_min: ${CUSTOM_UPLOAD_LIMIT:-33}
`
	if err := os.WriteFile(filepath.Join(dir, "conf.yaml"), []byte(yamlContent), 0o600); err != nil {
		t.Fatalf("write temp conf.yaml: %v", err)
	}

	t.Setenv("CONFIG_PATH", dir)
	t.Setenv("APP_ENV", "")
	t.Setenv("PORT", "")
	t.Setenv("DATABASE_URL", "")
	t.Setenv("OTEL_ENABLED", "")
	t.Setenv("UPLOAD_RATE_LIMIT_PER_MIN", "")
	t.Setenv("CUSTOM_ENV", "production")
	// Secret containing '#', ':', '@', and '?' must not break YAML parsing.
	t.Setenv("CUSTOM_DB_SECRET", "postgres://user:p#ss:word@db.example.com:5432/app?sslmode=require")

	cfg, err := InitConfig()
	if err != nil {
		t.Fatalf("InitConfig failed: %v", err)
	}

	if cfg.App.Env != "production" {
		t.Fatalf("expected expanded CUSTOM_ENV=production, got %q", cfg.App.Env)
	}
	if cfg.App.ServiceName != "svc-default" {
		t.Fatalf("expected default fallback svc-default, got %q", cfg.App.ServiceName)
	}
	if cfg.Server.Port != "9090" {
		t.Fatalf("expected default port 9090, got %q", cfg.Server.Port)
	}
	if cfg.Grace.ShutdownTimeout != 15*time.Second {
		t.Fatalf("expected expanded duration 15s, got %v", cfg.Grace.ShutdownTimeout)
	}
	if !cfg.Otel.Enabled {
		t.Fatalf("expected expanded bool true")
	}
	if cfg.RateLimit.UploadPerMin != 33 {
		t.Fatalf("expected expanded int 33, got %d", cfg.RateLimit.UploadPerMin)
	}
	if cfg.Database.URL != "postgres://user:p#ss:word@db.example.com:5432/app?sslmode=require" {
		t.Fatalf("unexpected expanded secret: %q", cfg.Database.URL)
	}
}
