package httpapi

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"

	"github.com/google/uuid"
	"github.com/service-postcard/api/internal/media"
	"github.com/service-postcard/api/internal/store"
)

const MaxPlacedStickers = 12

var (
	slugRegexp      = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]?$`)
	spotifyRegexp   = regexp.MustCompile(`^https://open\.spotify\.com/(track|album|playlist)/[A-Za-z0-9]+(\?.*)?$`)
	cssFamilyRegexp = regexp.MustCompile(`^[A-Za-z0-9 _,'-]{1,100}$`)
)

type catalogResponse struct {
	Themes       []store.ThemeWorld  `json:"themes"`
	StickerPacks []store.StickerPack `json:"stickerPacks"`
	Fonts        []store.Font        `json:"fonts"`
}

type myPostcardsResponse struct {
	Postcards []store.PostcardWithSummary `json:"postcards"`
}

type fontRequest struct {
	Slug          string          `json:"slug"`
	Name          string          `json:"name"`
	Source        string          `json:"source"`
	CSSFamily     string          `json:"cssFamily"`
	GoogleWeights json.RawMessage `json:"googleWeights"`
	FileURL       string          `json:"fileUrl,omitempty"`
	Status        string          `json:"status"`
	SortOrder     int             `json:"sortOrder"`
}

type stickerPackRequest struct {
	Slug        string `json:"slug"`
	Name        string `json:"name"`
	Description string `json:"description,omitempty"`
	CoverURL    string `json:"coverUrl,omitempty"`
	Status      string `json:"status"`
	SortOrder   int    `json:"sortOrder"`
}

type stickerRequest struct {
	Label          string  `json:"label"`
	ImageURL       string  `json:"imageUrl"`
	Width          int     `json:"width"`
	Height         int     `json:"height"`
	DefaultScale   float64 `json:"defaultScale"`
	DefaultTiltDeg float64 `json:"defaultTiltDeg"`
	SortOrder      int     `json:"sortOrder"`
}

type themeWorldRequest struct {
	Slug      string          `json:"slug"`
	Name      string          `json:"name"`
	Tagline   string          `json:"tagline"`
	Status    string          `json:"status"`
	SortOrder int             `json:"sortOrder"`
	Config    json.RawMessage `json:"config"`
}

type themeAudioConfig struct {
	Kind       string `json:"kind"`
	SpotifyURL string `json:"spotifyUrl,omitempty"`
	AudioURL   string `json:"audioUrl,omitempty"`
}

type revealSceneLayerConfig struct {
	ID             string   `json:"id"`
	ImageURL       string   `json:"imageUrl"`
	Depth          int      `json:"depth"`
	EnterFrom      string   `json:"enterFrom,omitempty"`
	Opacity        *float64 `json:"opacity,omitempty"`
	StaggerOrder   *int     `json:"staggerOrder,omitempty"`
	EntryScale     *float64 `json:"entryScale,omitempty"`
	EntryRotateDeg *float64 `json:"entryRotateDeg,omitempty"`
	EntrySkewXDeg  *float64 `json:"entrySkewXDeg,omitempty"`
	Fit            string   `json:"fit,omitempty"`
	XPct           *float64 `json:"xPct,omitempty"`
	YPct           *float64 `json:"yPct,omitempty"`
	WidthPct       *float64 `json:"widthPct,omitempty"`
}

type revealSceneBeatsConfig struct {
	CloseUp      int `json:"closeUp,omitempty"`
	Break        int `json:"break,omitempty"`
	Crossing     int `json:"crossing,omitempty"`
	Establishing int `json:"establishing,omitempty"`
	Landing      int `json:"landing,omitempty"`
}

type revealSceneConfig struct {
	Version         int                      `json:"version,omitempty"`
	Direction       string                   `json:"direction"`
	DurationMs      int                      `json:"durationMs,omitempty"`
	BreakEffect     string                   `json:"breakEffect"`
	CameraMove      string                   `json:"cameraMove"`
	SignatureMoment string                   `json:"signatureMoment"`
	PortalZoomScale *float64                 `json:"portalZoomScale,omitempty"`
	BackdropColor   string                   `json:"backdropColor,omitempty"`
	LeakColor       string                   `json:"leakColor,omitempty"`
	Layers          []revealSceneLayerConfig `json:"layers"`
	SFXAudioURL     string                   `json:"sfxAudioUrl,omitempty"`
	SFXTitle        string                   `json:"sfxTitle,omitempty"`
	BeatDurationsMs *revealSceneBeatsConfig  `json:"beatDurationsMs,omitempty"`
}

type themeConfigValidation struct {
	Audio       *themeAudioConfig  `json:"audio,omitempty"`
	RevealScene *revealSceneConfig `json:"revealScene,omitempty"`
}

type placedStickerValidation struct {
	Face        string  `json:"face"`
	ImageURL    string  `json:"imageUrl,omitempty"`
	XPct        float64 `json:"xPct"`
	YPct        float64 `json:"yPct"`
	Scale       float64 `json:"scale"`
	RotationDeg float64 `json:"rotationDeg"`
}

