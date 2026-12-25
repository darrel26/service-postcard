// Package postcard owns pure postcard and catalog domain validation rules,
// decoupled from HTTP transport and database persistence so invariants can be
// verified in-process.
package postcard

import (
	"encoding/json"
	"errors"
	"net/url"
	"regexp"
	"strings"

	"github.com/service-postcard/api/internal/store"
)

const MaxPlacedStickers = 12

var (
	SlugRegexp      = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]?$`)
	SpotifyRegexp   = regexp.MustCompile(`^https://open\.spotify\.com/(track|album|playlist)/[A-Za-z0-9]+(\?.*)?$`)
	CSSFamilyRegexp = regexp.MustCompile(`^[A-Za-z0-9 _,'-]{1,100}$`)
)

type ThemeAudioConfig struct {
	Kind       string `json:"kind"`
	SpotifyURL string `json:"spotifyUrl,omitempty"`
	AudioURL   string `json:"audioUrl,omitempty"`
}

type RevealSceneLayerConfig struct {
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

type RevealSceneBeatsConfig struct {
	CloseUp      int `json:"closeUp,omitempty"`
	Break        int `json:"break,omitempty"`
	Crossing     int `json:"crossing,omitempty"`
	Establishing int `json:"establishing,omitempty"`
	Landing      int `json:"landing,omitempty"`
}

type RevealSceneConfig struct {
	Version         int                      `json:"version,omitempty"`
	Direction       string                   `json:"direction"`
	DurationMs      int                      `json:"durationMs,omitempty"`
	BreakEffect     string                   `json:"breakEffect"`
	CameraMove      string                   `json:"cameraMove"`
	SignatureMoment string                   `json:"signatureMoment"`
	PortalZoomScale *float64                 `json:"portalZoomScale,omitempty"`
	BackdropColor   string                   `json:"backdropColor,omitempty"`
	LeakColor       string                   `json:"leakColor,omitempty"`
	Layers          []RevealSceneLayerConfig `json:"layers"`
	SFXAudioURL     string                   `json:"sfxAudioUrl,omitempty"`
	SFXTitle        string                   `json:"sfxTitle,omitempty"`
	BeatDurationsMs *RevealSceneBeatsConfig  `json:"beatDurationsMs,omitempty"`
}

type ThemeConfigValidation struct {
	Audio       *ThemeAudioConfig  `json:"audio,omitempty"`
	RevealScene *RevealSceneConfig `json:"revealScene,omitempty"`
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
	PlacedStickers []placedStickerValidation  `json:"placedStickers,omitempty"`
	Audio          *ThemeAudioConfig          `json:"audio,omitempty"`
	Font           *fontSnapshotValidation    `json:"font,omitempty"`
	Surface        json.RawMessage            `json:"surface,omitempty"`
	Envelope       json.RawMessage            `json:"envelope,omitempty"`
	LayoutConfig   *layoutSnapshotValidation  `json:"layoutConfig,omitempty"`
	AmbientEffect  *ambientSnapshotValidation `json:"ambientEffect,omitempty"`
}

// ValidateSnapshot enforces placement bounds, safe CSS URLs, audio URLs, and
// font constraints on a postcard's theme snapshot JSON.
func ValidateSnapshot(themeJSON json.RawMessage) error {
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
		if st.ImageURL != "" && !IsSafeCSSURL(st.ImageURL) {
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
		if err := ValidateAudio(snap.Audio); err != nil {
			return err
		}
	}
	if snap.Font != nil {
		if snap.Font.CSSFamily != "" && !CSSFamilyRegexp.MatchString(strings.TrimSpace(snap.Font.CSSFamily)) {
			return errors.New("theme font cssFamily contains invalid characters")
		}
		if snap.Font.Source != "" && snap.Font.Source != store.FontSourceGoogle && snap.Font.Source != store.FontSourceWOFF2 {
			return errors.New("theme font source must be 'google' or 'woff2'")
		}
		if snap.Font.FileURL != "" && !IsSafeCSSURL(snap.Font.FileURL) {
			return errors.New("theme font fileUrl must be a valid http(s) URL")
		}
	}
	if len(snap.Surface) > 0 && snap.Surface[0] == '{' {
		var surf surfaceSnapshotValidation
		if err := json.Unmarshal(snap.Surface, &surf); err != nil {
			return errors.New("theme surface configuration is invalid")
		}
		if surf.DeskTextureURL != "" && !IsSafeCSSURL(surf.DeskTextureURL) {
			return errors.New("theme surface deskTextureUrl must be a valid http(s) URL")
		}
		if surf.CardTextureURL != "" && !IsSafeCSSURL(surf.CardTextureURL) {
			return errors.New("theme surface cardTextureUrl must be a valid http(s) URL")
		}
	}
	if len(snap.Envelope) > 0 && snap.Envelope[0] == '{' {
		var env envelopeSnapshotValidation
		if err := json.Unmarshal(snap.Envelope, &env); err != nil {
			return errors.New("theme envelope configuration is invalid")
		}
		if env.LinerImageURL != "" && !IsSafeCSSURL(env.LinerImageURL) {
			return errors.New("theme envelope linerImageUrl must be a valid http(s) URL")
		}
		if env.WaxSealIconURL != "" && !IsSafeCSSURL(env.WaxSealIconURL) {
			return errors.New("theme envelope waxSealIconUrl must be a valid http(s) URL")
		}
	}
	if snap.LayoutConfig != nil && snap.LayoutConfig.TextureOverlayURL != "" && !IsSafeCSSURL(snap.LayoutConfig.TextureOverlayURL) {
		return errors.New("theme layoutConfig textureOverlayUrl must be a valid http(s) URL")
	}
	if snap.AmbientEffect != nil && snap.AmbientEffect.SpriteURL != "" && !IsSafeCSSURL(snap.AmbientEffect.SpriteURL) {
		return errors.New("theme ambientEffect spriteUrl must be a valid http(s) URL")
	}
	return nil
}

func ValidateAudio(audio *ThemeAudioConfig) error {
	if audio == nil || audio.Kind == "" || audio.Kind == "none" {
		return nil
	}
	switch audio.Kind {
	case "spotify":
		if !SpotifyRegexp.MatchString(strings.TrimSpace(audio.SpotifyURL)) {
			return errors.New("spotifyUrl must match https://open.spotify.com/(track|album|playlist)/<id>")
		}
	case "uploaded":
		if !IsValidHTTPURL(audio.AudioURL) {
			return errors.New("audioUrl must be a valid http(s) URL")
		}
	default:
		return errors.New("audio.kind must be 'none', 'spotify', or 'uploaded'")
	}
	return nil
}

func ValidateRevealScene(rs *RevealSceneConfig) error {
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
		if !IsSafeCSSURL(layer.ImageURL) {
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
	if strings.TrimSpace(rs.SFXAudioURL) != "" && !IsValidHTTPURL(rs.SFXAudioURL) {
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

func ExtractThemeWorldSlug(themeJSON json.RawMessage) string {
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
	if slug := NormalizeSlug(meta.ThemeWorldSlug); slug != "" {
		return slug
	}
	return NormalizeSlug(meta.PresetID)
}

func ExtractRevealScene(configJSON json.RawMessage) json.RawMessage {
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

func IsValidHTTPURL(raw string) bool {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return false
	}
	parsed, err := url.Parse(trimmed)
	return err == nil && (parsed.Scheme == "http" || parsed.Scheme == "https") && parsed.Host != ""
}

// IsSafeCSSURL validates an http(s) URL and rejects control characters or CSS url() breakout chars.
func IsSafeCSSURL(raw string) bool {
	if !IsValidHTTPURL(raw) {
		return false
	}
	for _, r := range raw {
		if r < 0x20 || r == 0x7f || r == '"' || r == '\'' || r == '(' || r == ')' || r == '\\' {
			return false
		}
	}
	return true
}

func IsValidStatus(status string) bool {
	return status == store.StatusDraft || status == store.StatusPublished || status == store.StatusArchived
}

func NormalizeSlug(raw string) string {
	return strings.ToLower(strings.TrimSpace(raw))
}
