package store

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
)

func TestOpenRejectsInvalidDatabaseURL(t *testing.T) {
	ctx := context.Background()
	for _, bad := range []string{"", "   ", "./data/postcards.db", ":memory:", "mysql://user:pass@localhost/db"} {
		if _, err := Open(ctx, bad); err == nil {
			t.Errorf("Open(%q) expected error, got nil", bad)
		}
	}
}

func TestStorePostcardsAndRSVPs(t *testing.T) {
	ctx := context.Background()
	st, dsn, schema := openTestWithSchema(t)

	rawToken, hashHex, err := GenerateHostToken()
	if err != nil {
		t.Fatalf("GenerateHostToken failed: %v", err)
	}
	if rawToken == hashHex {
		t.Fatalf("expected hashed token to differ from raw token")
	}
	if !VerifyHostToken(rawToken, hashHex) {
		t.Fatalf("expected VerifyHostToken to succeed for valid token")
	}
	if VerifyHostToken("wrong-token", hashHex) {
		t.Fatalf("expected VerifyHostToken to fail for wrong token")
	}

	slug, err := GenerateSlug()
	if err != nil {
		t.Fatalf("GenerateSlug failed: %v", err)
	}
	if len(slug) != 10 {
		t.Fatalf("expected 10-char slug, got %d (%q)", len(slug), slug)
	}

	card := &Postcard{
		ID:            "card-1",
		Slug:          slug,
		Mode:          ModeGroup,
		ThemeJSON:     json.RawMessage(`{"preset":"vintage-air-mail"}`),
		ContentJSON:   json.RawMessage(`{"title":"Rooftop Dinner","message":"Join us!"}`),
		PhotoURL:      "https://media.example.com/uploads/abc.jpg",
		OwnerUserID:   "user-owner-1",
		HostTokenHash: hashHex,
	}
	if err := st.CreatePostcard(ctx, card); err != nil {
		t.Fatalf("CreatePostcard failed: %v", err)
	}

	got, err := st.GetPostcardBySlug(ctx, slug)
	if err != nil {
		t.Fatalf("GetPostcardBySlug failed: %v", err)
	}
	if got.ID != card.ID || got.Mode != ModeGroup || got.HostTokenHash != hashHex || got.OwnerUserID != "user-owner-1" {
		t.Fatalf("unexpected postcard: %+v", got)
	}

	_, err = st.GetPostcardBySlug(ctx, "does-not-exist")
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}

	if err := st.CreateRSVP(ctx, &RSVP{
		ID:         "rsvp-1",
		PostcardID: card.ID,
		GuestName:  "Maya",
		Status:     RSVPStatusGoing,
		Note:       "Bringing wine!",
	}); err != nil {
		t.Fatalf("CreateRSVP 1 failed: %v", err)
	}

	if err := st.CreateRSVP(ctx, &RSVP{
		ID:         "rsvp-2",
		PostcardID: card.ID,
		GuestName:  "Liam",
		Status:     RSVPStatusMaybe,
		Note:       "Checking flights",
	}); err != nil {
		t.Fatalf("CreateRSVP 2 failed: %v", err)
	}

	rsvps, err := st.ListRSVPsByPostcardID(ctx, card.ID)
	if err != nil {
		t.Fatalf("ListRSVPsByPostcardID failed: %v", err)
	}
	if len(rsvps) != 2 {
		t.Fatalf("expected 2 rsvps, got %d", len(rsvps))
	}

	summary := SummarizeRSVPs(rsvps)
	if summary.Total != 2 || summary.Going != 1 || summary.Maybe != 1 || summary.Declined != 0 {
		t.Fatalf("unexpected summary: %+v", summary)
	}

	// Verify idempotent re-open preserves existing records
	st2, err := openWithSearchPath(ctx, dsn, schema)
	if err != nil {
		t.Fatalf("re-open store on existing schema failed: %v", err)
	}
	defer st2.Close()

	gotAgain, err := st2.GetPostcardBySlug(ctx, slug)
	if err != nil || gotAgain.ID != card.ID {
		t.Fatalf("expected existing postcard after re-open, got %+v, err=%v", gotAgain, err)
	}

	// Verify Row-Level Security is enabled on all 6 tables
	expectedTables := []string{"postcards", "rsvps", "fonts", "sticker_packs", "stickers", "theme_worlds"}
	for _, tbl := range expectedTables {
		var rlsEnabled bool
		err := st.db.QueryRowContext(
			ctx,
			`SELECT rowsecurity FROM pg_tables WHERE schemaname = $1 AND tablename = $2`,
			schema, tbl,
		).Scan(&rlsEnabled)
		if err != nil {
			t.Fatalf("query pg_tables for %s.%s: %v", schema, tbl, err)
		}
		if !rlsEnabled {
			t.Errorf("expected rowsecurity = true on %s.%s, got false", schema, tbl)
		}
	}
}

