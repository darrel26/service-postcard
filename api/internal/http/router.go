package httpapi

import (
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/service-postcard/api/internal/media"
	"github.com/service-postcard/api/internal/store"
)

type Config struct {
	Store           *store.Store
	MediaStore      media.ObjectStore
	TokenVerifier   TokenVerifier
	LocalMediaDir   string
	AllowedOrigins  []string
	UploadRateLimit int
	UploadWindow    time.Duration
}

type PostcardContent struct {
	Title         string `json:"title"`
	Message       string `json:"message"`
	SenderName    string `json:"senderName"`
	RecipientName string `json:"recipientName,omitempty"`
	EventDate     string `json:"eventDate,omitempty"`
	Location      string `json:"location,omitempty"`
}

type createPostcardRequest struct {
	Mode     string          `json:"mode"`
	Theme    json.RawMessage `json:"theme"`
	Content  PostcardContent `json:"content"`
	PhotoURL string          `json:"photoUrl,omitempty"`
}

type createPostcardResponse struct {
	Postcard  *store.Postcard `json:"postcard"`
	Slug      string          `json:"slug"`
	HostToken string          `json:"hostToken"`
}

type createRSVPRequest struct {
	GuestName string `json:"guestName"`
	Status    string `json:"status"`
	Note      string `json:"note,omitempty"`
}

type managePostcardResponse struct {
	Postcard *store.Postcard   `json:"postcard"`
	Summary  store.RSVPSummary `json:"summary"`
	RSVPs    []store.RSVP      `json:"rsvps"`
}

type uploadResponse struct {
	URL         string `json:"url"`
	ContentType string `json:"contentType"`
	Width       int    `json:"width"`
	Height      int    `json:"height"`
}

type errorResponse struct {
	Error string `json:"error"`
}

type server struct {
	store          *store.Store
	mediaStore     media.ObjectStore
	tokenVerifier  TokenVerifier
	localMediaDir  string
	allowedOrigins map[string]bool
	allowAllOrigin bool
	uploadLimiter  *IPRateLimiter
}

