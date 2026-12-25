package httpapi

import (
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"time"

	"github.com/google/uuid"
	"github.com/service-postcard/api/internal/media"
	"github.com/service-postcard/api/internal/postcard"
	"github.com/service-postcard/api/internal/store"
)

type Config struct {
	Store            *store.Store
	MediaStore       media.ObjectStore
	TokenVerifier    TokenVerifier
	LocalMediaDir    string
	AllowedOrigins   []string
	TrustedProxies   []string
	UploadRateLimit  int
	UploadWindow     time.Duration
	RSVPRateLimit    int
	RSVPWindow       time.Duration
	MaxRSVPsPersonal  int
	MaxRSVPsGroup     int
	AuditMaxBodyBytes   int
	AuditRedactFields   []string
	RedactAuditPayloads *bool
	Draining            *atomic.Bool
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

type createRSVPResponse struct {
	*store.RSVP
	EditToken string `json:"editToken,omitempty"`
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

type server struct {
	store             *store.Store
	mediaStore        media.ObjectStore
	tokenVerifier     TokenVerifier
	localMediaDir     string
	allowedOrigins    map[string]bool
	allowAllOrigin    bool
	trustedProxies    []netip.Prefix
	uploadLimiter     *IPRateLimiter
	rsvpLimiter       *IPRateLimiter
	maxRSVPsPersonal  int
	maxRSVPsGroup     int
	auditMaxBodyBytes   int
	auditRedactFields   map[string]bool
	redactAuditPayloads bool
	draining            *atomic.Bool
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

	rsvpLimit := cfg.RSVPRateLimit
	if rsvpLimit <= 0 {
		rsvpLimit = 20
	}
	rsvpWindow := cfg.RSVPWindow
	if rsvpWindow <= 0 {
		rsvpWindow = time.Minute
	}
	maxPersonal := cfg.MaxRSVPsPersonal
	if maxPersonal <= 0 {
		maxPersonal = 20
	}
	maxGroup := cfg.MaxRSVPsGroup
	if maxGroup <= 0 {
		maxGroup = 500
	}

	auditMaxBody := cfg.AuditMaxBodyBytes
	if auditMaxBody <= 0 {
		auditMaxBody = defaultAuditMaxBodyBytes
	}
	redactPayloads := true
	if cfg.RedactAuditPayloads != nil {
		redactPayloads = *cfg.RedactAuditPayloads
	}

	s := &server{
		store:               cfg.Store,
		mediaStore:          cfg.MediaStore,
		tokenVerifier:       cfg.TokenVerifier,
		localMediaDir:       cfg.LocalMediaDir,
		allowedOrigins:      origins,
		allowAllOrigin:      allowAll,
		trustedProxies:      parseTrustedProxies(cfg.TrustedProxies),
		uploadLimiter:       NewIPRateLimiter(cfg.UploadRateLimit, cfg.UploadWindow),
		rsvpLimiter:         NewIPRateLimiter(rsvpLimit, rsvpWindow),
		maxRSVPsPersonal:    maxPersonal,
		maxRSVPsGroup:       maxGroup,
		auditMaxBodyBytes:   auditMaxBody,
		auditRedactFields:   buildRedactFieldSet(cfg.AuditRedactFields),
		redactAuditPayloads: redactPayloads,
		draining:            cfg.Draining,
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", s.handleHealth)
	mux.HandleFunc("GET /readyz", s.handleReady)
	mux.HandleFunc("GET /api/v1/catalog", s.handleGetCatalog)

	// Authenticated partyholder routes
	mux.HandleFunc("POST /api/v1/postcards", s.requireAuth(s.handleCreatePostcard))
	mux.HandleFunc("GET /api/v1/me/postcards", s.requireAuth(s.handleListMyPostcards))
	mux.HandleFunc("POST /api/v1/uploads", s.requireAuth(s.handleUpload))

	// Public attender routes (and hybrid owner/admin/legacy-token manage route)
	mux.HandleFunc("GET /api/v1/postcards/{slug}", s.handleGetPostcard)
	mux.HandleFunc("POST /api/v1/postcards/{slug}/rsvps", s.handleCreateRSVP)
	mux.HandleFunc("PUT /api/v1/postcards/{slug}/rsvps/{id}", s.handleUpdateRSVP)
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
	mux.HandleFunc("POST /api/v1/admin/uploads/video", s.requireAdmin(s.handleAdminUploadVideo))

	mux.HandleFunc("GET /api/v1/admin/postcards/{slug}", s.requireAdmin(s.handleAdminGetPostcard))
	mux.HandleFunc("PUT /api/v1/admin/postcards/{slug}/living-photo", s.requireAdmin(s.handleAdminUpdatePostcardLivingPhoto))

	if cfg.LocalMediaDir != "" {
		mux.HandleFunc("GET /media/{path...}", s.handleServeLocalMedia)
	}

	return s.withMiddleware(mux)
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
	if err := postcard.ValidateSnapshot(req.Theme); err != nil {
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

	// Omit ownerUserId from public unauthenticated postcard reads.
	publicCard := *card
	publicCard.OwnerUserID = ""

	// Resolve live Theme World revealScene at read time without mutating stored postcard rows.
	if themeSlug := postcard.ExtractThemeWorldSlug(card.ThemeJSON); themeSlug != "" {
		if tw, twErr := s.store.GetThemeWorldBySlug(r.Context(), themeSlug); twErr == nil && tw != nil {
			if rs := postcard.ExtractRevealScene(tw.Config); len(rs) > 0 {
				publicCard.RevealScene = rs
			}
		}
	}

	writeJSON(w, http.StatusOK, &publicCard)
}

func (s *server) handleCreateRSVP(w http.ResponseWriter, r *http.Request) {
	clientIP := s.extractClientIP(r)
	if !s.rsvpLimiter.Allow(clientIP) {
		writeError(w, http.StatusTooManyRequests, "RSVP rate limit exceeded; please try again shortly")
		return
	}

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

	maxRSVPs := s.maxRSVPsGroup
	if card.Mode == store.ModePersonal {
		maxRSVPs = s.maxRSVPsPersonal
	}
	existingCount, err := s.store.CountRSVPsByPostcardID(r.Context(), card.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to check RSVP capacity")
		return
	}
	if existingCount >= maxRSVPs {
		writeError(w, http.StatusConflict, "this postcard has reached its maximum number of responses")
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

	rawEditToken, editTokenHash, err := store.GenerateHostToken()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to generate RSVP edit token")
		return
	}

	rsvp := &store.RSVP{
		ID:            uuid.NewString(),
		PostcardID:    card.ID,
		GuestName:     req.GuestName,
		Status:        req.Status,
		Note:          req.Note,
		EditTokenHash: editTokenHash,
		CreatedAt:     time.Now().UTC(),
	}

	if err := s.store.CreateRSVP(r.Context(), rsvp); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save RSVP")
		return
	}

	writeJSON(w, http.StatusCreated, createRSVPResponse{
		RSVP:      rsvp,
		EditToken: rawEditToken,
	})
}

func (s *server) handleUpdateRSVP(w http.ResponseWriter, r *http.Request) {
	if !s.rsvpLimiter.Allow(s.extractClientIP(r)) {
		writeError(w, http.StatusTooManyRequests, "RSVP rate limit exceeded; please try again shortly")
		return
	}

	slug := r.PathValue("slug")
	rsvpID := strings.TrimSpace(r.PathValue("id"))
	if rsvpID == "" {
		writeError(w, http.StatusBadRequest, "rsvp id is required")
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

	existing, err := s.store.GetRSVPByID(r.Context(), rsvpID)
	if errors.Is(err, store.ErrNotFound) || (err == nil && existing.PostcardID != card.ID) {
		writeError(w, http.StatusNotFound, "RSVP not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load RSVP")
		return
	}

	editToken := strings.TrimSpace(r.Header.Get("X-RSVP-Edit-Token"))
	if !store.VerifyHostToken(editToken, existing.EditTokenHash) {
		writeError(w, http.StatusForbidden, "valid X-RSVP-Edit-Token header required to update RSVP")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 16<<10) // 16 KB cap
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

	existing.GuestName = req.GuestName
	existing.Status = req.Status
	existing.Note = req.Note

	if err := s.store.UpdateRSVP(r.Context(), existing); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusNotFound, "RSVP not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to update RSVP")
		return
	}

	writeJSON(w, http.StatusOK, existing)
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
		// Accept host token only via X-Host-Token header (never URL query strings)
		// to prevent secret leakage into access logs, proxy logs, and Referer headers.
		token := strings.TrimSpace(r.Header.Get("X-Host-Token"))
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

	clientIP := s.extractClientIP(r)
	if !s.uploadLimiter.Allow("ip:" + clientIP) {
		writeError(w, http.StatusTooManyRequests, "upload rate limit exceeded; please try again shortly")
		return
	}
	if user, ok := AuthUserFromContext(r.Context()); ok && user.UserID != "" {
		if !s.uploadLimiter.Allow("user:" + user.UserID) {
			writeError(w, http.StatusTooManyRequests, "upload rate limit exceeded; please try again shortly")
			return
		}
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

	sanitized, err := media.ReadAndSanitizeContext(r.Context(), reader)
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
	root, err := os.OpenRoot(s.localMediaDir)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer root.Close()

	f, err := root.Open(rel)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()

	info, err := f.Stat()
	if err != nil || info.IsDir() {
		http.NotFound(w, r)
		return
	}

	var sniff [512]byte
	n, _ := io.ReadFull(f, sniff[:])
	if _, err := f.Seek(0, io.SeekStart); err != nil {
		http.NotFound(w, r)
		return
	}

	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	w.Header().Set("Content-Type", contentTypeForExt(filepath.Ext(rel), sniff[:n]))
	http.ServeContent(w, r, info.Name(), info.ModTime(), f)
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

func parseTrustedProxies(raw []string) []netip.Prefix {
	out := make([]netip.Prefix, 0, len(raw))
	for _, entry := range raw {
		trimmed := strings.TrimSpace(entry)
		if trimmed == "" {
			continue
		}
		if prefix, err := netip.ParsePrefix(trimmed); err == nil {
			out = append(out, prefix)
			continue
		}
		if addr, err := netip.ParseAddr(trimmed); err == nil {
			out = append(out, netip.PrefixFrom(addr, addr.BitLen()))
		}
	}
	return out
}

func (s *server) isTrustedProxy(ipStr string) bool {
	if len(s.trustedProxies) == 0 {
		return false
	}
	addr, err := netip.ParseAddr(strings.TrimSpace(ipStr))
	if err != nil {
		return false
	}
	addr = addr.Unmap()
	for _, prefix := range s.trustedProxies {
		if prefix.Contains(addr) {
			return true
		}
	}
	return false
}

func (s *server) extractClientIP(r *http.Request) string {
	remoteIP := r.RemoteAddr
	if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil && host != "" {
		remoteIP = host
	}
	if !s.isTrustedProxy(remoteIP) {
		return remoteIP
	}
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		parts := strings.Split(xff, ",")
		// Walk from rightmost hop to find the first untrusted client IP.
		for i := len(parts) - 1; i >= 0; i-- {
			candidate := strings.TrimSpace(parts[i])
			if candidate == "" {
				continue
			}
			if !s.isTrustedProxy(candidate) {
				return candidate
			}
		}
	}
	return remoteIP
}
