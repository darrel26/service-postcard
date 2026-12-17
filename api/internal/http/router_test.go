package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/color"
	"image/jpeg"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/textproto"
	"strings"
	"testing"
	"time"

	"github.com/service-postcard/api/internal/media"
	"github.com/service-postcard/api/internal/store"
)

type mockObjectStore struct {
	puts []struct {
		key         string
		contentType string
		data        []byte
	}
}

func (m *mockObjectStore) Put(_ context.Context, key string, data []byte, contentType string) (string, error) {
	cp := append([]byte(nil), data...)
	m.puts = append(m.puts, struct {
		key         string
		contentType string
		data        []byte
	}{key: key, contentType: contentType, data: cp})
	return "https://media.postcard.example/" + key, nil
}

func newTestRouter(t *testing.T, uploadLimit int) (http.Handler, *mockObjectStore) {
	t.Helper()
	st, err := store.Open(context.Background(), ":memory:")
	if err != nil {
		t.Fatalf("open memory store: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })

	ms := &mockObjectStore{}
	h := NewRouter(Config{
		Store:           st,
		MediaStore:      ms,
		AllowedOrigins:  []string{"http://localhost:3000"},
		UploadRateLimit: uploadLimit,
		UploadWindow:    time.Minute,
	})
	return h, ms
}

func TestPersonalAndGroupPostcardLifecycle(t *testing.T) {
	h, _ := newTestRouter(t, 10)

	// 1. Validation error: empty message
	badReq := httptest.NewRequest(http.MethodPost, "/api/v1/postcards", strings.NewReader(`{
		"mode": "personal",
		"content": {"title": "Coffee?", "message": "   "}
	}`))
	badRec := httptest.NewRecorder()
	h.ServeHTTP(badRec, badReq)
	if badRec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for empty message, got %d: %s", badRec.Code, badRec.Body.String())
	}

	// 2. Create personal postcard
	createPersonal := httptest.NewRequest(http.MethodPost, "/api/v1/postcards", strings.NewReader(`{
		"mode": "personal",
		"theme": {"presetId": "vintage-air-mail"},
		"content": {
			"title": "Coffee this Sunday?",
			"message": "Would love to catch up at our usual spot.",
			"senderName": "Alex",
			"recipientName": "Sam",
			"eventDate": "Sunday 10:30 AM",
			"location": "Blue Bottle Cafe"
		}
	}`))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, createPersonal)
	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201 for personal postcard, got %d: %s", rec.Code, rec.Body.String())
	}

	var created createPostcardResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatalf("decode create response: %v", err)
	}
	if created.Slug == "" || created.HostToken == "" {
		t.Fatalf("expected slug and hostToken, got %+v", created)
	}

	// 3. Fetch postcard by slug
	getRec := httptest.NewRecorder()
	h.ServeHTTP(getRec, httptest.NewRequest(http.MethodGet, "/api/v1/postcards/"+created.Slug, nil))
	if getRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on get postcard, got %d", getRec.Code)
	}
	if strings.Contains(getRec.Body.String(), "hostToken") {
		t.Fatalf("public postcard response must not leak hostToken")
	}

	// 4. Submit personal RSVP
	rsvpRec := httptest.NewRecorder()
	h.ServeHTTP(rsvpRec, httptest.NewRequest(http.MethodPost, "/api/v1/postcards/"+created.Slug+"/rsvps", strings.NewReader(`{
		"guestName": "Sam",
		"status": "going",
		"note": "Count me in!"
	}`)))
	if rsvpRec.Code != http.StatusCreated {
		t.Fatalf("expected 201 on RSVP, got %d: %s", rsvpRec.Code, rsvpRec.Body.String())
	}

	// 5. Reject invalid RSVP status & empty guestName
	badRsvp := httptest.NewRecorder()
	h.ServeHTTP(badRsvp, httptest.NewRequest(http.MethodPost, "/api/v1/postcards/"+created.Slug+"/rsvps", strings.NewReader(`{
		"guestName": "",
		"status": "unknown"
	}`)))
	if badRsvp.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 on invalid RSVP, got %d", badRsvp.Code)
	}

	// 6. Unauthorized host manage without/wrong token
	unauthRec := httptest.NewRecorder()
	unauthReq := httptest.NewRequest(http.MethodGet, "/api/v1/postcards/"+created.Slug+"/manage", nil)
	unauthReq.Header.Set("X-Host-Token", "wrong-token")
	h.ServeHTTP(unauthRec, unauthReq)
	if unauthRec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for wrong host token, got %d", unauthRec.Code)
	}
	if strings.Contains(unauthRec.Body.String(), "Count me in!") {
		t.Fatalf("unauthorized response must not leak RSVP notes")
	}

	// 7. Authorized host manage with valid token
	authRec := httptest.NewRecorder()
	authReq := httptest.NewRequest(http.MethodGet, "/api/v1/postcards/"+created.Slug+"/manage", nil)
	authReq.Header.Set("X-Host-Token", created.HostToken)
	h.ServeHTTP(authRec, authReq)
	if authRec.Code != http.StatusOK {
		t.Fatalf("expected 200 for valid host token, got %d: %s", authRec.Code, authRec.Body.String())
	}
	var managed managePostcardResponse
	if err := json.Unmarshal(authRec.Body.Bytes(), &managed); err != nil {
		t.Fatalf("decode manage response: %v", err)
	}
	if managed.Summary.Going != 1 || len(managed.RSVPs) != 1 || managed.RSVPs[0].Note != "Count me in!" {
		t.Fatalf("unexpected manage payload: %+v", managed)
	}

	// 8. Group postcard with multiple guests
	groupRec := httptest.NewRecorder()
	h.ServeHTTP(groupRec, httptest.NewRequest(http.MethodPost, "/api/v1/postcards", strings.NewReader(`{
		"mode": "group",
		"theme": {"presetId": "midnight-candlelight"},
		"content": {
			"title": "Rooftop Dinner",
			"message": "Celebrate under the stars.",
			"senderName": "Jordan"
		}
	}`)))
	if groupRec.Code != http.StatusCreated {
		t.Fatalf("expected 201 for group postcard, got %d", groupRec.Code)
	}
	var groupCreated createPostcardResponse
	_ = json.Unmarshal(groupRec.Body.Bytes(), &groupCreated)

	for _, payload := range []string{
		`{"guestName":"Maya","status":"going","note":"Bringing dessert"}`,
		`{"guestName":"Noah","status":"maybe","note":"Checking schedule"}`,
		`{"guestName":"Eli","status":"declined","note":"Out of town"}`,
	} {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/v1/postcards/"+groupCreated.Slug+"/rsvps", strings.NewReader(payload)))
		if rec.Code != http.StatusCreated {
			t.Fatalf("group RSVP failed: %d %s", rec.Code, rec.Body.String())
		}
	}

	groupManageRec := httptest.NewRecorder()
	h.ServeHTTP(groupManageRec, httptest.NewRequest(http.MethodGet, "/api/v1/postcards/"+groupCreated.Slug+"/manage?token="+groupCreated.HostToken, nil))
	if groupManageRec.Code != http.StatusOK {
		t.Fatalf("expected 200 for group manage via query token, got %d", groupManageRec.Code)
	}
	var groupManaged managePostcardResponse
	_ = json.Unmarshal(groupManageRec.Body.Bytes(), &groupManaged)
	if groupManaged.Summary.Total != 3 || groupManaged.Summary.Going != 1 || groupManaged.Summary.Maybe != 1 || groupManaged.Summary.Declined != 1 {
		t.Fatalf("unexpected group summary: %+v", groupManaged.Summary)
	}
}

