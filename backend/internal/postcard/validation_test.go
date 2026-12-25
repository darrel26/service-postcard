package postcard

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestValidateSnapshot(t *testing.T) {
	t.Run("accepts valid stickers, audio, and textures", func(t *testing.T) {
		raw := json.RawMessage(`{
			"placedStickers": [{"face":"front","imageUrl":"https://cdn.example.com/s.png","xPct":50,"yPct":40,"scale":1.2,"rotationDeg":15}],
			"audio": {"kind":"spotify","spotifyUrl":"https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT"},
			"font": {"source":"google","cssFamily":"Playfair Display"},
			"surface": {"deskTextureUrl":"https://cdn.example.com/desk.webp"}
		}`)
		if err := ValidateSnapshot(raw); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
	})

	t.Run("rejects CSS breakout URLs", func(t *testing.T) {
		raw := json.RawMessage(`{
			"placedStickers": [{"face":"front","imageUrl":"https://cdn.example.com/a.png);background:red","xPct":50,"yPct":50,"scale":1,"rotationDeg":0}]
		}`)
		if err := ValidateSnapshot(raw); err == nil || !strings.Contains(err.Error(), "imageUrl") {
			t.Fatalf("expected imageUrl rejection, got %v", err)
		}
	})

	t.Run("rejects out-of-bounds sticker scale", func(t *testing.T) {
		raw := json.RawMessage(`{
			"placedStickers": [{"face":"back","xPct":10,"yPct":10,"scale":3.5,"rotationDeg":0}]
		}`)
		if err := ValidateSnapshot(raw); err == nil || !strings.Contains(err.Error(), "scale") {
			t.Fatalf("expected scale rejection, got %v", err)
		}
	})
}

func TestValidateRevealScene(t *testing.T) {
	valid := &RevealSceneConfig{
		Version:         1,
		Direction:       "push through frosted window into warm room",
		BreakEffect:     "frost-spread",
		CameraMove:      "push-through",
		SignatureMoment: "window-open",
		Layers: []RevealSceneLayerConfig{
			{ID: "bg", ImageURL: "https://cdn.example.com/bg.webp", Depth: 0},
		},
	}
	if err := ValidateRevealScene(valid); err != nil {
		t.Fatalf("expected valid revealScene, got %v", err)
	}

	invalid := *valid
	invalid.BreakEffect = "explode"
	if err := ValidateRevealScene(&invalid); err == nil {
		t.Fatal("expected error for unknown breakEffect")
	}
}
