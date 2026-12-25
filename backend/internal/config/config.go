// Package config loads structured non-secret YAML configuration and overlays
// environment-variable overrides and secrets (ADR-0002).
package config

import (
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/joho/godotenv"
	"gopkg.in/yaml.v3"
)

type Config struct {
	App       AppConfig       `yaml:"app"`
	Server    ServerConfig    `yaml:"server"`
	Grace     GraceConfig     `yaml:"grace"`
	Log       LogConfig       `yaml:"log"`
	Otel      OtelConfig      `yaml:"otel"`
	Database  DatabaseConfig  `yaml:"-"`
	CORS      CORSConfig      `yaml:"cors"`
	RateLimit RateLimitConfig `yaml:"rate_limit"`
	Media     MediaConfig     `yaml:"media"`
	Clerk     ClerkConfig     `yaml:"-"`
}

type AppConfig struct {
	Env         string `yaml:"env"`
	ServiceName string `yaml:"service_name"`
}

type ServerConfig struct {
	Address           string        `yaml:"address"`
	Port              string        `yaml:"port"`
	ReadHeaderTimeout time.Duration `yaml:"read_header_timeout"`
	ReadTimeout       time.Duration `yaml:"read_timeout"`
	WriteTimeout      time.Duration `yaml:"write_timeout"`
	IdleTimeout       time.Duration `yaml:"idle_timeout"`
}

type GraceConfig struct {
	ShutdownTimeout time.Duration `yaml:"shutdown_timeout"`
}

type LogConfig struct {
	Level           string         `yaml:"level"`
	Instrumentation string         `yaml:"instrumentation"`
	Otel            LogOtelConfig  `yaml:"otel"`
	Audit           LogAuditConfig `yaml:"audit"`
}

type LogOtelConfig struct {
	Enabled bool `yaml:"enabled"`
}

type LogAuditConfig struct {
	MaxBodyBytes   int      `yaml:"max_body_bytes"`
	RedactPayloads bool     `yaml:"redact_payloads"`
	RedactFields   []string `yaml:"redact_fields"`
}

type OtelConfig struct {
	Enabled bool `yaml:"enabled"`
}

type DatabaseConfig struct {
	URL string
}

type CORSConfig struct {
	AllowedOrigins string `yaml:"allowed_origins"`
	TrustedProxies string `yaml:"trusted_proxies"`
}

type RateLimitConfig struct {
	UploadPerMin int `yaml:"upload_per_min"`
	RSVPPerMin   int `yaml:"rsvp_per_min"`
}

type MediaConfig struct {
	SupabaseURL           string `yaml:"-"`
	SupabaseSecretKey     string `yaml:"-"`
	SupabaseStorageBucket string `yaml:"supabase_storage_bucket"`
	SupabasePublicBaseURL string `yaml:"-"`
	LocalDir              string `yaml:"local_dir"`
	LocalBaseURL          string `yaml:"local_base_url"`
}

type ClerkConfig struct {
	JWKSURL           string
	Issuer            string
	AuthorizedParties string
}

// Defaults returns safe baseline defaults applied before YAML and env overrides.
func Defaults() *Config {
	return &Config{
		App: AppConfig{
			Env:         "development",
			ServiceName: "service-postcard-backend",
		},
		Server: ServerConfig{
			Port:              "8080",
			ReadHeaderTimeout: 10 * time.Second,
			ReadTimeout:       30 * time.Second,
			WriteTimeout:      30 * time.Second,
			IdleTimeout:       60 * time.Second,
		},
		Grace: GraceConfig{
			ShutdownTimeout: 10 * time.Second,
		},
		Log: LogConfig{
			Level:           "info",
			Instrumentation: "github.com/service-postcard/api",
			Audit: LogAuditConfig{
				MaxBodyBytes:   4096,
				RedactPayloads: true,
				RedactFields:   []string{"hostToken", "host_token", "token", "secret", "password", "apiKey", "api_key"},
			},
		},
		RateLimit: RateLimitConfig{
			UploadPerMin: 10,
			RSVPPerMin:   20,
		},
		Media: MediaConfig{
			SupabaseStorageBucket: "service-postcard-media",
			LocalDir:              "./data/uploads",
		},
	}
}