type fontSnapshotValidation struct {
	Source    string `json:"source,omitempty"`
	CSSFamily string `json:"cssFamily,omitempty"`
	FileURL   string `json:"fileUrl,omitempty"`
}

type surfaceSnapshotValidation struct {
	DeskTextureURL string `json:"deskTextureUrl,omitempty"`
	CardTextureURL string `json:"cardTextureUrl,omitempty"`
}

type envelopeSnapshotValidation struct {
	LinerImageURL  string `json:"linerImageUrl,omitempty"`
	WaxSealIconURL string `json:"waxSealIconUrl,omitempty"`
}

type layoutSnapshotValidation struct {
	TextureOverlayURL string `json:"textureOverlayUrl,omitempty"`
}

type ambientSnapshotValidation struct {
	SpriteURL string `json:"spriteUrl,omitempty"`
}

type snapshotValidation struct {
	PlacedStickers []placedStickerValidation `json:"placedStickers,omitempty"`
	Audio          *themeAudioConfig         `json:"audio,omitempty"`
	Font           *fontSnapshotValidation   `json:"font,omitempty"`
	Surface        json.RawMessage           `json:"surface,omitempty"`
	Envelope       json.RawMessage           `json:"envelope,omitempty"`
	LayoutConfig   *layoutSnapshotValidation `json:"layoutConfig,omitempty"`
	AmbientEffect  *ambientSnapshotValidation `json:"ambientEffect,omitempty"`
}

func validatePlacedStickers(themeJSON json.RawMessage) error {
	if len(themeJSON) == 0 {
		return nil
	}
	var snap snapshotValidation
	if err := json.Unmarshal(themeJSON, &snap); err != nil {
		return errors.New("theme snapshot contains invalid field types")
	}
	if len(snap.PlacedStickers) > MaxPlacedStickers {
		return errors.New("maximum of 12 placed stickers allowed per postcard")
	}
	for _, st := range snap.PlacedStickers {
		if st.Face != "front" && st.Face != "back" {
			return errors.New("placed sticker face must be 'front' or 'back'")
		}
		if st.ImageURL != "" && !isSafeCSSURL(st.ImageURL) {
			return errors.New("placed sticker imageUrl must be a valid http(s) URL")
		}
		if st.XPct < 0 || st.XPct > 100 || st.YPct < 0 || st.YPct > 100 {
			return errors.New("placed sticker coordinates must be between 0 and 100")
		}
		if st.Scale < 0.4 || st.Scale > 2.2 {
			return errors.New("placed sticker scale must be between 0.4 and 2.2")
		}
		if st.RotationDeg < -180 || st.RotationDeg > 180 {
			return errors.New("placed sticker rotation must be between -180 and 180")
		}
	}
	if snap.Audio != nil {
		if err := validateAudioConfig(snap.Audio); err != nil {
			return err
		}
	}
	if snap.Font != nil {
		if snap.Font.CSSFamily != "" && !cssFamilyRegexp.MatchString(strings.TrimSpace(snap.Font.CSSFamily)) {
			return errors.New("theme font cssFamily contains invalid characters")
		}
		if snap.Font.Source != "" && snap.Font.Source != store.FontSourceGoogle && snap.Font.Source != store.FontSourceWOFF2 {
			return errors.New("theme font source must be 'google' or 'woff2'")
		}
		if snap.Font.FileURL != "" && !isSafeCSSURL(snap.Font.FileURL) {
			return errors.New("theme font fileUrl must be a valid http(s) URL")
		}
	}
	// Surface and envelope may be strings (legacy MVP snapshots) or objects (v2 snapshots).
	if len(snap.Surface) > 0 && snap.Surface[0] == '{' {
		var surf surfaceSnapshotValidation
		if err := json.Unmarshal(snap.Surface, &surf); err != nil {
			return errors.New("theme surface configuration is invalid")
		}
		if surf.DeskTextureURL != "" && !isSafeCSSURL(surf.DeskTextureURL) {
			return errors.New("theme surface deskTextureUrl must be a valid http(s) URL")
		}
		if surf.CardTextureURL != "" && !isSafeCSSURL(surf.CardTextureURL) {
			return errors.New("theme surface cardTextureUrl must be a valid http(s) URL")
		}
	}
	if len(snap.Envelope) > 0 && snap.Envelope[0] == '{' {
		var env envelopeSnapshotValidation
		if err := json.Unmarshal(snap.Envelope, &env); err != nil {
			return errors.New("theme envelope configuration is invalid")
		}
		if env.LinerImageURL != "" && !isSafeCSSURL(env.LinerImageURL) {
			return errors.New("theme envelope linerImageUrl must be a valid http(s) URL")
		}
		if env.WaxSealIconURL != "" && !isSafeCSSURL(env.WaxSealIconURL) {
			return errors.New("theme envelope waxSealIconUrl must be a valid http(s) URL")
		}
	}
	if snap.LayoutConfig != nil && snap.LayoutConfig.TextureOverlayURL != "" && !isSafeCSSURL(snap.LayoutConfig.TextureOverlayURL) {
		return errors.New("theme layoutConfig textureOverlayUrl must be a valid http(s) URL")
	}
	if snap.AmbientEffect != nil && snap.AmbientEffect.SpriteURL != "" && !isSafeCSSURL(snap.AmbientEffect.SpriteURL) {
		return errors.New("theme ambientEffect spriteUrl must be a valid http(s) URL")
	}
	return nil
}

