package config

import (
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"runtime"
	"strings"
	"time"

	"github.com/go-viper/mapstructure/v2"
	"github.com/joho/godotenv"
	"github.com/spf13/viper"
)

type Config struct {
	App       AppConfig       `mapstructure:"app"`
	Server    ServerConfig    `mapstructure:"server"`
	Grace     GraceConfig     `mapstructure:"grace"`
	Log       LogConfig       `mapstructure:"log"`
	Otel      OtelConfig      `mapstructure:"otel"`
	Database  DatabaseConfig  `mapstructure:"database"`
	CORS      CORSConfig      `mapstructure:"cors"`
	RateLimit RateLimitConfig `mapstructure:"rate_limit"`
	Media     MediaConfig     `mapstructure:"media"`
	Clerk     ClerkConfig     `mapstructure:"clerk"`
}

type AppConfig struct {
	Env         string `mapstructure:"env"`
	ServiceName string `mapstructure:"service_name"`
}

type ServerConfig struct {
	Address           string        `mapstructure:"address"`
	Port              string        `mapstructure:"port"`
	ReadHeaderTimeout time.Duration `mapstructure:"read_header_timeout"`
	ReadTimeout       time.Duration `mapstructure:"read_timeout"`
	WriteTimeout      time.Duration `mapstructure:"write_timeout"`
	IdleTimeout       time.Duration `mapstructure:"idle_timeout"`
}

type GraceConfig struct {
	ShutdownTimeout time.Duration `mapstructure:"shutdown_timeout"`
}

type LogConfig struct {
	Level           string         `mapstructure:"level"`
	Instrumentation string         `mapstructure:"instrumentation"`
	Otel            LogOtelConfig  `mapstructure:"otel"`
	Audit           LogAuditConfig `mapstructure:"audit"`
}

type LogOtelConfig struct {
	Enabled bool `mapstructure:"enabled"`
}

type LogAuditConfig struct {
	MaxBodyBytes int      `mapstructure:"max_body_bytes"`
	RedactFields []string `mapstructure:"redact_fields"`
}

type OtelConfig struct {
	Enabled bool `mapstructure:"enabled"`
}

type DatabaseConfig struct {
	URL string `mapstructure:"url"`
}

type CORSConfig struct {
	AllowedOrigins string `mapstructure:"allowed_origins"`
	TrustedProxies string `mapstructure:"trusted_proxies"`
}

type RateLimitConfig struct {
	UploadPerMin int `mapstructure:"upload_per_min"`
	RSVPPerMin   int `mapstructure:"rsvp_per_min"`
}

type MediaConfig struct {
	SupabaseURL           string `mapstructure:"supabase_url"`
	SupabaseSecretKey     string `mapstructure:"supabase_secret_key"`
	SupabaseStorageBucket string `mapstructure:"supabase_storage_bucket"`
	SupabasePublicBaseURL string `mapstructure:"supabase_public_base_url"`
	LocalDir              string `mapstructure:"local_dir"`
	LocalBaseURL          string `mapstructure:"local_base_url"`
}

type ClerkConfig struct {
	JWKSURL           string `mapstructure:"jwks_url"`
	Issuer            string `mapstructure:"issuer"`
	AuthorizedParties string `mapstructure:"authorized_parties"`
}

// moduleRoot resolves the backend/ module root from this source file's location so
// local `go run` / `go test` invocations do not depend on the working directory.
func moduleRoot() (string, error) {
	_, thisFile, _, ok := runtime.Caller(0)
	if !ok {
		return "", fmt.Errorf("cannot determine source file path")
	}

	dir := filepath.Dir(thisFile)
	for {
		if _, err := os.Stat(filepath.Join(dir, "go.mod")); err == nil {
			return dir, nil
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return "", fmt.Errorf("go.mod not found above %s", thisFile)
		}
		dir = parent
	}
}

