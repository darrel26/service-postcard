package store

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"time"
)

const (
	ModePersonal = "personal"
	ModeGroup    = "group"

	RSVPStatusGoing    = "going"
	RSVPStatusMaybe    = "maybe"
	RSVPStatusDeclined = "declined"

	StatusDraft     = "draft"
	StatusPublished = "published"
	StatusArchived  = "archived"

	FontSourceGoogle = "google"
	FontSourceWOFF2  = "woff2"

	LivingPhotoModeNone     = ""
	LivingPhotoModeVideo    = "video"
	LivingPhotoModeFallback = "fallback"
)

var (
	ErrNotFound = errors.New("not found")
	ErrConflict = errors.New("already exists")
)

type Postcard struct {
	ID               string          `json:"id"`
	Slug             string          `json:"slug"`
	Mode             string          `json:"mode"`
	ThemeJSON        json.RawMessage `json:"theme"`
	ContentJSON      json.RawMessage `json:"content"`
	PhotoURL         string          `json:"photoUrl,omitempty"`
	VideoURL         string          `json:"videoUrl,omitempty"`
	VideoDownloadURL string          `json:"videoDownloadUrl,omitempty"`
	LivingPhotoMode  string          `json:"livingPhotoMode,omitempty"`
	RevealScene      json.RawMessage `json:"revealScene,omitempty"`
	OwnerUserID      string          `json:"ownerUserId,omitempty"`
	HostTokenHash    string          `json:"-"`
	CreatedAt        time.Time       `json:"createdAt"`
}

type PostcardWithSummary struct {
	Postcard Postcard    `json:"postcard"`
	Summary  RSVPSummary `json:"summary"`
}

type Font struct {
	ID            string          `json:"id"`
	Slug          string          `json:"slug"`
	Name          string          `json:"name"`
	Source        string          `json:"source"`
	CSSFamily     string          `json:"cssFamily"`
	GoogleWeights json.RawMessage `json:"googleWeights"`
	FileURL       string          `json:"fileUrl,omitempty"`
	Status        string          `json:"status"`
	SortOrder     int             `json:"sortOrder"`
	CreatedAt     time.Time       `json:"createdAt"`
	UpdatedAt     time.Time       `json:"updatedAt"`
}

type StickerPack struct {
	ID          string    `json:"id"`
	Slug        string    `json:"slug"`
	Name        string    `json:"name"`
	Description string    `json:"description,omitempty"`
	CoverURL    string    `json:"coverUrl,omitempty"`
	Status      string    `json:"status"`
	SortOrder   int       `json:"sortOrder"`
	Stickers    []Sticker `json:"stickers"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

type Sticker struct {
	ID             string    `json:"id"`
	PackID         string    `json:"packId"`
	Label          string    `json:"label"`
	ImageURL       string    `json:"imageUrl"`
	Width          int       `json:"width"`
	Height         int       `json:"height"`
	DefaultScale   float64   `json:"defaultScale"`
	DefaultTiltDeg float64   `json:"defaultTiltDeg"`
	SortOrder      int       `json:"sortOrder"`
	CreatedAt      time.Time `json:"createdAt"`
}

type ThemeWorld struct {
	ID        string          `json:"id"`
	Slug      string          `json:"slug"`
	Name      string          `json:"name"`
	Tagline   string          `json:"tagline"`
	Status    string          `json:"status"`
	SortOrder int             `json:"sortOrder"`
	Config    json.RawMessage `json:"config"`
	CreatedAt time.Time       `json:"createdAt"`
	UpdatedAt time.Time       `json:"updatedAt"`
}

type RSVP struct {
	ID            string    `json:"id"`
	PostcardID    string    `json:"postcardId"`
	GuestName     string    `json:"guestName"`
	Status        string    `json:"status"`
	Note          string    `json:"note,omitempty"`
	EditTokenHash string    `json:"-"`
	CreatedAt     time.Time `json:"createdAt"`
}

type RSVPSummary struct {
	Total    int `json:"total"`
	Going    int `json:"going"`
	Maybe    int `json:"maybe"`
	Declined int `json:"declined"`
}

func SummarizeRSVPs(rsvps []RSVP) RSVPSummary {
	var s RSVPSummary
	s.Total = len(rsvps)
	for _, r := range rsvps {
		switch r.Status {
		case RSVPStatusGoing:
			s.Going++
		case RSVPStatusMaybe:
			s.Maybe++
		case RSVPStatusDeclined:
			s.Declined++
		}
	}
	return s
}

const slugAlphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

// GenerateSlug creates a cryptographically random 10-character alphanumeric slug.
func GenerateSlug() (string, error) {
	const length = 10
	out := make([]byte, length)
	max := big.NewInt(int64(len(slugAlphabet)))
	for i := 0; i < length; i++ {
		n, err := rand.Int(rand.Reader, max)
		if err != nil {
			return "", fmt.Errorf("generate slug: %w", err)
		}
		out[i] = slugAlphabet[n.Int64()]
	}
	return string(out), nil
}

// GenerateHostToken creates a 32-byte cryptographically random token and its SHA-256 hex digest.
func GenerateHostToken() (rawToken string, hashHex string, err error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", "", fmt.Errorf("generate host token: %w", err)
	}
	rawToken = base64.RawURLEncoding.EncodeToString(buf)
	hashHex = HashHostToken(rawToken)
	return rawToken, hashHex, nil
}

// HashHostToken returns the lowercase SHA-256 hex digest of a raw host token.
func HashHostToken(rawToken string) string {
	sum := sha256.Sum256([]byte(rawToken))
	return hex.EncodeToString(sum[:])
}

// VerifyHostToken compares the SHA-256 digest of rawToken against expectedHashHex in constant time.
func VerifyHostToken(rawToken, expectedHashHex string) bool {
	if rawToken == "" || expectedHashHex == "" {
		return false
	}
	got := HashHostToken(rawToken)
	if len(got) != len(expectedHashHex) {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(got), []byte(expectedHashHex)) == 1
}