func validateAudioConfig(audio *themeAudioConfig) error {
	if audio == nil || audio.Kind == "" || audio.Kind == "none" {
		return nil
	}
	switch audio.Kind {
	case "spotify":
		if !spotifyRegexp.MatchString(strings.TrimSpace(audio.SpotifyURL)) {
			return errors.New("spotifyUrl must match https://open.spotify.com/(track|album|playlist)/<id>")
		}
	case "uploaded":
		if !isValidHTTPURL(audio.AudioURL) {
			return errors.New("audioUrl must be a valid http(s) URL")
		}
	default:
		return errors.New("audio.kind must be 'none', 'spotify', or 'uploaded'")
	}
	return nil
}

func validateRevealSceneConfig(rs *revealSceneConfig) error {
	if rs == nil {
		return nil
	}
	if rs.Version != 0 && rs.Version != 1 {
		return errors.New("revealScene.version must be 1")
	}
	dir := strings.TrimSpace(rs.Direction)
	if dir == "" || len(dir) > 240 {
		return errors.New("revealScene.direction is required (max 240 chars)")
	}
	switch rs.BreakEffect {
	case "frost-spread", "paw-swat", "paper-part", "neon-ignite", "wax-soften":
	default:
		return errors.New("revealScene.breakEffect must be one of frost-spread, paw-swat, paper-part, neon-ignite, wax-soften")
	}
	switch rs.CameraMove {
	case "push-through", "push-then-pan", "pan-horizontal", "forward-glide", "still-drift":
	default:
		return errors.New("revealScene.cameraMove must be one of push-through, push-then-pan, pan-horizontal, forward-glide, still-drift")
	}
	switch rs.SignatureMoment {
	case "window-open", "wipe-across", "parallax-glide", "staggered-glow", "single-drift":
	default:
		return errors.New("revealScene.signatureMoment must be one of window-open, wipe-across, parallax-glide, staggered-glow, single-drift")
	}
	if len(rs.Layers) < 1 || len(rs.Layers) > 4 {
		return errors.New("revealScene.layers must contain between 1 and 4 layers")
	}
	for _, layer := range rs.Layers {
		id := strings.TrimSpace(layer.ID)
		if id == "" || len(id) > 64 {
			return errors.New("revealScene layer id is required (max 64 chars)")
		}
		if !isSafeCSSURL(layer.ImageURL) {
			return errors.New("revealScene layer imageUrl must be a valid http(s) URL")
		}
		if layer.Depth < 0 || layer.Depth > 3 {
			return errors.New("revealScene layer depth must be between 0 and 3")
		}
		switch layer.EnterFrom {
		case "", "center", "left", "right", "top", "bottom":
		default:
			return errors.New("revealScene layer enterFrom must be center, left, right, top, or bottom")
		}
		if layer.Opacity != nil && (*layer.Opacity < 0 || *layer.Opacity > 1) {
			return errors.New("revealScene layer opacity must be between 0 and 1")
		}
		if layer.StaggerOrder != nil && (*layer.StaggerOrder < 0 || *layer.StaggerOrder > 10) {
			return errors.New("revealScene layer staggerOrder must be between 0 and 10")
		}
		if layer.EntryScale != nil && (*layer.EntryScale < 0.2 || *layer.EntryScale > 3.0) {
			return errors.New("revealScene layer entryScale must be between 0.2 and 3.0")
		}
		if layer.EntryRotateDeg != nil && (*layer.EntryRotateDeg < -360 || *layer.EntryRotateDeg > 360) {
			return errors.New("revealScene layer entryRotateDeg must be between -360 and 360")
		}
		if layer.EntrySkewXDeg != nil && (*layer.EntrySkewXDeg < -45 || *layer.EntrySkewXDeg > 45) {
			return errors.New("revealScene layer entrySkewXDeg must be between -45 and 45")
		}
		switch layer.Fit {
		case "", "cover", "contain":
		default:
			return errors.New("revealScene layer fit must be 'cover' or 'contain'")
		}
		if layer.XPct != nil && (*layer.XPct < -50 || *layer.XPct > 150) {
			return errors.New("revealScene layer xPct must be between -50 and 150")
		}
		if layer.YPct != nil && (*layer.YPct < -50 || *layer.YPct > 150) {
			return errors.New("revealScene layer yPct must be between -50 and 150")
		}
		if layer.WidthPct != nil && (*layer.WidthPct < 5 || *layer.WidthPct > 120) {
			return errors.New("revealScene layer widthPct must be between 5 and 120")
		}
	}
	if rs.PortalZoomScale != nil && (*rs.PortalZoomScale < 1.05 || *rs.PortalZoomScale > 8.0) {
		return errors.New("revealScene.portalZoomScale must be between 1.05 and 8.0")
	}
	if strings.TrimSpace(rs.SFXAudioURL) != "" && !isValidHTTPURL(rs.SFXAudioURL) {
		return errors.New("revealScene.sfxAudioUrl must be a valid http(s) URL")
	}
	if rs.DurationMs != 0 && (rs.DurationMs < 2400 || rs.DurationMs > 4800) {
		return errors.New("revealScene.durationMs must be between 2400 and 4800")
	}
	if rs.BeatDurationsMs != nil {
		b := rs.BeatDurationsMs
		if (b.CloseUp != 0 && (b.CloseUp < 200 || b.CloseUp > 3000)) ||
			(b.Break != 0 && (b.Break < 200 || b.Break > 3000)) ||
			(b.Crossing != 0 && (b.Crossing < 300 || b.Crossing > 3000)) ||
			(b.Establishing != 0 && (b.Establishing < 800 || b.Establishing > 3000)) ||
			(b.Landing != 0 && (b.Landing < 300 || b.Landing > 3000)) {
			return errors.New("revealScene.beatDurationsMs values are out of safe pacing bounds")
		}
	}
	return nil
}

