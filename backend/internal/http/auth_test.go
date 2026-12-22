package httpapi

import (
	"context"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"math/big"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func signTestJWT(t *testing.T, priv *rsa.PrivateKey, kid string, claims map[string]any) string {
	t.Helper()
	hdrBytes, err := json.Marshal(map[string]string{
		"alg": "RS256",
		"typ": "JWT",
		"kid": kid,
	})
	if err != nil {
		t.Fatalf("marshal header: %v", err)
	}
	claimsBytes, err := json.Marshal(claims)
	if err != nil {
		t.Fatalf("marshal claims: %v", err)
	}
	signingInput := base64.RawURLEncoding.EncodeToString(hdrBytes) + "." + base64.RawURLEncoding.EncodeToString(claimsBytes)
	digest := sha256.Sum256([]byte(signingInput))
	sig, err := rsa.SignPKCS1v15(rand.Reader, priv, crypto.SHA256, digest[:])
	if err != nil {
		t.Fatalf("sign jwt: %v", err)
	}
	return signingInput + "." + base64.RawURLEncoding.EncodeToString(sig)
}

func newTestJWKSServer(t *testing.T, pub *rsa.PublicKey, kid string) *httptest.Server {
	t.Helper()
	eBytes := big.NewInt(int64(pub.E)).Bytes()
	payload := map[string]any{
		"keys": []map[string]string{
			{
				"kty": "RSA",
				"kid": kid,
				"use": "sig",
				"alg": "RS256",
				"n":   base64.RawURLEncoding.EncodeToString(pub.N.Bytes()),
				"e":   base64.RawURLEncoding.EncodeToString(eBytes),
			},
		},
	}
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(payload)
	}))
}

func TestJWKSVerifier_VerifyTokens(t *testing.T) {
	priv, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatalf("generate rsa key: %v", err)
	}
	otherPriv, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatalf("generate other rsa key: %v", err)
	}

	jwksSrv := newTestJWKSServer(t, &priv.PublicKey, "key-1")
	defer jwksSrv.Close()

	now := time.Unix(1700000000, 0)
	verifier, err := NewJWKSVerifier(JWKSConfig{
		JWKSURL:    jwksSrv.URL,
		Issuer:     "https://clerk.example.com",
		HTTPClient: jwksSrv.Client(),
		Now:        func() time.Time { return now },
	})
	if err != nil {
		t.Fatalf("new jwks verifier: %v", err)
	}

	ctx := context.Background()

	t.Run("missing token", func(t *testing.T) {
		_, err := verifier.VerifyToken(ctx, "")
		if !errors.Is(err, ErrMissingToken) {
			t.Fatalf("expected ErrMissingToken, got %v", err)
		}
	})

	t.Run("malformed token", func(t *testing.T) {
		_, err := verifier.VerifyToken(ctx, "not-a-jwt")
		if !errors.Is(err, ErrInvalidToken) {
			t.Fatalf("expected ErrInvalidToken, got %v", err)
		}
	})

	t.Run("expired token", func(t *testing.T) {
		tok := signTestJWT(t, priv, "key-1", map[string]any{
			"sub": "user_1",
			"iss": "https://clerk.example.com",
			"exp": now.Add(-2 * time.Minute).Unix(),
		})
		_, err := verifier.VerifyToken(ctx, tok)
		if !errors.Is(err, ErrExpiredToken) {
			t.Fatalf("expected ErrExpiredToken, got %v", err)
		}
	})

	t.Run("wrong signing key", func(t *testing.T) {
		tok := signTestJWT(t, otherPriv, "key-1", map[string]any{
			"sub": "user_1",
			"iss": "https://clerk.example.com",
			"exp": now.Add(5 * time.Minute).Unix(),
		})
		_, err := verifier.VerifyToken(ctx, tok)
		if !errors.Is(err, ErrInvalidToken) {
			t.Fatalf("expected ErrInvalidToken, got %v", err)
		}
	})

	t.Run("wrong issuer", func(t *testing.T) {
		tok := signTestJWT(t, priv, "key-1", map[string]any{
			"sub": "user_1",
			"iss": "https://evil.example.com",
			"exp": now.Add(5 * time.Minute).Unix(),
		})
		_, err := verifier.VerifyToken(ctx, tok)
		if !errors.Is(err, ErrInvalidToken) {
			t.Fatalf("expected ErrInvalidToken, got %v", err)
		}
	})

	t.Run("valid partyholder token defaults role", func(t *testing.T) {
		tok := signTestJWT(t, priv, "key-1", map[string]any{
			"sub": "user_party_1",
			"iss": "https://clerk.example.com",
			"exp": now.Add(5 * time.Minute).Unix(),
		})
		user, err := verifier.VerifyToken(ctx, tok)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if user.UserID != "user_party_1" || user.Role != RolePartyholder || user.IsAdmin() {
			t.Fatalf("unexpected user: %+v", user)
		}
	})

	t.Run("valid admin token", func(t *testing.T) {
		tok := signTestJWT(t, priv, "key-1", map[string]any{
			"sub":  "user_admin_1",
			"iss":  "https://clerk.example.com",
			"exp":  now.Add(5 * time.Minute).Unix(),
			"role": "admin",
		})
		user, err := verifier.VerifyToken(ctx, tok)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if user.UserID != "user_admin_1" || user.Role != RoleAdmin || !user.IsAdmin() {
			t.Fatalf("unexpected user: %+v", user)
		}
	})
}