// NewRouter constructs the HTTP handler for the service-postcard API.
func NewRouter(cfg Config) http.Handler {
	origins := make(map[string]bool, len(cfg.AllowedOrigins))
	allowAll := false
	for _, o := range cfg.AllowedOrigins {
		trimmed := strings.TrimSpace(o)
		if trimmed == "*" {
			allowAll = true
		} else if trimmed != "" {
			origins[trimmed] = true
		}
	}
	if len(origins) == 0 && !allowAll {
		origins["http://localhost:3000"] = true
	}

	s := &server{
		store:          cfg.Store,
		mediaStore:     cfg.MediaStore,
		tokenVerifier:  cfg.TokenVerifier,
		localMediaDir:  cfg.LocalMediaDir,
		allowedOrigins: origins,
		allowAllOrigin: allowAll,
		uploadLimiter:  NewIPRateLimiter(cfg.UploadRateLimit, cfg.UploadWindow),
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", s.handleHealth)
	mux.HandleFunc("GET /api/v1/catalog", s.handleGetCatalog)

	// Authenticated partyholder routes
	mux.HandleFunc("POST /api/v1/postcards", s.requireAuth(s.handleCreatePostcard))
	mux.HandleFunc("GET /api/v1/me/postcards", s.requireAuth(s.handleListMyPostcards))
	mux.HandleFunc("POST /api/v1/uploads", s.requireAuth(s.handleUpload))

	// Public attender routes (and hybrid owner/admin/legacy-token manage route)
	mux.HandleFunc("GET /api/v1/postcards/{slug}", s.handleGetPostcard)
	mux.HandleFunc("POST /api/v1/postcards/{slug}/rsvps", s.handleCreateRSVP)
	mux.HandleFunc("GET /api/v1/postcards/{slug}/manage", s.handleManagePostcard)

	// Admin-only backoffice routes
	mux.HandleFunc("GET /api/v1/admin/fonts", s.requireAdmin(s.handleAdminListFonts))
	mux.HandleFunc("POST /api/v1/admin/fonts", s.requireAdmin(s.handleAdminCreateFont))
	mux.HandleFunc("PUT /api/v1/admin/fonts/{id}", s.requireAdmin(s.handleAdminUpdateFont))
	mux.HandleFunc("DELETE /api/v1/admin/fonts/{id}", s.requireAdmin(s.handleAdminDeleteFont))

	mux.HandleFunc("GET /api/v1/admin/sticker-packs", s.requireAdmin(s.handleAdminListStickerPacks))
	mux.HandleFunc("POST /api/v1/admin/sticker-packs", s.requireAdmin(s.handleAdminCreateStickerPack))
	mux.HandleFunc("PUT /api/v1/admin/sticker-packs/{id}", s.requireAdmin(s.handleAdminUpdateStickerPack))
	mux.HandleFunc("DELETE /api/v1/admin/sticker-packs/{id}", s.requireAdmin(s.handleAdminDeleteStickerPack))
	mux.HandleFunc("POST /api/v1/admin/sticker-packs/{id}/stickers", s.requireAdmin(s.handleAdminCreateSticker))
	mux.HandleFunc("PUT /api/v1/admin/stickers/{id}", s.requireAdmin(s.handleAdminUpdateSticker))
	mux.HandleFunc("DELETE /api/v1/admin/stickers/{id}", s.requireAdmin(s.handleAdminDeleteSticker))

	mux.HandleFunc("GET /api/v1/admin/themes", s.requireAdmin(s.handleAdminListThemes))
	mux.HandleFunc("POST /api/v1/admin/themes", s.requireAdmin(s.handleAdminCreateTheme))
	mux.HandleFunc("PUT /api/v1/admin/themes/{id}", s.requireAdmin(s.handleAdminUpdateTheme))
	mux.HandleFunc("DELETE /api/v1/admin/themes/{id}", s.requireAdmin(s.handleAdminDeleteTheme))

	mux.HandleFunc("POST /api/v1/admin/uploads/image", s.requireAdmin(s.handleAdminUploadImage))
	mux.HandleFunc("POST /api/v1/admin/uploads/font", s.requireAdmin(s.handleAdminUploadFont))
	mux.HandleFunc("POST /api/v1/admin/uploads/audio", s.requireAdmin(s.handleAdminUploadAudio))

	if cfg.LocalMediaDir != "" {
		mux.HandleFunc("GET /media/{path...}", s.handleServeLocalMedia)
	}

	return s.withMiddleware(mux)
}

func (s *server) withMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")

		origin := r.Header.Get("Origin")
		if origin != "" && (s.allowAllOrigin || s.allowedOrigins[origin]) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Host-Token")
		}

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}

		next.ServeHTTP(w, r)
	})
}

func (s *server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *server) handleCreatePostcard(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20) // 1 MB JSON cap
	var req createPostcardRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON request body")
		return
	}

	if req.Mode != store.ModePersonal && req.Mode != store.ModeGroup {
		writeError(w, http.StatusBadRequest, "mode must be 'personal' or 'group'")
		return
	}

	req.Content.Title = strings.TrimSpace(req.Content.Title)
	req.Content.Message = strings.TrimSpace(req.Content.Message)
	req.Content.SenderName = strings.TrimSpace(req.Content.SenderName)
	req.Content.RecipientName = strings.TrimSpace(req.Content.RecipientName)
	req.Content.EventDate = strings.TrimSpace(req.Content.EventDate)
	req.Content.Location = strings.TrimSpace(req.Content.Location)
	req.PhotoURL = strings.TrimSpace(req.PhotoURL)

	if req.Content.Title == "" {
		writeError(w, http.StatusBadRequest, "title is required")
		return
	}
	if len(req.Content.Title) > 140 {
		writeError(w, http.StatusBadRequest, "title must be 140 characters or fewer")
		return
	}
	if req.Content.Message == "" {
		writeError(w, http.StatusBadRequest, "message is required")
		return
	}
	if len(req.Content.Message) > 2000 {
		writeError(w, http.StatusBadRequest, "message must be 2000 characters or fewer")
		return
	}
	if len(req.Content.SenderName) > 100 || len(req.Content.RecipientName) > 100 {
		writeError(w, http.StatusBadRequest, "sender and recipient names must be 100 characters or fewer")
		return
	}
	if len(req.Content.EventDate) > 100 || len(req.Content.Location) > 200 {
		writeError(w, http.StatusBadRequest, "event date or location exceeds maximum length")
		return
	}
	if req.PhotoURL != "" {
		parsed, err := url.Parse(req.PhotoURL)
		if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
			writeError(w, http.StatusBadRequest, "photoUrl must be a valid http(s) URL")
			return
		}
	}

	if len(req.Theme) == 0 || !json.Valid(req.Theme) {
		req.Theme = json.RawMessage(`{}`)
	}
	if err := validatePlacedStickers(req.Theme); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	user, _ := AuthUserFromContext(r.Context())
	ownerID := ""
	if user != nil {
		ownerID = user.UserID
	}

	contentBytes, err := json.Marshal(req.Content)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to encode postcard content")
		return
	}

	slug, err := store.GenerateSlug()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to generate postcard link")
		return
	}
	rawToken, tokenHash, err := store.GenerateHostToken()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to generate host token")
		return
	}

	card := &store.Postcard{
		ID:            uuid.NewString(),
		Slug:          slug,
		Mode:          req.Mode,
		ThemeJSON:     req.Theme,
		ContentJSON:   contentBytes,
		PhotoURL:      req.PhotoURL,
		OwnerUserID:   ownerID,
		HostTokenHash: tokenHash,
		CreatedAt:     time.Now().UTC(),
	}

	if err := s.store.CreatePostcard(r.Context(), card); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to persist postcard")
		return
	}

	writeJSON(w, http.StatusCreated, createPostcardResponse{
		Postcard:  card,
		Slug:      card.Slug,
		HostToken: rawToken,
	})
}