func extractThemeWorldSlug(themeJSON json.RawMessage) string {
	if len(themeJSON) == 0 {
		return ""
	}
	var meta struct {
		ThemeWorldSlug string `json:"themeWorldSlug"`
		PresetID       string `json:"presetId"`
	}
	if err := json.Unmarshal(themeJSON, &meta); err != nil {
		return ""
	}
	if slug := normalizeSlug(meta.ThemeWorldSlug); slug != "" {
		return slug
	}
	return normalizeSlug(meta.PresetID)
}

func extractRevealSceneFromThemeConfig(configJSON json.RawMessage) json.RawMessage {
	if len(configJSON) == 0 {
		return nil
	}
	var raw struct {
		RevealScene json.RawMessage `json:"revealScene"`
	}
	if err := json.Unmarshal(configJSON, &raw); err != nil {
		return nil
	}
	trimmed := strings.TrimSpace(string(raw.RevealScene))
	if trimmed == "" || trimmed == "null" {
		return nil
	}
	return raw.RevealScene
}

func isValidHTTPURL(raw string) bool {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return false
	}
	parsed, err := url.Parse(trimmed)
	return err == nil && (parsed.Scheme == "http" || parsed.Scheme == "https") && parsed.Host != ""
}

// isSafeCSSURL validates an http(s) URL and rejects control characters or CSS url() breakout chars.
func isSafeCSSURL(raw string) bool {
	if !isValidHTTPURL(raw) {
		return false
	}
	for _, r := range raw {
		if r < 0x20 || r == 0x7f || r == '"' || r == '\'' || r == '(' || r == ')' || r == '\\' {
			return false
		}
	}
	return true
}

func isValidStatus(status string) bool {
	return status == store.StatusDraft || status == store.StatusPublished || status == store.StatusArchived
}

func normalizeSlug(raw string) string {
	return strings.ToLower(strings.TrimSpace(raw))
}

// --- Public & Partyholder Endpoints ---

func (s *server) handleGetCatalog(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	themes, err := s.store.ListThemeWorlds(ctx, true)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load theme worlds")
		return
	}
	packs, err := s.store.ListStickerPacks(ctx, true)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load sticker packs")
		return
	}
	fonts, err := s.store.ListFonts(ctx, true)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load fonts")
		return
	}

	writeJSON(w, http.StatusOK, catalogResponse{
		Themes:       themes,
		StickerPacks: packs,
		Fonts:        fonts,
	})
}

func (s *server) handleListMyPostcards(w http.ResponseWriter, r *http.Request) {
	user, ok := AuthUserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "authentication required")
		return
	}

	var (
		items []store.PostcardWithSummary
		err   error
	)
	if user.IsAdmin() {
		items, err = s.store.ListAllPostcards(r.Context())
	} else {
		items, err = s.store.ListPostcardsByOwner(r.Context(), user.UserID)
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load postcards")
		return
	}

	writeJSON(w, http.StatusOK, myPostcardsResponse{Postcards: items})
}

// --- Admin Fonts CRUD ---

func (s *server) handleAdminListFonts(w http.ResponseWriter, r *http.Request) {
	fonts, err := s.store.ListFonts(r.Context(), false)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list fonts")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"fonts": fonts})
}

func (s *server) handleAdminCreateFont(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 256<<10)
	var req fontRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON request body")
		return
	}
	font, errMsg := validateFontRequest("", req)
	if errMsg != "" {
		writeError(w, http.StatusBadRequest, errMsg)
		return
	}
	if err := s.store.CreateFont(r.Context(), font); err != nil {
		if errors.Is(err, store.ErrConflict) {
			writeError(w, http.StatusConflict, "font slug already exists")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to create font")
		return
	}
	writeJSON(w, http.StatusCreated, font)
}