func TestJWKSVerifier_UnknownKidCooldownAndAzp(t *testing.T) {
	priv, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatalf("generate rsa key: %v", err)
	}
	fetches := 0
	eBytes := big.NewInt(int64(priv.PublicKey.E)).Bytes()
	payload := map[string]any{
		"keys": []map[string]string{
			{
				"kty": "RSA",
				"kid": "known-key",
				"use": "sig",
				"alg": "RS256",
				"n":   base64.RawURLEncoding.EncodeToString(priv.PublicKey.N.Bytes()),
				"e":   base64.RawURLEncoding.EncodeToString(eBytes),
			},
		},
	}
	jwksSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		fetches++
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(payload)
	}))
	defer jwksSrv.Close()

	now := time.Unix(1700000000, 0)
	verifier, err := NewJWKSVerifier(JWKSConfig{
		JWKSURL:           jwksSrv.URL,
		Issuer:            "https://clerk.example.com",
		AuthorizedParties: []string{"https://postcards.example.com"},
		HTTPClient:        jwksSrv.Client(),
		RefreshCooldown:   30 * time.Second,
		Now:               func() time.Time { return now },
	})
	if err != nil {
		t.Fatalf("new verifier: %v", err)
	}

	ctx := context.Background()
	for i := 0; i < 5; i++ {
		badKidTok := signTestJWT(t, priv, "unknown-kid-"+string(rune('a'+i)), map[string]any{
			"sub": "user_1",
			"iss": "https://clerk.example.com",
			"azp": "https://postcards.example.com",
			"exp": now.Add(5 * time.Minute).Unix(),
		})
		if _, err := verifier.VerifyToken(ctx, badKidTok); !errors.Is(err, ErrInvalidToken) {
			t.Fatalf("expected ErrInvalidToken for unknown kid, got %v", err)
		}
	}
	if fetches != 1 {
		t.Fatalf("expected cooldown to cap JWKS fetches to 1, got %d", fetches)
	}

	// Wrong azp must be rejected
	wrongAzp := signTestJWT(t, priv, "known-key", map[string]any{
		"sub": "user_1",
		"iss": "https://clerk.example.com",
		"azp": "https://other-app.example.com",
		"exp": now.Add(5 * time.Minute).Unix(),
	})
	if _, err := verifier.VerifyToken(ctx, wrongAzp); !errors.Is(err, ErrInvalidToken) {
		t.Fatalf("expected ErrInvalidToken for wrong azp, got %v", err)
	}

	// Matching azp must succeed
	goodAzp := signTestJWT(t, priv, "known-key", map[string]any{
		"sub": "user_1",
		"iss": "https://clerk.example.com",
		"azp": "https://postcards.example.com",
		"exp": now.Add(5 * time.Minute).Unix(),
	})
	if _, err := verifier.VerifyToken(ctx, goodAzp); err != nil {
		t.Fatalf("expected valid token with matching azp, got %v", err)
	}
}

type staticTestVerifier struct {
	tokens map[string]*AuthUser
}

func (s *staticTestVerifier) VerifyToken(_ context.Context, token string) (*AuthUser, error) {
	u, ok := s.tokens[token]
	if !ok {
		return nil, ErrInvalidToken
	}
	return u, nil
}

func TestRBACMiddleware(t *testing.T) {
	srv := &server{
		tokenVerifier: &staticTestVerifier{
			tokens: map[string]*AuthUser{
				"party-tok": {UserID: "user_p", Role: RolePartyholder},
				"admin-tok": {UserID: "user_a", Role: RoleAdmin},
			},
		},
	}

	authHandler := srv.requireAuth(func(w http.ResponseWriter, r *http.Request) {
		u, _ := AuthUserFromContext(r.Context())
		writeJSON(w, http.StatusOK, map[string]string{"userId": u.UserID, "role": u.Role})
	})
	adminHandler := srv.requireAdmin(func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"ok": "admin"})
	})

	// Missing token -> 401
	rec := httptest.NewRecorder()
	authHandler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/protected", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for missing token, got %d", rec.Code)
	}

	// Invalid token -> 401
	rec = httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/protected", nil)
	req.Header.Set("Authorization", "Bearer bad-tok")
	authHandler.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for invalid token, got %d", rec.Code)
	}

	// Partyholder on auth route -> 200
	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/protected", nil)
	req.Header.Set("Authorization", "Bearer party-tok")
	authHandler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for partyholder on auth route, got %d", rec.Code)
	}

	// Partyholder on admin route -> 403
	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/admin", nil)
	req.Header.Set("Authorization", "Bearer party-tok")
	adminHandler.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for partyholder on admin route, got %d", rec.Code)
	}

	// Admin on admin route -> 200
	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodGet, "/admin", nil)
	req.Header.Set("Authorization", "Bearer admin-tok")
	adminHandler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for admin on admin route, got %d", rec.Code)
	}
}