// InitConfig loads optional .env in development, reads conf.yaml, and overlays
// process environment variables.
func InitConfig() (*Config, error) {
	if err := godotenv.Load(".env"); err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, fmt.Errorf("load .env: %w", err)
	}
	return Load("", os.Getenv)
}

// Load reads non-secret structured YAML from configPath (or CONFIG_PATH / ./etc/conf.yaml)
// and applies environment overrides via getenv.
func Load(configPath string, getenv func(string) string) (*Config, error) {
	if getenv == nil {
		getenv = os.Getenv
	}
	cfg := Defaults()

	path := strings.TrimSpace(configPath)
	explicit := path != ""
	if path == "" {
		if envPath := strings.TrimSpace(getenv("CONFIG_PATH")); envPath != "" {
			path = envPath
			explicit = true
		} else {
			path = filepath.Join("etc", "conf.yaml")
		}
	}

	if info, err := os.Stat(path); err == nil && info.IsDir() {
		path = filepath.Join(path, "conf.yaml")
	}

	if data, err := os.ReadFile(path); err == nil {
		if err := yaml.Unmarshal(data, cfg); err != nil {
			return nil, fmt.Errorf("parse config yaml %q: %w", path, err)
		}
	} else if !errors.Is(err, os.ErrNotExist) || explicit {
		return nil, fmt.Errorf("read config from %s: %w", path, err)
	}

	if err := applyEnv(cfg, getenv); err != nil {
		return nil, err
	}
	cfg.normalize()
	return cfg, nil
}

func applyEnv(c *Config, getenv func(string) string) error {
	setStr := func(dst *string, keys ...string) {
		for _, k := range keys {
			if v := strings.TrimSpace(getenv(k)); v != "" {
				*dst = v
				return
			}
		}
	}
	setInt := func(dst *int, keys ...string) error {
		for _, k := range keys {
			if v := strings.TrimSpace(getenv(k)); v != "" {
				n, err := strconv.Atoi(v)
				if err != nil {
					return fmt.Errorf("invalid %s=%q: %w", k, v, err)
				}
				*dst = n
				return nil
			}
		}
		return nil
	}
	setBool := func(dst *bool, keys ...string) error {
		for _, k := range keys {
			if v := strings.TrimSpace(getenv(k)); v != "" {
				b, err := strconv.ParseBool(v)
				if err != nil {
					return fmt.Errorf("invalid %s=%q: %w", k, v, err)
				}
				*dst = b
				return nil
			}
		}
		return nil
	}
	setDur := func(dst *time.Duration, keys ...string) error {
		for _, k := range keys {
			if v := strings.TrimSpace(getenv(k)); v != "" {
				d, err := time.ParseDuration(v)
				if err != nil {
					return fmt.Errorf("invalid %s=%q: %w", k, v, err)
				}
				*dst = d
				return nil
			}
		}
		return nil
	}

	setStr(&c.App.Env, "APP_ENV")
	setStr(&c.App.ServiceName, "APP_SERVICE_NAME", "OTEL_SERVICE_NAME")
	setStr(&c.Server.Address, "SERVER_ADDRESS")
	setStr(&c.Server.Port, "PORT", "SERVER_PORT")
	setStr(&c.Log.Level, "LOG_LEVEL")
	setStr(&c.Database.URL, "DATABASE_URL")
	setStr(&c.CORS.AllowedOrigins, "CORS_ALLOWED_ORIGINS")
	setStr(&c.CORS.TrustedProxies, "TRUSTED_PROXIES", "CORS_TRUSTED_PROXIES")
	setStr(&c.Media.SupabaseURL, "SUPABASE_URL")
	setStr(&c.Media.SupabaseSecretKey, "SUPABASE_SECRET_KEY")
	setStr(&c.Media.SupabaseStorageBucket, "SUPABASE_STORAGE_BUCKET")
	setStr(&c.Media.SupabasePublicBaseURL, "SUPABASE_PUBLIC_BASE_URL")
	setStr(&c.Media.LocalDir, "LOCAL_MEDIA_DIR")
	setStr(&c.Media.LocalBaseURL, "LOCAL_MEDIA_BASE_URL")
	setStr(&c.Clerk.JWKSURL, "CLERK_JWKS_URL")
	setStr(&c.Clerk.Issuer, "CLERK_ISSUER")
	setStr(&c.Clerk.AuthorizedParties, "CLERK_AUTHORIZED_PARTIES")

	for _, err := range []error{
		setDur(&c.Server.ReadHeaderTimeout, "SERVER_READ_HEADER_TIMEOUT"),
		setDur(&c.Server.ReadTimeout, "SERVER_READ_TIMEOUT"),
		setDur(&c.Server.WriteTimeout, "SERVER_WRITE_TIMEOUT"),
		setDur(&c.Server.IdleTimeout, "SERVER_IDLE_TIMEOUT"),
		setDur(&c.Grace.ShutdownTimeout, "GRACE_SHUTDOWN_TIMEOUT"),
		setInt(&c.Log.Audit.MaxBodyBytes, "LOG_AUDIT_MAX_BODY_BYTES"),
		setInt(&c.RateLimit.UploadPerMin, "UPLOAD_RATE_LIMIT_PER_MIN"),
		setInt(&c.RateLimit.RSVPPerMin, "RSVP_RATE_LIMIT_PER_MIN"),
		setBool(&c.Log.Otel.Enabled, "OTEL_LOG_ENABLED", "LOG_OTEL_ENABLED"),
		setBool(&c.Log.Audit.RedactPayloads, "LOG_AUDIT_REDACT_PAYLOADS"),
		setBool(&c.Otel.Enabled, "OTEL_ENABLED"),
	} {
		if err != nil {
			return err
		}
	}
	return nil
}