func (s *server) handleAdminUpdateFont(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		writeError(w, http.StatusBadRequest, "font id is required")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 256<<10)
	var req fontRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON request body")
		return
	}
	font, errMsg := validateFontRequest(id, req)
	if errMsg != "" {
		writeError(w, http.StatusBadRequest, errMsg)
		return
	}
	if err := s.store.UpdateFont(r.Context(), font); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusNotFound, "font not found")
			return
		}
		if errors.Is(err, store.ErrConflict) {
			writeError(w, http.StatusConflict, "font slug already exists")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to update font")
		return
	}
	updated, err := s.store.GetFontByID(r.Context(), id)
	if err != nil {
		writeJSON(w, http.StatusOK, font)
		return
	}
	writeJSON(w, http.StatusOK, updated)
}

func (s *server) handleAdminDeleteFont(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if err := s.store.DeleteFont(r.Context(), id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusNotFound, "font not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to delete font")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func validateFontRequest(existingID string, req fontRequest) (*store.Font, string) {
	slug := normalizeSlug(req.Slug)
	name := strings.TrimSpace(req.Name)
	cssFamily := strings.TrimSpace(req.CSSFamily)
	source := strings.TrimSpace(req.Source)
	status := strings.TrimSpace(req.Status)
	fileURL := strings.TrimSpace(req.FileURL)

	if !slugRegexp.MatchString(slug) {
		return nil, "slug must be lowercase alphanumeric with hyphens"
	}
	if name == "" || len(name) > 100 {
		return nil, "name is required (max 100 chars)"
	}
	if cssFamily == "" || !cssFamilyRegexp.MatchString(cssFamily) {
		return nil, "cssFamily is required (max 100 safe characters)"
	}
	if source != store.FontSourceGoogle && source != store.FontSourceWOFF2 {
		return nil, "source must be 'google' or 'woff2'"
	}
	if source == store.FontSourceWOFF2 && !isSafeCSSURL(fileURL) {
		return nil, "fileUrl must be a valid http(s) URL for woff2 fonts"
	}
	if status == "" {
		status = store.StatusPublished
	}
	if !isValidStatus(status) {
		return nil, "status must be 'draft', 'published', or 'archived'"
	}
	weights := req.GoogleWeights
	if len(weights) == 0 || !json.Valid(weights) {
		weights = json.RawMessage(`[400,700]`)
	}
	id := existingID
	if id == "" {
		id = "font-" + uuid.NewString()
	}
	return &store.Font{
		ID:            id,
		Slug:          slug,
		Name:          name,
		Source:        source,
		CSSFamily:     cssFamily,
		GoogleWeights: weights,
		FileURL:       fileURL,
		Status:        status,
		SortOrder:     req.SortOrder,
	}, ""
}

// --- Admin Sticker Packs & Stickers CRUD ---

func (s *server) handleAdminListStickerPacks(w http.ResponseWriter, r *http.Request) {
	packs, err := s.store.ListStickerPacks(r.Context(), false)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list sticker packs")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"stickerPacks": packs})
}

func (s *server) handleAdminCreateStickerPack(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 256<<10)
	var req stickerPackRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON request body")
		return
	}
	pack, errMsg := validateStickerPackRequest("", req)
	if errMsg != "" {
		writeError(w, http.StatusBadRequest, errMsg)
		return
	}
	if err := s.store.CreateStickerPack(r.Context(), pack); err != nil {
		if errors.Is(err, store.ErrConflict) {
			writeError(w, http.StatusConflict, "sticker pack slug already exists")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to create sticker pack")
		return
	}
	writeJSON(w, http.StatusCreated, pack)
}

func (s *server) handleAdminUpdateStickerPack(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	r.Body = http.MaxBytesReader(w, r.Body, 256<<10)
	var req stickerPackRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON request body")
		return
	}
	pack, errMsg := validateStickerPackRequest(id, req)
	if errMsg != "" {
		writeError(w, http.StatusBadRequest, errMsg)
		return
	}
	if err := s.store.UpdateStickerPack(r.Context(), pack); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusNotFound, "sticker pack not found")
			return
		}
		if errors.Is(err, store.ErrConflict) {
			writeError(w, http.StatusConflict, "sticker pack slug already exists")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to update sticker pack")
		return
	}
	loaded, err := s.store.GetStickerPackByID(r.Context(), id)
	if err != nil {
		writeJSON(w, http.StatusOK, pack)
		return
	}
	writeJSON(w, http.StatusOK, loaded)
}