func TestUpdatePostcardLivingPhoto(t *testing.T) {
	ctx := context.Background()
	st, dsn, schema := openTestWithSchema(t)

	_, hashHex, err := GenerateHostToken()
	if err != nil {
		t.Fatalf("GenerateHostToken failed: %v", err)
	}
	slug, err := GenerateSlug()
	if err != nil {
		t.Fatalf("GenerateSlug failed: %v", err)
	}

	card := &Postcard{
		ID:            "card-lp-1",
		Slug:          slug,
		Mode:          ModePersonal,
		ThemeJSON:     json.RawMessage(`{"preset":"cozy"}`),
		ContentJSON:   json.RawMessage(`{"title":"Family Keepsake","message":"Miss you!"}`),
		PhotoURL:      "https://media.example.com/uploads/family.jpg",
		OwnerUserID:   "user-owner-2",
		HostTokenHash: hashHex,
	}
	if err := st.CreatePostcard(ctx, card); err != nil {
		t.Fatalf("CreatePostcard failed: %v", err)
	}

	// Attach AI video renditions
	updated, err := st.UpdatePostcardLivingPhoto(
		ctx,
		slug,
		LivingPhotoModeVideo,
		"https://media.example.com/videos/play-720p.mp4",
		"https://media.example.com/videos/dl-1080p.mp4",
	)
	if err != nil {
		t.Fatalf("UpdatePostcardLivingPhoto (video) failed: %v", err)
	}
	if updated.LivingPhotoMode != LivingPhotoModeVideo ||
		updated.VideoURL != "https://media.example.com/videos/play-720p.mp4" ||
		updated.VideoDownloadURL != "https://media.example.com/videos/dl-1080p.mp4" {
		t.Fatalf("unexpected updated postcard: %+v", updated)
	}

	// Verify idempotent re-open preserves Living Photo fields
	st2, err := openWithSearchPath(ctx, dsn, schema)
	if err != nil {
		t.Fatalf("re-open store failed: %v", err)
	}
	defer st2.Close()
	reloaded, err := st2.GetPostcardBySlug(ctx, slug)
	if err != nil || reloaded.LivingPhotoMode != LivingPhotoModeVideo || reloaded.VideoURL == "" {
		t.Fatalf("expected Living Photo fields preserved after re-open, got %+v, err=%v", reloaded, err)
	}

	// Switch to fallback mode
	updated, err = st.UpdatePostcardLivingPhoto(ctx, slug, LivingPhotoModeFallback, "", "")
	if err != nil {
		t.Fatalf("UpdatePostcardLivingPhoto (fallback) failed: %v", err)
	}
	if updated.LivingPhotoMode != LivingPhotoModeFallback || updated.VideoURL != "" || updated.VideoDownloadURL != "" {
		t.Fatalf("expected fallback mode with empty video URLs, got %+v", updated)
	}

	// Clear back to static
	updated, err = st.UpdatePostcardLivingPhoto(ctx, slug, LivingPhotoModeNone, "", "")
	if err != nil {
		t.Fatalf("UpdatePostcardLivingPhoto (clear) failed: %v", err)
	}
	if updated.LivingPhotoMode != "" || updated.VideoURL != "" || updated.VideoDownloadURL != "" {
		t.Fatalf("expected cleared Living Photo fields, got %+v", updated)
	}

	// Unknown slug returns ErrNotFound
	if _, err := st.UpdatePostcardLivingPhoto(ctx, "no-such-slug", LivingPhotoModeFallback, "", ""); !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound for unknown slug, got %v", err)
	}
}
