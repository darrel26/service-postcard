package httpapi

import (
	"context"
	"crypto"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net/http"
	"strings"
	"sync"
	"time"

	"go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp"
)

const (
	RoleAdmin       = "admin"
	RolePartyholder = "partyholder"
)

var (
	ErrMissingToken = errors.New("missing authorization token")
	ErrInvalidToken = errors.New("invalid authorization token")
	ErrExpiredToken = errors.New("authorization token expired")
)

// AuthUser represents an authenticated Clerk user extracted from a verified session JWT.
type AuthUser struct {
	UserID string
	Role   string
}

func (u *AuthUser) IsAdmin() bool {
	return u != nil && u.Role == RoleAdmin
}

// TokenVerifier validates a raw bearer JWT and returns the authenticated user.
type TokenVerifier interface {
	VerifyToken(ctx context.Context, token string) (*AuthUser, error)
}

type authContextKey struct{}

// WithAuthUser attaches an authenticated user to ctx.
func WithAuthUser(ctx context.Context, user *AuthUser) context.Context {
	return context.WithValue(ctx, authContextKey{}, user)
}

// AuthUserFromContext retrieves the authenticated user from ctx, if present.
func AuthUserFromContext(ctx context.Context) (*AuthUser, bool) {
	u, ok := ctx.Value(authContextKey{}).(*AuthUser)
	return u, ok && u != nil
}

// JWKSConfig configures Clerk JWKS RS256 verification.
type JWKSConfig struct {
	JWKSURL           string
	Issuer            string
	AuthorizedParties []string
	HTTPClient        *http.Client
	CacheTTL          time.Duration
	RefreshCooldown   time.Duration
	ClockSkew         time.Duration
	Now               func() time.Time
}

// JWKSVerifier verifies Clerk RS256 JWTs locally using cached JWKS public keys.
type JWKSVerifier struct {
	jwksURL           string
	issuer            string
	authorizedParties map[string]bool
	client            *http.Client
	cacheTTL          time.Duration
	refreshCooldown   time.Duration
	clockSkew         time.Duration
	now               func() time.Time

	refreshMu          sync.Mutex
	mu                 sync.RWMutex
	keys               map[string]*rsa.PublicKey
	fetchedAt          time.Time
	lastRefreshAttempt time.Time
}

func NewJWKSVerifier(cfg JWKSConfig) (*JWKSVerifier, error) {
	jwksURL := strings.TrimSpace(cfg.JWKSURL)
	if jwksURL == "" {
		return nil, errors.New("jwks url is required")
	}
	client := cfg.HTTPClient
	if client == nil {
		client = &http.Client{
			Timeout:   10 * time.Second,
			Transport: otelhttp.NewTransport(http.DefaultTransport),
		}
	}
	ttl := cfg.CacheTTL
	if ttl <= 0 {
		ttl = 5 * time.Minute
	}
	cooldown := cfg.RefreshCooldown
	if cooldown <= 0 {
		cooldown = 30 * time.Second
	}
	skew := cfg.ClockSkew
	if skew <= 0 {
		skew = 30 * time.Second
	}
	nowFn := cfg.Now
	if nowFn == nil {
		nowFn = time.Now
	}
	azpSet := make(map[string]bool, len(cfg.AuthorizedParties))
	for _, azp := range cfg.AuthorizedParties {
		trimmed := strings.TrimRight(strings.TrimSpace(azp), "/")
		if trimmed != "" {
			azpSet[trimmed] = true
		}
	}

	return &JWKSVerifier{
		jwksURL:           jwksURL,
		issuer:            strings.TrimRight(strings.TrimSpace(cfg.Issuer), "/"),
		authorizedParties: azpSet,
		client:            client,
		cacheTTL:          ttl,
		refreshCooldown:   cooldown,
		clockSkew:         skew,
		now:               nowFn,
		keys:              make(map[string]*rsa.PublicKey),
	}, nil
}

type jwtHeader struct {
	Alg string `json:"alg"`
	Kid string `json:"kid"`
	Typ string `json:"typ"`
}

type jwtClaims struct {
	Sub            string         `json:"sub"`
	Iss            string         `json:"iss"`
	Azp            string         `json:"azp"`
	Exp            int64          `json:"exp"`
	Nbf            int64          `json:"nbf"`
	Role           string         `json:"role"`
	PublicMetadata map[string]any `json:"public_metadata"`
	Metadata       map[string]any `json:"metadata"`
}

type jwksResponse struct {
	Keys []jwkKey `json:"keys"`
}

