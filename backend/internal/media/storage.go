package media

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"
	"go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"
)

const (
	defaultSupabaseHTTPTimeout = 30 * time.Second
	maxSupabaseErrorBodyBytes  = 4096
)

// ObjectStore persists sanitized media assets and returns their public URL on an isolated origin.
type ObjectStore interface {
	Put(ctx context.Context, key string, data []byte, contentType string) (string, error)
}

// NewObjectKey returns a random UUID object key under uploads/ with no user-supplied path parts.
func NewObjectKey(ext string) string {
	return "uploads/" + uuid.NewString() + ext
}

// NewPrefixedObjectKey returns a random UUID object key under the given clean prefix.
func NewPrefixedObjectKey(prefix, ext string) string {
	cleanPrefix := strings.Trim(prefix, "/")
	if cleanPrefix == "" {
		cleanPrefix = "uploads"
	}
	return cleanPrefix + "/" + uuid.NewString() + ext
}

type SupabaseConfig struct {
	ProjectURL    string
	SecretKey     string
	BucketName    string
	PublicBaseURL string
	HTTPClient    *http.Client
}

type SupabaseStore struct {
	projectURL    string
	secretKey     string
	bucket        string
	publicBaseURL string
	client        *http.Client
}

func NewSupabaseStore(cfg SupabaseConfig) (*SupabaseStore, error) {
	projectURL := strings.TrimRight(strings.TrimSpace(cfg.ProjectURL), "/")
	secretKey := strings.TrimSpace(cfg.SecretKey)
	bucket := strings.TrimSpace(cfg.BucketName)
	publicBaseURL := strings.TrimRight(strings.TrimSpace(cfg.PublicBaseURL), "/")

	if projectURL == "" || secretKey == "" || bucket == "" {
		return nil, fmt.Errorf("incomplete Supabase Storage configuration")
	}

	if err := validateHTTPURL(projectURL); err != nil {
		return nil, fmt.Errorf("invalid Supabase project URL: %w", err)
	}
	if strings.ContainsAny(bucket, `/\`) || bucket == "." || bucket == ".." {
		return nil, fmt.Errorf("invalid Supabase storage bucket name")
	}

	if publicBaseURL != "" {
		if err := validateHTTPURL(publicBaseURL); err != nil {
			return nil, fmt.Errorf("invalid Supabase public base URL: %w", err)
		}
	} else {
		publicBaseURL = projectURL + "/storage/v1/object/public/" + url.PathEscape(bucket)
	}

	client := cfg.HTTPClient
	if client == nil {
		client = &http.Client{
			Timeout:   defaultSupabaseHTTPTimeout,
			Transport: otelhttp.NewTransport(http.DefaultTransport),
		}
	}

	return &SupabaseStore{
		projectURL:    projectURL,
		secretKey:     secretKey,
		bucket:        bucket,
		publicBaseURL: publicBaseURL,
		client:        client,
	}, nil
}

func (s *SupabaseStore) Put(ctx context.Context, key string, data []byte, contentType string) (string, error) {
	ctx, span := otel.Tracer("service-postcard/media").Start(ctx, "media.SupabaseStore.Put",
		trace.WithSpanKind(trace.SpanKindClient),
		trace.WithAttributes(
			attribute.String("storage.bucket", s.bucket),
			attribute.Int("storage.bytes", len(data)),
		),
	)
	defer span.End()

	escapedKey, err := cleanAndEscapeObjectKey(key)
	if err != nil {
		span.RecordError(err)
		span.SetStatus(codes.Error, err.Error())
		return "", err
	}

	endpoint := fmt.Sprintf("%s/storage/v1/object/%s/%s", s.projectURL, url.PathEscape(s.bucket), escapedKey)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(data))
	if err != nil {
		return "", fmt.Errorf("create Supabase Storage upload request: %w", err)
	}

	if strings.TrimSpace(contentType) == "" {
		contentType = "application/octet-stream"
	}
	req.Header.Set("Authorization", "Bearer "+s.secretKey)
	req.Header.Set("apikey", s.secretKey)
	req.Header.Set("Content-Type", contentType)
	req.Header.Set("Cache-Control", "public, max-age=31536000, immutable")
	req.Header.Set("x-upsert", "false")

	resp, err := s.client.Do(req)
	if err != nil {
		return "", fmt.Errorf("upload object to Supabase Storage: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < http.StatusOK || resp.StatusCode >= http.StatusMultipleChoices {
		errBody, _ := io.ReadAll(io.LimitReader(resp.Body, maxSupabaseErrorBodyBytes))
		msg := strings.TrimSpace(string(errBody))
		if msg != "" {
			return "", fmt.Errorf("put object to Supabase Storage: status %d: %s", resp.StatusCode, msg)
		}
		return "", fmt.Errorf("put object to Supabase Storage: status %d", resp.StatusCode)
	}

	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, maxSupabaseErrorBodyBytes))
	return s.publicBaseURL + "/" + escapedKey, nil
}

func validateHTTPURL(raw string) error {
	parsed, err := url.Parse(raw)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
		return fmt.Errorf("must be a valid http(s) URL")
	}
	return nil
}

func cleanAndEscapeObjectKey(key string) (string, error) {
	trimmed := strings.TrimLeft(strings.TrimSpace(key), "/")
	if trimmed == "" || strings.Contains(trimmed, `\`) {
		return "", fmt.Errorf("invalid object key")
	}
	parts := strings.Split(trimmed, "/")
	escaped := make([]string, 0, len(parts))
	for _, part := range parts {
		if part == "" || part == "." || part == ".." {
			return "", fmt.Errorf("invalid object key")
		}
		escaped = append(escaped, url.PathEscape(part))
	}
	return strings.Join(escaped, "/"), nil
}

// LocalDiskStore stores sanitized images on local disk for development when Supabase Storage is not configured.
type LocalDiskStore struct {
	dir           string
	publicBaseURL string
}

func NewLocalDiskStore(dir, publicBaseURL string) (*LocalDiskStore, error) {
	if dir == "" {
		dir = "./data/uploads"
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, fmt.Errorf("create local media dir: %w", err)
	}
	return &LocalDiskStore{
		dir:           dir,
		publicBaseURL: strings.TrimRight(publicBaseURL, "/"),
	}, nil
}

func (l *LocalDiskStore) Put(_ context.Context, key string, data []byte, _ string) (string, error) {
	cleanKey := filepath.Clean(strings.TrimLeft(key, "/"))
	if strings.HasPrefix(cleanKey, "..") {
		return "", fmt.Errorf("invalid object key")
	}
	fullPath := filepath.Join(l.dir, cleanKey)
	if err := os.MkdirAll(filepath.Dir(fullPath), 0o755); err != nil {
		return "", fmt.Errorf("create object parent dir: %w", err)
	}
	if err := os.WriteFile(fullPath, data, 0o644); err != nil {
		return "", fmt.Errorf("write local media file: %w", err)
	}
	return l.publicBaseURL + "/" + filepath.ToSlash(cleanKey), nil
}