// InitConfig loads configuration from conf.yaml (resolved via CONFIG_PATH or
// local etc/), optional .env files, and process environment variables.
func InitConfig() (*Config, error) {
	root, rootErr := moduleRoot()

	if rootErr == nil {
		// Load optional .env without overwriting existing process environment variables.
		if err := godotenv.Load(filepath.Join(root, ".env")); err != nil && !os.IsNotExist(err) {
			return nil, fmt.Errorf("load .env: %w", err)
		}
	}

	v := viper.New()

	configPath := strings.TrimSpace(os.Getenv("CONFIG_PATH"))
	if configPath == "" {
		if rootErr != nil {
			return nil, fmt.Errorf("CONFIG_PATH is not set and %w", rootErr)
		}
		configPath = filepath.Join(root, "etc")
	}

	v.AddConfigPath(configPath)
	v.SetConfigName("conf")
	v.SetConfigType("yaml")

	if err := v.ReadInConfig(); err != nil {
		return nil, fmt.Errorf("read config from %s: %w", configPath, err)
	}

	v.SetEnvKeyReplacer(strings.NewReplacer(".", "_"))
	v.AutomaticEnv()

	// Bind existing flat Infisical / Docker Compose env vars alongside nested keys.
	envBindings := map[string][]string{
		"app.env":                       {"APP_ENV"},
		"app.service_name":              {"APP_SERVICE_NAME", "OTEL_SERVICE_NAME"},
		"server.address":                {"SERVER_ADDRESS"},
		"server.port":                   {"PORT", "SERVER_PORT"},
		"grace.shutdown_timeout":        {"GRACE_SHUTDOWN_TIMEOUT"},
		"log.level":                     {"LOG_LEVEL"},
		"log.otel.enabled":              {"OTEL_LOG_ENABLED", "LOG_OTEL_ENABLED"},
		"log.audit.max_body_bytes":      {"LOG_AUDIT_MAX_BODY_BYTES"},
		"otel.enabled":                  {"OTEL_ENABLED"},
		"database.url":                  {"DATABASE_URL"},
		"cors.allowed_origins":          {"CORS_ALLOWED_ORIGINS"},
		"cors.trusted_proxies":          {"TRUSTED_PROXIES", "CORS_TRUSTED_PROXIES"},
		"rate_limit.upload_per_min":     {"UPLOAD_RATE_LIMIT_PER_MIN"},
		"rate_limit.rsvp_per_min":       {"RSVP_RATE_LIMIT_PER_MIN"},
		"media.supabase_url":            {"SUPABASE_URL"},
		"media.supabase_secret_key":     {"SUPABASE_SECRET_KEY"},
		"media.supabase_storage_bucket": {"SUPABASE_STORAGE_BUCKET"},
		"media.supabase_public_base_url": {"SUPABASE_PUBLIC_BASE_URL"},
		"media.local_dir":               {"LOCAL_MEDIA_DIR"},
		"media.local_base_url":          {"LOCAL_MEDIA_BASE_URL"},
		"clerk.jwks_url":                {"CLERK_JWKS_URL"},
		"clerk.issuer":                  {"CLERK_ISSUER"},
		"clerk.authorized_parties":      {"CLERK_AUTHORIZED_PARTIES"},
	}
	for key, envNames := range envBindings {
		args := append([]string{key}, envNames...)
		if err := v.BindEnv(args...); err != nil {
			return nil, fmt.Errorf("bind env for %s: %w", key, err)
		}
	}

	cfg := &Config{}
	decodeHook := viper.DecodeHook(mapstructure.ComposeDecodeHookFunc(
		expandEnvDecodeHook(),
		mapstructure.StringToTimeDurationHookFunc(),
		mapstructure.StringToSliceHookFunc(","),
	))
	if err := v.Unmarshal(cfg, decodeHook); err != nil {
		return nil, fmt.Errorf("decode config: %w", err)
	}

	cfg.normalize()
	return cfg, nil
}

var envPlaceholderPattern = regexp.MustCompile(`\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-(.*?))?\}`)