type jwkKey struct {
	Kty string `json:"kty"`
	Kid string `json:"kid"`
	Use string `json:"use"`
	Alg string `json:"alg"`
	N   string `json:"n"`
	E   string `json:"e"`
}

func (v *JWKSVerifier) VerifyToken(ctx context.Context, rawToken string) (*AuthUser, error) {
	rawToken = strings.TrimSpace(rawToken)
	if rawToken == "" {
		return nil, ErrMissingToken
	}

	parts := strings.Split(rawToken, ".")
	if len(parts) != 3 {
		return nil, fmt.Errorf("%w: malformed jwt", ErrInvalidToken)
	}

	headerBytes, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return nil, fmt.Errorf("%w: decode header", ErrInvalidToken)
	}
	var hdr jwtHeader
	if err := json.Unmarshal(headerBytes, &hdr); err != nil {
		return nil, fmt.Errorf("%w: parse header", ErrInvalidToken)
	}
	if hdr.Alg != "RS256" {
		return nil, fmt.Errorf("%w: unsupported alg %q", ErrInvalidToken, hdr.Alg)
	}

	pubKey, err := v.getPublicKey(ctx, hdr.Kid)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrInvalidToken, err)
	}

	sigBytes, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil {
		return nil, fmt.Errorf("%w: decode signature", ErrInvalidToken)
	}
	digest := sha256.Sum256([]byte(parts[0] + "." + parts[1]))
	if err := rsa.VerifyPKCS1v15(pubKey, crypto.SHA256, digest[:], sigBytes); err != nil {
		return nil, fmt.Errorf("%w: signature mismatch", ErrInvalidToken)
	}

	payloadBytes, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return nil, fmt.Errorf("%w: decode claims", ErrInvalidToken)
	}
	var claims jwtClaims
	if err := json.Unmarshal(payloadBytes, &claims); err != nil {
		return nil, fmt.Errorf("%w: parse claims", ErrInvalidToken)
	}

	nowUnix := v.now().Unix()
	skewSec := int64(v.clockSkew.Seconds())

	if claims.Exp == 0 || nowUnix > claims.Exp+skewSec {
		return nil, ErrExpiredToken
	}
	if claims.Nbf != 0 && nowUnix+skewSec < claims.Nbf {
		return nil, fmt.Errorf("%w: token not yet valid", ErrInvalidToken)
	}
	if v.issuer != "" && strings.TrimRight(strings.TrimSpace(claims.Iss), "/") != v.issuer {
		return nil, fmt.Errorf("%w: issuer mismatch", ErrInvalidToken)
	}
	if len(v.authorizedParties) > 0 {
		azp := strings.TrimRight(strings.TrimSpace(claims.Azp), "/")
		if azp == "" || !v.authorizedParties[azp] {
			return nil, fmt.Errorf("%w: unauthorized party", ErrInvalidToken)
		}
	}
	sub := strings.TrimSpace(claims.Sub)
	if sub == "" {
		return nil, fmt.Errorf("%w: missing subject", ErrInvalidToken)
	}

	role := extractRoleFromClaims(claims)
	return &AuthUser{
		UserID: sub,
		Role:   role,
	}, nil
}

func extractRoleFromClaims(claims jwtClaims) string {
	candidates := []string{strings.TrimSpace(claims.Role)}
	if v, ok := claims.PublicMetadata["role"].(string); ok {
		candidates = append(candidates, strings.TrimSpace(v))
	}
	if v, ok := claims.Metadata["role"].(string); ok {
		candidates = append(candidates, strings.TrimSpace(v))
	}
	for _, c := range candidates {
		if strings.EqualFold(c, RoleAdmin) {
			return RoleAdmin
		}
	}
	return RolePartyholder
}