func makeMultipartUpload(t *testing.T, filename, mimeType string, content []byte) (*bytes.Buffer, string) {
	t.Helper()
	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	hdr := make(textproto.MIMEHeader)
	hdr.Set("Content-Disposition", `form-data; name="file"; filename="`+filename+`"`)
	hdr.Set("Content-Type", mimeType)
	part, err := mw.CreatePart(hdr)
	if err != nil {
		t.Fatalf("create multipart part: %v", err)
	}
	if _, err := part.Write(content); err != nil {
		t.Fatalf("write part: %v", err)
	}
	_ = mw.Close()
	return &body, mw.FormDataContentType()
}

func makeTinyJPEG(t *testing.T) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 16, 16))
	img.Set(0, 0, color.RGBA{R: 255, G: 0, B: 0, A: 255})
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, img, nil); err != nil {
		t.Fatalf("encode tiny jpeg: %v", err)
	}
	return buf.Bytes()
}

func TestUploadHandlerSecurityAndRateLimit(t *testing.T) {
	h, ms := newTestRouter(t, 2)

	// 1. Disguised SVG labeled as image/png must be rejected with 415 and write nothing
	svgBody, svgCT := makeMultipartUpload(t, "evil.png", "image/png", []byte(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`))
	svgReq := httptest.NewRequest(http.MethodPost, "/api/v1/uploads", svgBody)
	svgReq.Header.Set("Content-Type", svgCT)
	svgReq.RemoteAddr = "198.51.100.10:1234"
	svgRec := httptest.NewRecorder()
	h.ServeHTTP(svgRec, svgReq)
	if svgRec.Code != http.StatusUnsupportedMediaType {
		t.Fatalf("expected 415 for disguised SVG, got %d: %s", svgRec.Code, svgRec.Body.String())
	}
	if len(ms.puts) != 0 {
		t.Fatalf("expected 0 writes to object store on rejected SVG, got %d", len(ms.puts))
	}

	// 2. Valid JPEG upload succeeds with UUID key and isolated media origin
	jpgBytes := makeTinyJPEG(t)
	jpgBody, jpgCT := makeMultipartUpload(t, "../../etc/passwd.jpg", "image/jpeg", jpgBytes)
	jpgReq := httptest.NewRequest(http.MethodPost, "/api/v1/uploads", jpgBody)
	jpgReq.Header.Set("Content-Type", jpgCT)
	jpgReq.RemoteAddr = "198.51.100.10:1235"
	jpgRec := httptest.NewRecorder()
	h.ServeHTTP(jpgRec, jpgReq)
	if jpgRec.Code != http.StatusCreated {
		t.Fatalf("expected 201 for valid JPEG, got %d: %s", jpgRec.Code, jpgRec.Body.String())
	}
	var upResp uploadResponse
	_ = json.Unmarshal(jpgRec.Body.Bytes(), &upResp)
	if !strings.HasPrefix(upResp.URL, "https://media.postcard.example/uploads/") || strings.Contains(upResp.URL, "passwd") {
		t.Fatalf("unexpected upload URL: %s", upResp.URL)
	}
	if len(ms.puts) != 1 || ms.puts[0].contentType != "image/jpeg" {
		t.Fatalf("unexpected mock store writes: %+v", ms.puts)
	}

	// 3. Third request from same IP hits rate limit (limit=2) -> 429
	rlBody, rlCT := makeMultipartUpload(t, "ok.jpg", "image/jpeg", jpgBytes)
	rlReq := httptest.NewRequest(http.MethodPost, "/api/v1/uploads", rlBody)
	rlReq.Header.Set("Content-Type", rlCT)
	rlReq.RemoteAddr = "198.51.100.10:1236"
	rlRec := httptest.NewRecorder()
	h.ServeHTTP(rlRec, rlReq)
	if rlRec.Code != http.StatusTooManyRequests {
		t.Fatalf("expected 429 on rate limit exhaustion, got %d: %s", rlRec.Code, rlRec.Body.String())
	}

	// 4. Oversized upload from a different IP -> 413
	bigPayload := make([]byte, media.MaxUploadBytes+100*1024)
	bigReq := httptest.NewRequest(http.MethodPost, "/api/v1/uploads", bytes.NewReader(bigPayload))
	bigReq.RemoteAddr = "198.51.100.99:9999"
	bigRec := httptest.NewRecorder()
	h.ServeHTTP(bigRec, bigReq)
	if bigRec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("expected 413 for oversized upload, got %d: %s", bigRec.Code, bigRec.Body.String())
	}
}