func (c *Config) normalize() {
	c.App.Env = strings.TrimSpace(c.App.Env)
	if c.App.Env == "" {
		c.App.Env = "development"
	}
	c.App.ServiceName = strings.TrimSpace(c.App.ServiceName)
	if c.App.ServiceName == "" {
		c.App.ServiceName = "service-postcard-backend"
	}
	c.Server.Port = strings.TrimSpace(c.Server.Port)
	if c.Server.Port == "" {
		c.Server.Port = "8080"
	}
	if c.Media.SupabaseStorageBucket == "" {
		c.Media.SupabaseStorageBucket = "service-postcard-media"
	}
	if c.Media.LocalDir == "" {
		c.Media.LocalDir = "./data/uploads"
	}
}

func (c *Config) IsProduction() bool {
	return strings.EqualFold(strings.TrimSpace(c.App.Env), "production")
}

func (c *Config) AllowedOriginsList() []string {
	origins := SplitNonEmptyCSV(c.CORS.AllowedOrigins)
	if len(origins) == 0 {
		return []string{"http://localhost:3000"}
	}
	return origins
}

func (c *Config) TrustedProxiesList() []string {
	return SplitNonEmptyCSV(c.CORS.TrustedProxies)
}

func (c *Config) AuthorizedPartiesList() []string {
	return SplitNonEmptyCSV(c.Clerk.AuthorizedParties)
}

func (c *Config) LocalMediaBaseURL() string {
	if c.Media.LocalBaseURL != "" {
		return c.Media.LocalBaseURL
	}
	return "http://localhost:" + c.Server.Port + "/media"
}

// ValidateProduction enforces strict production invariants so the server fails
// fast before opening sockets or accepting traffic.
func (c *Config) ValidateProduction() error {
	if !c.IsProduction() {
		return nil
	}

	var errs []string
	if strings.TrimSpace(c.Database.URL) == "" {
		errs = append(errs, "DATABASE_URL is required in production")
	}
	if strings.TrimSpace(c.Media.SupabaseURL) == "" || strings.TrimSpace(c.Media.SupabaseSecretKey) == "" {
		errs = append(errs, "SUPABASE_URL and SUPABASE_SECRET_KEY are required in production (local disk media fallback is disabled)")
	}
	if strings.TrimSpace(c.Clerk.JWKSURL) == "" || strings.TrimSpace(c.Clerk.Issuer) == "" {
		errs = append(errs, "CLERK_JWKS_URL and CLERK_ISSUER are required in production")
	}

	origins := SplitNonEmptyCSV(c.CORS.AllowedOrigins)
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

func SplitNonEmptyCSV(raw string) []string {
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