func (s *server) handleGetPostcard(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	if slug == "" {
		writeError(w, http.StatusNotFound, "postcard not found")
		return
	}

	card, err := s.store.GetPostcardBySlug(r.Context(), slug)
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, http.StatusNotFound, "postcard not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load postcard")
		return
	}

	writeJSON(w, http.StatusOK, card)
}

func (s *server) handleCreateRSVP(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	card, err := s.store.GetPostcardBySlug(r.Context(), slug)
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, http.StatusNotFound, "postcard not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load postcard")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 64<<10) // 64 KB cap
	var req createRSVPRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON request body")
		return
	}

	req.GuestName = strings.TrimSpace(req.GuestName)
	req.Status = strings.TrimSpace(req.Status)
	req.Note = strings.TrimSpace(req.Note)

	if req.GuestName == "" {
		writeError(w, http.StatusBadRequest, "guestName is required")
		return
	}
	if len(req.GuestName) > 100 {
		writeError(w, http.StatusBadRequest, "guestName must be 100 characters or fewer")
		return
	}
	if req.Status != store.RSVPStatusGoing && req.Status != store.RSVPStatusMaybe && req.Status != store.RSVPStatusDeclined {
		writeError(w, http.StatusBadRequest, "status must be 'going', 'maybe', or 'declined'")
		return
	}
	if len(req.Note) > 500 {
		writeError(w, http.StatusBadRequest, "note must be 500 characters or fewer")
		return
	}

	rsvp := &store.RSVP{
		ID:         uuid.NewString(),
		PostcardID: card.ID,
		GuestName:  req.GuestName,
		Status:     req.Status,
		Note:       req.Note,
		CreatedAt:  time.Now().UTC(),
	}

	if err := s.store.CreateRSVP(r.Context(), rsvp); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save RSVP")
		return
	}

	writeJSON(w, http.StatusCreated, rsvp)
}

func (s *server) handleManagePostcard(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	card, err := s.store.GetPostcardBySlug(r.Context(), slug)
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, http.StatusNotFound, "postcard not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load postcard")
		return
	}

	authorized := false
	hasAuthUser := false
	if user, err := s.authenticateRequest(r); err == nil && user != nil {
		hasAuthUser = true
		if user.IsAdmin() || (card.OwnerUserID != "" && card.OwnerUserID == user.UserID) {
			authorized = true
		}
	}

	if !authorized {
		token := strings.TrimSpace(r.Header.Get("X-Host-Token"))
		if token == "" {
			token = strings.TrimSpace(r.URL.Query().Get("token"))
		}
		if store.VerifyHostToken(token, card.HostTokenHash) {
			authorized = true
		}
	}

	if !authorized {
		if hasAuthUser {
			writeError(w, http.StatusForbidden, "you do not have permission to manage this postcard")
		} else {
			writeError(w, http.StatusUnauthorized, "invalid or missing credentials")
		}
		return
	}

	rsvps, err := s.store.ListRSVPsByPostcardID(r.Context(), card.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load RSVPs")
		return
	}

	writeJSON(w, http.StatusOK, managePostcardResponse{
		Postcard: card,
		Summary:  store.SummarizeRSVPs(rsvps),
		RSVPs:    rsvps,
	})
}

