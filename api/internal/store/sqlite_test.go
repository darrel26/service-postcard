package store

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
)

func TestStorePostcardsAndRSVPs(t *testing.T) {
	ctx := context.Background()
	st, err := Open(ctx, ":memory:")
	if err != nil {
		t.Fatalf("Open(:memory:) failed: %v", err)
	}
	defer st.Close()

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
		HostTokenHash: hashHex,
	}
	if err := st.CreatePostcard(ctx, card); err != nil {
		t.Fatalf("CreatePostcard failed: %v", err)
	}

	got, err := st.GetPostcardBySlug(ctx, slug)
	if err != nil {
		t.Fatalf("GetPostcardBySlug failed: %v", err)
	}
	if got.ID != card.ID || got.Mode != ModeGroup || got.HostTokenHash != hashHex {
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
}