func (s *server) handleAdminDeleteStickerPack(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if err := s.store.DeleteStickerPack(r.Context(), id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusNotFound, "sticker pack not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to delete sticker pack")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func validateStickerPackRequest(existingID string, req stickerPackRequest) (*store.StickerPack, string) {
	slug := normalizeSlug(req.Slug)
	name := strings.TrimSpace(req.Name)
	desc := strings.TrimSpace(req.Description)
	coverURL := strings.TrimSpace(req.CoverURL)
	status := strings.TrimSpace(req.Status)

	if !slugRegexp.MatchString(slug) {
		return nil, "slug must be lowercase alphanumeric with hyphens"
	}
	if name == "" || len(name) > 100 {
		return nil, "name is required (max 100 chars)"
	}
	if coverURL != "" && !isValidHTTPURL(coverURL) {
		return nil, "coverUrl must be a valid http(s) URL"
	}
	if status == "" {
		status = store.StatusDraft
	}
	if !isValidStatus(status) {
		return nil, "status must be 'draft', 'published', or 'archived'"
	}
	id := existingID
	if id == "" {
		id = "pack-" + uuid.NewString()
	}
	return &store.StickerPack{
		ID:          id,
		Slug:        slug,
		Name:        name,
		Description: desc,
		CoverURL:    coverURL,
		Status:      status,
		SortOrder:   req.SortOrder,
	}, ""
}

func (s *server) handleAdminCreateSticker(w http.ResponseWriter, r *http.Request) {
	packID := strings.TrimSpace(r.PathValue("id"))
	if _, err := s.store.GetStickerPackByID(r.Context(), packID); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusNotFound, "sticker pack not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to load sticker pack")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 256<<10)
	var req stickerRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON request body")
		return
	}
	st, errMsg := validateStickerRequest("", packID, req)
	if errMsg != "" {
		writeError(w, http.StatusBadRequest, errMsg)
		return
	}
	if err := s.store.CreateSticker(r.Context(), st); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create sticker")
		return
	}
	writeJSON(w, http.StatusCreated, st)
}

func (s *server) handleAdminUpdateSticker(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	r.Body = http.MaxBytesReader(w, r.Body, 256<<10)
	var req stickerRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON request body")
		return
	}
	st, errMsg := validateStickerRequest(id, "", req)
	if errMsg != "" {
		writeError(w, http.StatusBadRequest, errMsg)
		return
	}
	if err := s.store.UpdateSticker(r.Context(), st); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusNotFound, "sticker not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to update sticker")
		return
	}
	writeJSON(w, http.StatusOK, st)
}

func (s *server) handleAdminDeleteSticker(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if err := s.store.DeleteSticker(r.Context(), id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusNotFound, "sticker not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to delete sticker")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func validateStickerRequest(existingID, packID string, req stickerRequest) (*store.Sticker, string) {
	label := strings.TrimSpace(req.Label)
	imageURL := strings.TrimSpace(req.ImageURL)
	if label == "" || len(label) > 80 {
		return nil, "label is required (max 80 chars)"
	}
	if !isValidHTTPURL(imageURL) {
		return nil, "imageUrl must be a valid http(s) URL"
	}
	scale := req.DefaultScale
	if scale == 0 {
		scale = 1.0
	}
	if scale < 0.4 || scale > 2.2 {
		return nil, "defaultScale must be between 0.4 and 2.2"
	}
	if req.DefaultTiltDeg < -45 || req.DefaultTiltDeg > 45 {
		return nil, "defaultTiltDeg must be between -45 and 45"
	}
	id := existingID
	if id == "" {
		id = "stk-" + uuid.NewString()
	}
	return &store.Sticker{
		ID:             id,
		PackID:         packID,
		Label:          label,
		ImageURL:       imageURL,
		Width:          req.Width,
		Height:         req.Height,
		DefaultScale:   scale,
		DefaultTiltDeg: req.DefaultTiltDeg,
		SortOrder:      req.SortOrder,
	}, ""
}

// --- Admin Theme Worlds CRUD ---

func (s *server) handleAdminListThemes(w http.ResponseWriter, r *http.Request) {
	themes, err := s.store.ListThemeWorlds(r.Context(), false)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list theme worlds")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"themes": themes})
}

func (s *server) handleAdminCreateTheme(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 512<<10)
	var req themeWorldRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON request body")
		return
	}
	tw, errMsg := validateThemeWorldRequest("", req)
	if errMsg != "" {
		writeError(w, http.StatusBadRequest, errMsg)
		return
	}
	if err := s.store.CreateThemeWorld(r.Context(), tw); err != nil {
		if errors.Is(err, store.ErrConflict) {
			writeError(w, http.StatusConflict, "theme world slug already exists")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to create theme world")
		return
	}
	writeJSON(w, http.StatusCreated, tw)
}

func (s *server) handleAdminUpdateTheme(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	r.Body = http.MaxBytesReader(w, r.Body, 512<<10)
	var req themeWorldRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON request body")
		return
	}
	tw, errMsg := validateThemeWorldRequest(id, req)
	if errMsg != "" {
		writeError(w, http.StatusBadRequest, errMsg)
		return
	}
	if err := s.store.UpdateThemeWorld(r.Context(), tw); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusNotFound, "theme world not found")
			return
		}
		if errors.Is(err, store.ErrConflict) {
			writeError(w, http.StatusConflict, "theme world slug already exists")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to update theme world")
		return
	}
	loaded, err := s.store.GetThemeWorldByID(r.Context(), id)
	if err != nil {
		writeJSON(w, http.StatusOK, tw)
		return
	}
	writeJSON(w, http.StatusOK, loaded)
}

