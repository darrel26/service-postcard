package media

import (
	"bytes"
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestNewSupabaseStoreValidation(t *testing.T) {
	tests := []struct {
		name    string
		cfg     SupabaseConfig
		wantErr bool
	}{
		{
			name: "missing project url",
			cfg: SupabaseConfig{
				SecretKey:  "sb_secret_test",
				BucketName: "service-postcard-media",
			},
			wantErr: true,
		},
		{
			name: "missing secret key",
			cfg: SupabaseConfig{
				ProjectURL: "https://example.supabase.co",
				BucketName: "service-postcard-media",
			},
			wantErr: true,
		},
		{
			name: "missing bucket name",
			cfg: SupabaseConfig{
				ProjectURL: "https://example.supabase.co",
				SecretKey:  "sb_secret_test",
			},
			wantErr: true,
		},
		{
			name: "invalid project url scheme",
			cfg: SupabaseConfig{
				ProjectURL: "ftp://example.supabase.co",
				SecretKey:  "sb_secret_test",
				BucketName: "service-postcard-media",
			},
			wantErr: true,
		},
		{
			name: "invalid bucket name with slash",
			cfg: SupabaseConfig{
				ProjectURL: "https://example.supabase.co",
				SecretKey:  "sb_secret_test",
				BucketName: "bad/bucket",
			},
			wantErr: true,
		},
		{
			name: "invalid public base url",
			cfg: SupabaseConfig{
				ProjectURL:    "https://example.supabase.co",
				SecretKey:     "sb_secret_test",
				BucketName:    "service-postcard-media",
				PublicBaseURL: "not-a-url",
			},
			wantErr: true,
		},
		{
			name: "valid default public base url",
			cfg: SupabaseConfig{
				ProjectURL: "https://example.supabase.co/",
				SecretKey:  "sb_secret_test",
				BucketName: "service-postcard-media",
			},
			wantErr: false,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			st, err := NewSupabaseStore(tc.cfg)
			if tc.wantErr {
				if err == nil {
					t.Fatalf("expected error, got nil")
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if st.client == nil || st.client.Timeout != defaultSupabaseHTTPTimeout {
				t.Fatalf("expected default http client timeout %v, got %+v", defaultSupabaseHTTPTimeout, st.client)
			}
			wantPublic := "https://example.supabase.co/storage/v1/object/public/service-postcard-media"
			if st.publicBaseURL != wantPublic {
				t.Fatalf("publicBaseURL = %q, want %q", st.publicBaseURL, wantPublic)
			}
		})
	}
}

func TestSupabaseStorePutSuccess(t *testing.T) {
	payload := []byte("clean-webp-bytes")
	var (
		gotMethod      string
		gotPath        string
		gotAuth        string
		gotAPIKey      string
		gotContentType string
		gotCache       string
		gotUpsert      string
		gotBody        []byte
	)

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotMethod = r.Method
		gotPath = r.URL.Path
		gotAuth = r.Header.Get("Authorization")
		gotAPIKey = r.Header.Get("apikey")
		gotContentType = r.Header.Get("Content-Type")
		gotCache = r.Header.Get("Cache-Control")
		gotUpsert = r.Header.Get("x-upsert")
		gotBody, _ = io.ReadAll(r.Body)
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"Key":"service-postcard-media/uploads/abc.webp"}`))
	}))
	defer srv.Close()

	st, err := NewSupabaseStore(SupabaseConfig{
		ProjectURL: srv.URL,
		SecretKey:  "sb_secret_123",
		BucketName: "service-postcard-media",
		HTTPClient: srv.Client(),
	})
	if err != nil {
		t.Fatalf("NewSupabaseStore: %v", err)
	}

	gotURL, err := st.Put(context.Background(), "uploads/abc.webp", payload, "image/webp")
	if err != nil {
		t.Fatalf("Put: %v", err)
	}

	if gotMethod != http.MethodPost {
		t.Fatalf("method = %q, want POST", gotMethod)
	}
	if gotPath != "/storage/v1/object/service-postcard-media/uploads/abc.webp" {
		t.Fatalf("path = %q", gotPath)
	}
	if gotAuth != "Bearer sb_secret_123" {
		t.Fatalf("Authorization = %q", gotAuth)
	}
	if gotAPIKey != "sb_secret_123" {
		t.Fatalf("apikey = %q", gotAPIKey)
	}
	if gotContentType != "image/webp" {
		t.Fatalf("Content-Type = %q", gotContentType)
	}
	if gotCache != "public, max-age=31536000, immutable" {
		t.Fatalf("Cache-Control = %q", gotCache)
	}
	if gotUpsert != "false" {
		t.Fatalf("x-upsert = %q", gotUpsert)
	}
	if !bytes.Equal(gotBody, payload) {
		t.Fatalf("body = %q, want %q", gotBody, payload)
	}

	wantURL := srv.URL + "/storage/v1/object/public/service-postcard-media/uploads/abc.webp"
	if gotURL != wantURL {
		t.Fatalf("returned URL = %q, want %q", gotURL, wantURL)
	}
}

func TestSupabaseStorePutCustomPublicBaseURL(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()

	st, err := NewSupabaseStore(SupabaseConfig{
		ProjectURL:    srv.URL,
		SecretKey:     "sb_secret_123",
		BucketName:    "service-postcard-media",
		PublicBaseURL: "https://media.example.com/public/",
		HTTPClient:    srv.Client(),
	})
	if err != nil {
		t.Fatalf("NewSupabaseStore: %v", err)
	}

	gotURL, err := st.Put(context.Background(), "fonts/abc.woff2", []byte("wOF2"), "font/woff2")
	if err != nil {
		t.Fatalf("Put: %v", err)
	}
	wantURL := "https://media.example.com/public/fonts/abc.woff2"
	if gotURL != wantURL {
		t.Fatalf("returned URL = %q, want %q", gotURL, wantURL)
	}
}

func TestSupabaseStorePutRejectsInvalidKeys(t *testing.T) {
	st, err := NewSupabaseStore(SupabaseConfig{
		ProjectURL: "https://example.supabase.co",
		SecretKey:  "sb_secret_123",
		BucketName: "service-postcard-media",
	})
	if err != nil {
		t.Fatalf("NewSupabaseStore: %v", err)
	}

	for _, badKey := range []string{"", "/", "../secret.jpg", "uploads/../secret.jpg", "uploads//a.jpg", `uploads\a.jpg`} {
		if _, err := st.Put(context.Background(), badKey, []byte("x"), "image/jpeg"); err == nil {
			t.Errorf("expected error for key %q, got nil", badKey)
		}
	}
}

func TestSupabaseStorePutNon2xxError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusForbidden)
		_, _ = w.Write([]byte(`{"error":"Unauthorized","message":"invalid key"}`))
	}))
	defer srv.Close()

	st, err := NewSupabaseStore(SupabaseConfig{
		ProjectURL: srv.URL,
		SecretKey:  "sb_secret_bad",
		BucketName: "service-postcard-media",
		HTTPClient: srv.Client(),
	})
	if err != nil {
		t.Fatalf("NewSupabaseStore: %v", err)
	}

	_, err = st.Put(context.Background(), "uploads/abc.jpg", []byte("x"), "image/jpeg")
	if err == nil {
		t.Fatalf("expected error on 403 response")
	}
	if !strings.Contains(err.Error(), "status 403") || !strings.Contains(err.Error(), "Unauthorized") {
		t.Fatalf("unexpected error message: %v", err)
	}
}