func (v *JWKSVerifier) getPublicKey(ctx context.Context, kid string) (*rsa.PublicKey, error) {
	now := v.now()
	v.mu.RLock()
	fresh := !v.fetchedAt.IsZero() && now.Sub(v.fetchedAt) < v.cacheTTL
	key := v.lookupLocked(kid)
	recentlyAttempted := !v.lastRefreshAttempt.IsZero() && now.Sub(v.lastRefreshAttempt) < v.refreshCooldown
	v.mu.RUnlock()

	if fresh && key != nil {
		return key, nil
	}
	// Prevent unauthenticated JWKS refresh amplification via random unknown `kid` values.
	if key == nil && recentlyAttempted {
		return nil, fmt.Errorf("unknown signing key %q", kid)
	}

	v.refreshMu.Lock()
	defer v.refreshMu.Unlock()

	now = v.now()
	v.mu.RLock()
	fresh = !v.fetchedAt.IsZero() && now.Sub(v.fetchedAt) < v.cacheTTL
	key = v.lookupLocked(kid)
	recentlyAttempted = !v.lastRefreshAttempt.IsZero() && now.Sub(v.lastRefreshAttempt) < v.refreshCooldown
	v.mu.RUnlock()

	if fresh && key != nil {
		return key, nil
	}
	if key == nil && recentlyAttempted {
		return nil, fmt.Errorf("unknown signing key %q", kid)
	}

	v.mu.Lock()
	v.lastRefreshAttempt = now
	v.mu.Unlock()

	if err := v.refreshKeys(ctx); err != nil {
		// Fall back to stale cached key if available when JWKS fetch transiently fails.
		if key != nil {
			return key, nil
		}
		return nil, err
	}

	v.mu.RLock()
	defer v.mu.RUnlock()
	key = v.lookupLocked(kid)
	if key == nil {
		return nil, fmt.Errorf("unknown signing key %q", kid)
	}
	return key, nil
}

func (v *JWKSVerifier) lookupLocked(kid string) *rsa.PublicKey {
	if kid != "" {
		return v.keys[kid]
	}
	if len(v.keys) == 1 {
		for _, k := range v.keys {
			return k
		}
	}
	return nil
}

func (v *JWKSVerifier) refreshKeys(ctx context.Context) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, v.jwksURL, nil)
	if err != nil {
		return fmt.Errorf("build jwks request: %w", err)
	}
	resp, err := v.client.Do(req)
	if err != nil {
		return fmt.Errorf("fetch jwks: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("fetch jwks: status %d", resp.StatusCode)
	}

	var doc jwksResponse
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&doc); err != nil {
		return fmt.Errorf("decode jwks: %w", err)
	}

	parsed := make(map[string]*rsa.PublicKey, len(doc.Keys))
	for _, k := range doc.Keys {
		if k.Kty != "RSA" || k.N == "" || k.E == "" {
			continue
		}
		pub, err := parseRSAPublicKey(k.N, k.E)
		if err != nil {
			continue
		}
		parsed[k.Kid] = pub
	}
	if len(parsed) == 0 {
		return errors.New("jwks contained no valid RSA keys")
	}

	v.mu.Lock()
	v.keys = parsed
	v.fetchedAt = v.now()
	v.mu.Unlock()
	return nil
}

func parseRSAPublicKey(nStr, eStr string) (*rsa.PublicKey, error) {
	nBytes, err := base64.RawURLEncoding.DecodeString(nStr)
	if err != nil {
		return nil, err
	}
	eBytes, err := base64.RawURLEncoding.DecodeString(eStr)
	if err != nil {
		return nil, err
	}
	e := 0
	for _, b := range eBytes {
		e = (e << 8) | int(b)
	}
	if e <= 1 {
		return nil, errors.New("invalid rsa exponent")
	}
	return &rsa.PublicKey{
		N: new(big.Int).SetBytes(nBytes),
		E: e,
	}, nil
}

func extractBearerToken(r *http.Request) (string, bool) {
	auth := strings.TrimSpace(r.Header.Get("Authorization"))
	if auth == "" {
		return "", false
	}
	parts := strings.SplitN(auth, " ", 2)
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
		return "", false
	}
	tok := strings.TrimSpace(parts[1])
	if tok == "" {
		return "", false
	}
	return tok, true
}

func (s *server) authenticateRequest(r *http.Request) (*AuthUser, error) {
	tok, ok := extractBearerToken(r)
	if !ok {
		return nil, ErrMissingToken
	}
	if s.tokenVerifier == nil {
		return nil, ErrInvalidToken
	}
	return s.tokenVerifier.VerifyToken(r.Context(), tok)
}

func (s *server) requireAuth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		user, err := s.authenticateRequest(r)
		if err != nil {
			writeError(w, http.StatusUnauthorized, "authentication required")
			return
		}
		setAuditUser(r.Context(), user)
		next(w, r.WithContext(WithAuthUser(r.Context(), user)))
	}
}

func (s *server) requireAdmin(next http.HandlerFunc) http.HandlerFunc {
	return s.requireAuth(func(w http.ResponseWriter, r *http.Request) {
		user, ok := AuthUserFromContext(r.Context())
		if !ok || !user.IsAdmin() {
			writeError(w, http.StatusForbidden, "admin access required")
			return
		}
		next(w, r)
	})
}