func (s *server) handleAdminDeleteTheme(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if err := s.store.DeleteThemeWorld(r.Context(), id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusNotFound, "theme world not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to delete theme world")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func validateThemeWorldRequest(existingID string, req themeWorldRequest) (*store.ThemeWorld, string) {
	slug := normalizeSlug(req.Slug)
	name := strings.TrimSpace(req.Name)
	tagline := strings.TrimSpace(req.Tagline)
	status := strings.TrimSpace(req.Status)

	if !slugRegexp.MatchString(slug) {
		return nil, "slug must be lowercase alphanumeric with hyphens"
	}
	if name == "" || len(name) > 100 {
		return nil, "name is required (max 100 chars)"
	}
	if status == "" {
		status = store.StatusDraft
	}
	if !isValidStatus(status) {
		return nil, "status must be 'draft', 'published', or 'archived'"
	}
	if len(req.Config) == 0 || !json.Valid(req.Config) {
		return nil, "config must be a valid JSON object"
	}

	var cfgCheck themeConfigValidation
	if err := json.Unmarshal(req.Config, &cfgCheck); err != nil {
		return nil, "config must be a valid JSON object"
	}
	if err := validateAudioConfig(cfgCheck.Audio); err != nil {
		return nil, err.Error()
	}
	if err := validateRevealSceneConfig(cfgCheck.RevealScene); err != nil {
		return nil, err.Error()
	}

	id := existingID
	if id == "" {
		id = "theme-" + uuid.NewString()
	}
	return &store.ThemeWorld{
		ID:        id,
		Slug:      slug,
		Name:      name,
		Tagline:   tagline,
		Status:    status,
		SortOrder: req.SortOrder,
		Config:    req.Config,
	}, ""
}

// --- Admin Asset Uploads ---

func (s *server) handleAdminUploadImage(w http.ResponseWriter, r *http.Request) {
	if s.mediaStore == nil {
		writeError(w, http.StatusServiceUnavailable, "media storage is not configured")
		return
	}
	reader, cleanup, ok := extractUploadReader(w, r, media.MaxUploadBytes)
	if !ok {
		return
	}
	defer cleanup()

	sanitized, err := media.ReadAndSanitizeContext(r.Context(), reader)
	if err != nil {
		writeImageSanitizeError(w, err)
		return
	}
	key := media.NewPrefixedObjectKey("assets", sanitized.Ext)
	publicURL, err := s.mediaStore.Put(r.Context(), key, sanitized.Data, sanitized.ContentType)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to store asset image")
		return
	}
	writeJSON(w, http.StatusCreated, uploadResponse{
		URL:         publicURL,
		ContentType: sanitized.ContentType,
		Width:       sanitized.Width,
		Height:      sanitized.Height,
	})
}

func (s *server) handleAdminUploadFont(w http.ResponseWriter, r *http.Request) {
	if s.mediaStore == nil {
		writeError(w, http.StatusServiceUnavailable, "media storage is not configured")
		return
	}
	reader, cleanup, ok := extractUploadReader(w, r, media.MaxFontBytes)
	if !ok {
		return
	}
	defer cleanup()

	asset, err := media.ReadAndValidateFont(reader)
	if err != nil {
		var maxBytesErr *http.MaxBytesError
		switch {
		case errors.As(err, &maxBytesErr), errors.Is(err, media.ErrFontTooLarge):
			writeError(w, http.StatusRequestEntityTooLarge, media.ErrFontTooLarge.Error())
		default:
			writeError(w, http.StatusUnsupportedMediaType, media.ErrUnsupportedFontType.Error())
		}
		return
	}
	key := media.NewPrefixedObjectKey("fonts", asset.Ext)
	publicURL, err := s.mediaStore.Put(r.Context(), key, asset.Data, asset.ContentType)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to store font asset")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{
		"url":         publicURL,
		"contentType": asset.ContentType,
	})
}

func (s *server) handleAdminUploadAudio(w http.ResponseWriter, r *http.Request) {
	if s.mediaStore == nil {
		writeError(w, http.StatusServiceUnavailable, "media storage is not configured")
		return
	}
	reader, cleanup, ok := extractUploadReader(w, r, media.MaxAudioBytes)
	if !ok {
		return
	}
	defer cleanup()

	asset, err := media.ReadAndValidateAudio(reader)
	if err != nil {
		var maxBytesErr *http.MaxBytesError
		switch {
		case errors.As(err, &maxBytesErr), errors.Is(err, media.ErrAudioTooLarge):
			writeError(w, http.StatusRequestEntityTooLarge, media.ErrAudioTooLarge.Error())
		default:
			writeError(w, http.StatusUnsupportedMediaType, media.ErrUnsupportedAudioType.Error())
		}
		return
	}
	key := media.NewPrefixedObjectKey("audio", asset.Ext)
	publicURL, err := s.mediaStore.Put(r.Context(), key, asset.Data, asset.ContentType)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to store audio asset")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{
		"url":         publicURL,
		"contentType": asset.ContentType,
	})
}