// expandEnvString resolves ${VAR} and ${VAR:-default} placeholders from the
// process environment (which includes values loaded from .env and Infisical).
func expandEnvString(raw string) string {
	if !strings.Contains(raw, "${") {
		return raw
	}
	return envPlaceholderPattern.ReplaceAllStringFunc(raw, func(match string) string {
		parts := envPlaceholderPattern.FindStringSubmatch(match)
		if len(parts) < 2 {
			return match
		}
		key := parts[1]
		if val, ok := os.LookupEnv(key); ok && val != "" {
			return val
		}
		if len(parts) >= 3 {
			return parts[2]
		}
		return ""
	})
}

// expandEnvDecodeHook expands ${VAR} and ${VAR:-default} in YAML string values
// after YAML parsing so secrets containing ':', '#', or quotes cannot break
// YAML syntax, while still allowing downstream hooks to parse bool/int/duration.
func expandEnvDecodeHook() mapstructure.DecodeHookFunc {
	return func(from reflect.Type, _ reflect.Type, data any) (any, error) {
		if from.Kind() != reflect.String {
			return data, nil
		}
		s, ok := data.(string)
		if !ok {
			return data, nil
		}
		return expandEnvString(s), nil
	}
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
	c.Server.Address = strings.TrimSpace(c.Server.Address)
	c.Server.Port = strings.TrimSpace(c.Server.Port)
	if c.Server.Port == "" {
		c.Server.Port = "8080"
	}
	if c.Server.ReadHeaderTimeout <= 0 {
		c.Server.ReadHeaderTimeout = 10 * time.Second
	}
	if c.Server.ReadTimeout <= 0 {
		c.Server.ReadTimeout = 30 * time.Second
	}
	if c.Server.WriteTimeout <= 0 {
		c.Server.WriteTimeout = 30 * time.Second
	}
	if c.Server.IdleTimeout <= 0 {
		c.Server.IdleTimeout = 60 * time.Second
	}
	if c.Grace.ShutdownTimeout <= 0 {
		c.Grace.ShutdownTimeout = 10 * time.Second
	}
	if c.Log.Audit.MaxBodyBytes <= 0 {
		c.Log.Audit.MaxBodyBytes = 4096
	}
	if c.RateLimit.UploadPerMin <= 0 {
		c.RateLimit.UploadPerMin = 10
	}
	if c.RateLimit.RSVPPerMin <= 0 {
		c.RateLimit.RSVPPerMin = 20
	}
	c.Database.URL = strings.TrimSpace(c.Database.URL)
	c.CORS.AllowedOrigins = strings.TrimSpace(c.CORS.AllowedOrigins)
	c.CORS.TrustedProxies = strings.TrimSpace(c.CORS.TrustedProxies)
	c.Media.SupabaseURL = strings.TrimSpace(c.Media.SupabaseURL)
	c.Media.SupabaseSecretKey = strings.TrimSpace(c.Media.SupabaseSecretKey)
	c.Media.SupabaseStorageBucket = strings.TrimSpace(c.Media.SupabaseStorageBucket)
	if c.Media.SupabaseStorageBucket == "" {
		c.Media.SupabaseStorageBucket = "service-postcard-media"
	}
	c.Media.SupabasePublicBaseURL = strings.TrimSpace(c.Media.SupabasePublicBaseURL)
	c.Media.LocalDir = strings.TrimSpace(c.Media.LocalDir)
	if c.Media.LocalDir == "" {
		c.Media.LocalDir = "./data/uploads"
	}
	c.Media.LocalBaseURL = strings.TrimSpace(c.Media.LocalBaseURL)
	c.Clerk.JWKSURL = strings.TrimSpace(c.Clerk.JWKSURL)
	c.Clerk.Issuer = strings.TrimSpace(c.Clerk.Issuer)
	c.Clerk.AuthorizedParties = strings.TrimSpace(c.Clerk.AuthorizedParties)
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
