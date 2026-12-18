package media

import (
	"bytes"
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/google/uuid"
)

// ObjectStore persists sanitized images and returns their public URL on an isolated origin.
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

type R2Config struct {
	AccountID       string
	AccessKeyID     string
	SecretAccessKey string
	BucketName      string
	PublicBaseURL   string
}

type R2Store struct {
	client        *s3.Client
	bucket        string
	publicBaseURL string
}

func NewR2Store(ctx context.Context, cfg R2Config) (*R2Store, error) {
	if cfg.AccountID == "" || cfg.AccessKeyID == "" || cfg.SecretAccessKey == "" || cfg.BucketName == "" || cfg.PublicBaseURL == "" {
		return nil, fmt.Errorf("incomplete R2 configuration")
	}

	endpoint := fmt.Sprintf("https://%s.r2.cloudflarestorage.com", cfg.AccountID)
	awsCfg, err := config.LoadDefaultConfig(
		ctx,
		config.WithCredentialsProvider(credentials.NewStaticCredentialsProvider(cfg.AccessKeyID, cfg.SecretAccessKey, "")),
		config.WithRegion("auto"),
	)
	if err != nil {
		return nil, fmt.Errorf("load aws config for R2: %w", err)
	}

	client := s3.NewFromConfig(awsCfg, func(o *s3.Options) {
		o.BaseEndpoint = aws.String(endpoint)
		o.UsePathStyle = true
	})

	return &R2Store{
		client:        client,
		bucket:        cfg.BucketName,
		publicBaseURL: strings.TrimRight(cfg.PublicBaseURL, "/"),
	}, nil
}

func (r *R2Store) Put(ctx context.Context, key string, data []byte, contentType string) (string, error) {
	_, err := r.client.PutObject(ctx, &s3.PutObjectInput{
		Bucket:       aws.String(r.bucket),
		Key:          aws.String(key),
		Body:         bytes.NewReader(data),
		ContentType:  aws.String(contentType),
		CacheControl: aws.String("public, max-age=31536000, immutable"),
		Metadata: map[string]string{
			"x-content-type-options": "nosniff",
		},
	})
	if err != nil {
		return "", fmt.Errorf("put object to R2: %w", err)
	}
	return r.publicBaseURL + "/" + strings.TrimLeft(key, "/"), nil
}

// LocalDiskStore stores sanitized images on local disk for development when R2 is not configured.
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