func (s *server) handleAdminUploadVideo(w http.ResponseWriter, r *http.Request) {
	if s.mediaStore == nil {
		writeError(w, http.StatusServiceUnavailable, "media storage is not configured")
		return
	}
	reader, cleanup, ok := extractUploadReader(w, r, media.MaxVideoBytes)
	if !ok {
		return
	}
	defer cleanup()

	asset, err := media.ReadAndValidateVideo(reader)
	if err != nil {
		var maxBytesErr *http.MaxBytesError
		switch {
		case errors.As(err, &maxBytesErr), errors.Is(err, media.ErrVideoTooLarge):
			writeError(w, http.StatusRequestEntityTooLarge, media.ErrVideoTooLarge.Error())
		default:
			writeError(w, http.StatusUnsupportedMediaType, media.ErrUnsupportedVideoType.Error())
		}
		return
	}
	key := media.NewPrefixedObjectKey("videos", asset.Ext)
	publicURL, err := s.mediaStore.Put(r.Context(), key, asset.Data, asset.ContentType)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to store video asset")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{
		"url":         publicURL,
		"contentType": asset.ContentType,
	})
}

type updateLivingPhotoRequest struct {
	LivingPhotoMode  string `json:"livingPhotoMode"`
	VideoURL         string `json:"videoUrl"`
	VideoDownloadURL string `json:"videoDownloadUrl"`
}

func isValidMediaURL(raw string) bool {
	return strings.HasPrefix(raw, "https://") || strings.HasPrefix(raw, "http://") || strings.HasPrefix(raw, "/media/")
}

func (s *server) handleAdminGetPostcard(w http.ResponseWriter, r *http.Request) {
	slug := strings.TrimSpace(r.PathValue("slug"))
	if slug == "" {
		writeError(w, http.StatusBadRequest, "slug is required")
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

func (s *server) handleAdminUpdatePostcardLivingPhoto(w http.ResponseWriter, r *http.Request) {
	slug := strings.TrimSpace(r.PathValue("slug"))
	if slug == "" {
		writeError(w, http.StatusBadRequest, "slug is required")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
	var req updateLivingPhotoRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON request body")
		return
	}

	mode := strings.TrimSpace(req.LivingPhotoMode)
	videoURL := strings.TrimSpace(req.VideoURL)
	videoDownloadURL := strings.TrimSpace(req.VideoDownloadURL)

	existing, err := s.store.GetPostcardBySlug(r.Context(), slug)
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, http.StatusNotFound, "postcard not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load postcard")
		return
	}

	switch mode {
	case store.LivingPhotoModeNone:
		videoURL = ""
		videoDownloadURL = ""
	case store.LivingPhotoModeFallback:
		if strings.TrimSpace(existing.PhotoURL) == "" {
			writeError(w, http.StatusBadRequest, "fallback mode requires the postcard to have a photo")
			return
		}
		videoURL = ""
		videoDownloadURL = ""
	case store.LivingPhotoModeVideo:
		if videoURL == "" {
			writeError(w, http.StatusBadRequest, "videoUrl is required when livingPhotoMode is 'video'")
			return
		}
		if !isValidMediaURL(videoURL) {
			writeError(w, http.StatusBadRequest, "videoUrl must be a valid http(s) or /media/ URL")
			return
		}
		if videoDownloadURL != "" && !isValidMediaURL(videoDownloadURL) {
			writeError(w, http.StatusBadRequest, "videoDownloadUrl must be a valid http(s) or /media/ URL")
			return
		}
	default:
		writeError(w, http.StatusBadRequest, "livingPhotoMode must be '', 'video', or 'fallback'")
		return
	}

	updated, err := s.store.UpdatePostcardLivingPhoto(r.Context(), slug, mode, videoURL, videoDownloadURL)
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, http.StatusNotFound, "postcard not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update postcard living photo")
		return
	}
	writeJSON(w, http.StatusOK, updated)
}

func extractUploadReader(w http.ResponseWriter, r *http.Request, maxBytes int64) (io.Reader, func(), bool) {
	r.Body = http.MaxBytesReader(w, r.Body, maxBytes+64*1024)
	ct := r.Header.Get("Content-Type")
	if strings.HasPrefix(ct, "multipart/form-data") {
		if err := r.ParseMultipartForm(maxBytes); err != nil {
			var maxBytesErr *http.MaxBytesError
			if errors.As(err, &maxBytesErr) {
				writeError(w, http.StatusRequestEntityTooLarge, "file exceeds maximum allowed size")
				return nil, nil, false
			}
			writeError(w, http.StatusBadRequest, "invalid multipart upload")
			return nil, nil, false
		}
		file, _, err := r.FormFile("file")
		if err != nil {
			writeError(w, http.StatusBadRequest, "missing 'file' form field")
			return nil, nil, false
		}
		return file, func() { _ = file.Close() }, true
	}
	return r.Body, func() {}, true
}

func writeImageSanitizeError(w http.ResponseWriter, err error) {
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
}
