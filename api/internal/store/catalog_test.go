package store

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
)

func TestStoreSeededCatalogAndCRUD(t *testing.T) {
	ctx := context.Background()
	st, err := Open(ctx, ":memory:")
	if err != nil {
		t.Fatalf("Open failed: %v", err)
	}
	defer st.Close()

	// Verify seeded defaults
	fonts, err := st.ListFonts(ctx, true)
	if err != nil {
		t.Fatalf("ListFonts failed: %v", err)
	}
	if len(fonts) != 4 {
		t.Fatalf("expected 4 seeded fonts, got %d", len(fonts))
	}

	themes, err := st.ListThemeWorlds(ctx, true)
	if err != nil {
		t.Fatalf("ListThemeWorlds failed: %v", err)
	}
	if len(themes) != 6 {
		t.Fatalf("expected 6 seeded theme worlds, got %d", len(themes))
	}

	// Font CRUD
	customFont := &Font{
		ID:            "font-noto-jp",
		Slug:          "noto-serif-jp",
		Name:          "Noto Serif JP",
		Source:        FontSourceGoogle,
		CSSFamily:     "Noto Serif JP",
		GoogleWeights: json.RawMessage(`[400,700]`),
		Status:        StatusDraft,
		SortOrder:     10,
	}
	if err := st.CreateFont(ctx, customFont); err != nil {
		t.Fatalf("CreateFont failed: %v", err)
	}
	if err := st.CreateFont(ctx, &Font{
		ID:        "font-dup",
		Slug:      "noto-serif-jp",
		Name:      "Dup",
		Source:    FontSourceGoogle,
		CSSFamily: "Noto Serif JP",
		Status:    StatusDraft,
	}); !errors.Is(err, ErrConflict) {
		t.Fatalf("expected ErrConflict for duplicate font slug, got %v", err)
	}

	pubFonts, _ := st.ListFonts(ctx, true)
	if len(pubFonts) != 4 {
		t.Fatalf("expected draft font to be excluded from published list, got %d", len(pubFonts))
	}
	customFont.Status = StatusPublished
	if err := st.UpdateFont(ctx, customFont); err != nil {
		t.Fatalf("UpdateFont failed: %v", err)
	}
	pubFonts, _ = st.ListFonts(ctx, true)
	if len(pubFonts) != 5 {
		t.Fatalf("expected 5 published fonts after publish, got %d", len(pubFonts))
	}

	// Sticker Pack & Sticker CRUD
	pack := &StickerPack{
		ID:          "pack-hk",
		Slug:        "hong-kong-neon",
		Name:        "Hong Kong Neon",
		Description: "Retro neon street signs",
		Status:      StatusPublished,
		SortOrder:   1,
	}
	if err := st.CreateStickerPack(ctx, pack); err != nil {
		t.Fatalf("CreateStickerPack failed: %v", err)
	}
	sticker := &Sticker{
		ID:             "st-1",
		PackID:         pack.ID,
		Label:          "Dim Sum",
		ImageURL:       "https://media.example.com/uploads/dimsum.png",
		Width:          256,
		Height:         256,
		DefaultScale:   1.1,
		DefaultTiltDeg: -4,
		SortOrder:      1,
	}
	if err := st.CreateSticker(ctx, sticker); err != nil {
		t.Fatalf("CreateSticker failed: %v", err)
	}

	loadedPack, err := st.GetStickerPackByID(ctx, pack.ID)
	if err != nil {
		t.Fatalf("GetStickerPackByID failed: %v", err)
	}
	if len(loadedPack.Stickers) != 1 || loadedPack.Stickers[0].Label != "Dim Sum" {
		t.Fatalf("unexpected stickers on pack: %+v", loadedPack.Stickers)
	}

	sticker.Label = "Neon Dim Sum"
	if err := st.UpdateSticker(ctx, sticker); err != nil {
		t.Fatalf("UpdateSticker failed: %v", err)
	}
	if err := st.DeleteSticker(ctx, sticker.ID); err != nil {
		t.Fatalf("DeleteSticker failed: %v", err)
	}
	if err := st.DeleteStickerPack(ctx, pack.ID); err != nil {
		t.Fatalf("DeleteStickerPack failed: %v", err)
	}

	// Theme World CRUD
	tw := &ThemeWorld{
		ID:        "theme-hk",
		Slug:      "hong-kong-night",
		Name:      "Hong Kong Night",
		Tagline:   "Neon rain and midnight dim sum",
		Status:    StatusPublished,
		SortOrder: 7,
		Config:    json.RawMessage(`{"motionMood":"crisp"}`),
	}
	if err := st.CreateThemeWorld(ctx, tw); err != nil {
		t.Fatalf("CreateThemeWorld failed: %v", err)
	}
	tw.Status = StatusArchived
	if err := st.UpdateThemeWorld(ctx, tw); err != nil {
		t.Fatalf("UpdateThemeWorld failed: %v", err)
	}
	pubThemes, _ := st.ListThemeWorlds(ctx, true)
	if len(pubThemes) != 6 {
		t.Fatalf("expected archived theme to be omitted from published list, got %d", len(pubThemes))
	}

	// Owner-scoped postcard listing
	if err := st.CreatePostcard(ctx, &Postcard{
		ID:            "p-1",
		Slug:          "slug111111",
		Mode:          ModeGroup,
		ThemeJSON:     json.RawMessage(`{}`),
		ContentJSON:   json.RawMessage(`{"title":"Party A"}`),
		OwnerUserID:   "user_a",
		HostTokenHash: "hash1",
	}); err != nil {
		t.Fatalf("CreatePostcard 1 failed: %v", err)
	}
	if err := st.CreatePostcard(ctx, &Postcard{
		ID:            "p-2",
		Slug:          "slug222222",
		Mode:          ModePersonal,
		ThemeJSON:     json.RawMessage(`{}`),
		ContentJSON:   json.RawMessage(`{"title":"Party B"}`),
		OwnerUserID:   "user_b",
		HostTokenHash: "hash2",
	}); err != nil {
		t.Fatalf("CreatePostcard 2 failed: %v", err)
	}
	_ = st.CreateRSVP(ctx, &RSVP{
		ID:         "r-1",
		PostcardID: "p-1",
		GuestName:  "Alice",
		Status:     RSVPStatusGoing,
	})

	ownerCards, err := st.ListPostcardsByOwner(ctx, "user_a")
	if err != nil {
		t.Fatalf("ListPostcardsByOwner failed: %v", err)
	}
	if len(ownerCards) != 1 || ownerCards[0].Postcard.ID != "p-1" || ownerCards[0].Summary.Going != 1 {
		t.Fatalf("unexpected owner cards: %+v", ownerCards)
	}

	allCards, err := st.ListAllPostcards(ctx)
	if err != nil {
		t.Fatalf("ListAllPostcards failed: %v", err)
	}
	if len(allCards) != 2 {
		t.Fatalf("expected 2 total cards, got %d", len(allCards))
	}
}