func (s *server) handleUpload(w http.ResponseWriter, r *http.Request) {
	if s.mediaStore == nil {
		writeError(w, http.StatusServiceUnavailable, "media storage is not configured")
		return
	}

	clientIP := extractClientIP(r)
	if !s.uploadLimiter.Allow(clientIP) {
		writeError(w, http.StatusTooManyRequests, "upload rate limit exceeded; please try again shortly")
		return
	}

	// Hard cap body at 5 MB + 64 KB multipart framing overhead.
	r.Body = http.MaxBytesReader(w, r.Body, media.MaxUploadBytes+64*1024)

	var reader io.Reader
	ct := r.Header.Get("Content-Type")
	if strings.HasPrefix(ct, "multipart/form-data") {
		if err := r.ParseMultipartForm(media.MaxUploadBytes); err != nil {
			var maxBytesErr *http.MaxBytesError
			if errors.As(err, &maxBytesErr) {
				writeError(w, http.StatusRequestEntityTooLarge, media.ErrFileTooLarge.Error())
				return
			}
			writeError(w, http.StatusBadRequest, "invalid multipart upload")
			return
		}
		file, _, err := r.FormFile("file")
		if err != nil {
			writeError(w, http.StatusBadRequest, "missing 'file' form field")
			return
		}
		defer file.Close()
		reader = file
	} else {
		reader = r.Body
	}

	sanitized, err := media.ReadAndSanitize(reader)
	if err != nil {
		var maxBytesErr *http.MaxBytesError
		switch {
		case errors.As(err, &maxBytesErr), errors.Is(err, media.ErrFileTooLarge):
			writeError(w, http.StatusRequestEntityTooLarge, media.ErrFileTooLarge.Error())
		case errors.Is(err, media.ErrUnsupportedMediaType):
			writeError(w, http.StatusUnsupportedMediaType, media.ErrUnsupportedMediaType.Error())
		case errors.Is(err, media.ErrImageDimensions), errors.Is(err, media.ErrInvalidImage):
			writeError(w, http.StatusBadRequest, err.Error())
		default:
			writeError(w, http.StatusBadRequest, "failed to process uploaded image")
		}
		return
	}

	key := media.NewObjectKey(sanitized.Ext)
	publicURL, err := s.mediaStore.Put(r.Context(), key, sanitized.Data, sanitized.ContentType)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to store sanitized image")
		return
	}

	writeJSON(w, http.StatusCreated, uploadResponse{
		URL:         publicURL,
		ContentType: sanitized.ContentType,
		Width:       sanitized.Width,
		Height:      sanitized.Height,
	})
}

func (s *server) handleServeLocalMedia(w http.ResponseWriter, r *http.Request) {
	rel := filepath.Clean(r.PathValue("path"))
	if rel == "." || strings.HasPrefix(rel, "..") || filepath.IsAbs(rel) {
		http.NotFound(w, r)
		return
	}
	fullPath := filepath.Join(s.localMediaDir, rel)
	data, err := os.ReadFile(fullPath)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	w.Header().Set("Content-Type", contentTypeForExt(filepath.Ext(fullPath), data))
	_, _ = w.Write(data)
}

func contentTypeForExt(ext string, data []byte) string {
	switch strings.ToLower(ext) {
	case ".woff2":
		return "font/woff2"
	case ".mp3":
		return "audio/mpeg"
	case ".ogg":
		return "audio/ogg"
	case ".m4a":
		return "audio/mp4"
	case ".png":
		return "image/png"
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".webp":
		return "image/webp"
	default:
		return http.DetectContentType(data)
	}
}

func extractClientIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		first := strings.TrimSpace(strings.Split(xff, ",")[0])
		if first != "" {
			return first
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil && host != "" {
		return host
	}
	return r.RemoteAddr
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, errorResponse{Error: msg})
}
