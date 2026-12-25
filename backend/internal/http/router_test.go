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
	"github.com/service-postcard/api/internal/postcard"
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
	st := store.OpenTest(t)

	ms := &mockObjectStore{}
	h := NewRouter(Config{
		Store:      st,
		MediaStore: ms,
		TokenVerifier: &staticTestVerifier{
			tokens: map[string]*AuthUser{
				"party-1": {UserID: "user_party_1", Role: RolePartyholder},
				"party-2": {UserID: "user_party_2", Role: RolePartyholder},
				"admin-1": {UserID: "user_admin_1", Role: RoleAdmin},
			},
		},
		AllowedOrigins:  []string{"http://localhost:3000"},
		UploadRateLimit: uploadLimit,
		UploadWindow:    time.Minute,
	})
	return h, ms
}

func withBearer(req *http.Request, token string) *http.Request {
	req.Header.Set("Authorization", "Bearer "+token)
	return req
}

func TestPersonalAndGroupPostcardLifecycle(t *testing.T) {
	h, _ := newTestRouter(t, 10)

	// 0. Unauthenticated postcard creation must fail with 401
	unauthCreate := httptest.NewRequest(http.MethodPost, "/api/v1/postcards", strings.NewReader(`{
		"mode": "personal",
		"content": {"title": "Coffee?", "message": "Hi"}
	}`))
	unauthCreateRec := httptest.NewRecorder()
	h.ServeHTTP(unauthCreateRec, unauthCreate)
	if unauthCreateRec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for unauthenticated postcard creation, got %d", unauthCreateRec.Code)
	}

	// 1. Validation error: empty message
	badReq := withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/postcards", strings.NewReader(`{
		"mode": "personal",
		"content": {"title": "Coffee?", "message": "   "}
	}`)), "party-1")
	badRec := httptest.NewRecorder()
	h.ServeHTTP(badRec, badReq)
	if badRec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for empty message, got %d: %s", badRec.Code, badRec.Body.String())
	}

	// 2. Create personal postcard
	createPersonal := withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/postcards", strings.NewReader(`{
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
	}`)), "party-1")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, createPersonal)
	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201 for personal postcard, got %d: %s", rec.Code, rec.Body.String())
	}

	var created createPostcardResponse
	decodeEnvelopeData(t, rec.Body.Bytes(), &created)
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
	if strings.Contains(getRec.Body.String(), "ownerUserId") {
		t.Fatalf("public postcard response must not leak ownerUserId")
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
	var createdRSVP createRSVPResponse
	decodeEnvelopeData(t, rsvpRec.Body.Bytes(), &createdRSVP)
	if createdRSVP.ID == "" || createdRSVP.EditToken == "" {
		t.Fatalf("expected RSVP id and editToken, got %+v", createdRSVP)
	}

	// 4b. Reject RSVP update with missing/wrong edit token
	badUpdateReq := httptest.NewRequest(http.MethodPut, "/api/v1/postcards/"+created.Slug+"/rsvps/"+createdRSVP.ID, strings.NewReader(`{
		"guestName": "Sam",
		"status": "declined",
		"note": "Changed plans"
	}`))
	badUpdateReq.Header.Set("X-RSVP-Edit-Token", "wrong-edit-token")
	badUpdateRec := httptest.NewRecorder()
	h.ServeHTTP(badUpdateRec, badUpdateReq)
	if badUpdateRec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 on RSVP update with wrong token, got %d", badUpdateRec.Code)
	}

	// 4c. Update RSVP in place with valid edit token (no duplicate row)
	updateReq := httptest.NewRequest(http.MethodPut, "/api/v1/postcards/"+created.Slug+"/rsvps/"+createdRSVP.ID, strings.NewReader(`{
		"guestName": "Sam",
		"status": "going",
		"note": "Count me in!"
	}`))
	updateReq.Header.Set("X-RSVP-Edit-Token", createdRSVP.EditToken)
	updateRec := httptest.NewRecorder()
	h.ServeHTTP(updateRec, updateReq)
	if updateRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on RSVP update, got %d: %s", updateRec.Code, updateRec.Body.String())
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
	decodeEnvelopeData(t, authRec.Body.Bytes(), &managed)
	if managed.Summary.Going != 1 || len(managed.RSVPs) != 1 || managed.RSVPs[0].Note != "Count me in!" {
		t.Fatalf("unexpected manage payload: %+v", managed)
	}

	// 7b. Authorized host manage via owner JWT, forbidden for other partyholder, allowed for admin
	ownerRec := httptest.NewRecorder()
	h.ServeHTTP(ownerRec, withBearer(httptest.NewRequest(http.MethodGet, "/api/v1/postcards/"+created.Slug+"/manage", nil), "party-1"))
	if ownerRec.Code != http.StatusOK {
		t.Fatalf("expected 200 for owner JWT manage, got %d", ownerRec.Code)
	}
	otherRec := httptest.NewRecorder()
	h.ServeHTTP(otherRec, withBearer(httptest.NewRequest(http.MethodGet, "/api/v1/postcards/"+created.Slug+"/manage", nil), "party-2"))
	if otherRec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for non-owner JWT manage, got %d", otherRec.Code)
	}
	adminRec := httptest.NewRecorder()
	h.ServeHTTP(adminRec, withBearer(httptest.NewRequest(http.MethodGet, "/api/v1/postcards/"+created.Slug+"/manage", nil), "admin-1"))
	if adminRec.Code != http.StatusOK {
		t.Fatalf("expected 200 for admin JWT manage, got %d", adminRec.Code)
	}

	// 8. Group postcard with multiple guests
	groupRec := httptest.NewRecorder()
	h.ServeHTTP(groupRec, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/postcards", strings.NewReader(`{
		"mode": "group",
		"theme": {"presetId": "midnight-candlelight"},
		"content": {
			"title": "Rooftop Dinner",
			"message": "Celebrate under the stars.",
			"senderName": "Jordan"
		}
	}`)), "party-2"))
	if groupRec.Code != http.StatusCreated {
		t.Fatalf("expected 201 for group postcard, got %d", groupRec.Code)
	}
	var groupCreated createPostcardResponse
	decodeEnvelopeData(t, groupRec.Body.Bytes(), &groupCreated)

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

	// Query-string host token must be rejected to prevent secret leakage in logs/Referers.
	queryTokenRec := httptest.NewRecorder()
	h.ServeHTTP(queryTokenRec, httptest.NewRequest(http.MethodGet, "/api/v1/postcards/"+groupCreated.Slug+"/manage?token="+groupCreated.HostToken, nil))
	if queryTokenRec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for group manage via query token, got %d", queryTokenRec.Code)
	}

	groupManageRec := httptest.NewRecorder()
	groupManageReq := httptest.NewRequest(http.MethodGet, "/api/v1/postcards/"+groupCreated.Slug+"/manage", nil)
	groupManageReq.Header.Set("X-Host-Token", groupCreated.HostToken)
	h.ServeHTTP(groupManageRec, groupManageReq)
	if groupManageRec.Code != http.StatusOK {
		t.Fatalf("expected 200 for group manage via X-Host-Token header, got %d", groupManageRec.Code)
	}
	var groupManaged managePostcardResponse
	decodeEnvelopeData(t, groupManageRec.Body.Bytes(), &groupManaged)
	if groupManaged.Summary.Total != 3 || groupManaged.Summary.Going != 1 || groupManaged.Summary.Maybe != 1 || groupManaged.Summary.Declined != 1 {
		t.Fatalf("unexpected group summary: %+v", groupManaged.Summary)
	}
}

func TestSecurityValidationAndClientIP(t *testing.T) {
	// Validate theme CSS injection rejection and fail-closed unmarshaling
	if err := postcard.ValidateSnapshot(json.RawMessage(`{"font":{"source":"woff2","cssFamily":"Bad\n} body{color:red}","fileUrl":"https://media.example/f.woff2"}}`)); err == nil {
		t.Fatalf("expected error for CSS injection in font.cssFamily")
	}
	if err := postcard.ValidateSnapshot(json.RawMessage(`{"placedStickers":"not-an-array"}`)); err == nil {
		t.Fatalf("expected fail-closed error for malformed placedStickers type")
	}
	if err := postcard.ValidateSnapshot(json.RawMessage(`{"surface":{"deskTextureUrl":"javascript:alert(1)"}}`)); err == nil {
		t.Fatalf("expected error for non-http surface texture URL")
	}

	// Untrusted peer cannot spoof X-Forwarded-For
	sNoProxy := &server{}
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.RemoteAddr = "198.51.100.10:12345"
	req.Header.Set("X-Forwarded-For", "203.0.113.99")
	if got := sNoProxy.extractClientIP(req); got != "198.51.100.10" {
		t.Fatalf("expected untrusted peer IP 198.51.100.10, got %q", got)
	}

	// Trusted proxy walks rightmost untrusted hop
	sWithProxy := &server{trustedProxies: parseTrustedProxies([]string{"10.0.0.0/8"})}
	req2 := httptest.NewRequest(http.MethodGet, "/", nil)
	req2.RemoteAddr = "10.0.0.5:54321"
	req2.Header.Set("X-Forwarded-For", "1.1.1.1, 203.0.113.42, 10.0.0.2")
	if got := sWithProxy.extractClientIP(req2); got != "203.0.113.42" {
		t.Fatalf("expected rightmost untrusted IP 203.0.113.42, got %q", got)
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
	svgReq := withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/uploads", svgBody), "party-1")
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
	jpgReq := withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/uploads", jpgBody), "party-1")
	jpgReq.Header.Set("Content-Type", jpgCT)
	jpgReq.RemoteAddr = "198.51.100.10:1235"
	jpgRec := httptest.NewRecorder()
	h.ServeHTTP(jpgRec, jpgReq)
	if jpgRec.Code != http.StatusCreated {
		t.Fatalf("expected 201 for valid JPEG, got %d: %s", jpgRec.Code, jpgRec.Body.String())
	}
	var upResp uploadResponse
	decodeEnvelopeData(t, jpgRec.Body.Bytes(), &upResp)
	if !strings.HasPrefix(upResp.URL, "https://media.postcard.example/uploads/") || strings.Contains(upResp.URL, "passwd") {
		t.Fatalf("unexpected upload URL: %s", upResp.URL)
	}
	if len(ms.puts) != 1 || ms.puts[0].contentType != "image/jpeg" {
		t.Fatalf("unexpected mock store writes: %+v", ms.puts)
	}

	// 3. Third request from same IP hits rate limit (limit=2) -> 429
	rlBody, rlCT := makeMultipartUpload(t, "ok.jpg", "image/jpeg", jpgBytes)
	rlReq := withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/uploads", rlBody), "party-1")
	rlReq.Header.Set("Content-Type", rlCT)
	rlReq.RemoteAddr = "198.51.100.10:1236"
	rlRec := httptest.NewRecorder()
	h.ServeHTTP(rlRec, rlReq)
	if rlRec.Code != http.StatusTooManyRequests {
		t.Fatalf("expected 429 on rate limit exhaustion, got %d: %s", rlRec.Code, rlRec.Body.String())
	}

	// 4. Same user from a different IP still hits per-user rate limit (limit=2) -> 429
	userRLBody, userRLCT := makeMultipartUpload(t, "ok2.jpg", "image/jpeg", jpgBytes)
	userRLReq := withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/uploads", userRLBody), "party-1")
	userRLReq.Header.Set("Content-Type", userRLCT)
	userRLReq.RemoteAddr = "198.51.100.98:9998"
	userRLRec := httptest.NewRecorder()
	h.ServeHTTP(userRLRec, userRLReq)
	if userRLRec.Code != http.StatusTooManyRequests {
		t.Fatalf("expected 429 on per-user rate limit exhaustion, got %d: %s", userRLRec.Code, userRLRec.Body.String())
	}

	// 5. Oversized upload from a different IP and user -> 413
	bigPayload := make([]byte, media.MaxUploadBytes+100*1024)
	bigReq := withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/uploads", bytes.NewReader(bigPayload)), "party-2")
	bigReq.RemoteAddr = "198.51.100.99:9999"
	bigRec := httptest.NewRecorder()
	h.ServeHTTP(bigRec, bigReq)
	if bigRec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("expected 413 for oversized upload, got %d: %s", bigRec.Code, bigRec.Body.String())
	}
}

func TestCatalogAdminRBACAndCRUD(t *testing.T) {
	h, _ := newTestRouter(t, 10)

	// 1. Public catalog returns seeded 6 themes and 4 fonts
	catRec := httptest.NewRecorder()
	h.ServeHTTP(catRec, httptest.NewRequest(http.MethodGet, "/api/v1/catalog", nil))
	if catRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on catalog, got %d", catRec.Code)
	}
	var cat catalogResponse
	decodeEnvelopeData(t, catRec.Body.Bytes(), &cat)
	if len(cat.Themes) != 6 || len(cat.Fonts) != 4 {
		t.Fatalf("expected 6 themes & 4 fonts, got %d themes & %d fonts", len(cat.Themes), len(cat.Fonts))
	}

	// 2. RBAC on admin endpoints: 401 without token, 403 for partyholder
	rec401 := httptest.NewRecorder()
	h.ServeHTTP(rec401, httptest.NewRequest(http.MethodGet, "/api/v1/admin/themes", nil))
	if rec401.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 on admin endpoint without token, got %d", rec401.Code)
	}
	rec403 := httptest.NewRecorder()
	h.ServeHTTP(rec403, withBearer(httptest.NewRequest(http.MethodGet, "/api/v1/admin/themes", nil), "party-1"))
	if rec403.Code != http.StatusForbidden {
		t.Fatalf("expected 403 on admin endpoint for partyholder, got %d", rec403.Code)
	}

	// 3. Admin creates font, sticker pack + sticker, and theme world
	fontRec := httptest.NewRecorder()
	h.ServeHTTP(fontRec, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/admin/fonts", strings.NewReader(`{
		"slug":"noto-serif-jp","name":"Noto Serif JP","source":"google","cssFamily":"Noto Serif JP","googleWeights":[400,700],"status":"published"
	}`)), "admin-1"))
	if fontRec.Code != http.StatusCreated {
		t.Fatalf("expected 201 creating font, got %d: %s", fontRec.Code, fontRec.Body.String())
	}

	packRec := httptest.NewRecorder()
	h.ServeHTTP(packRec, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/admin/sticker-packs", strings.NewReader(`{
		"slug":"hk-neon","name":"Hong Kong Neon","status":"published"
	}`)), "admin-1"))
	if packRec.Code != http.StatusCreated {
		t.Fatalf("expected 201 creating pack, got %d: %s", packRec.Code, packRec.Body.String())
	}
	var pack store.StickerPack
	decodeEnvelopeData(t, packRec.Body.Bytes(), &pack)

	stkRec := httptest.NewRecorder()
	h.ServeHTTP(stkRec, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/admin/sticker-packs/"+pack.ID+"/stickers", strings.NewReader(`{
		"label":"Neon Sign","imageUrl":"https://media.postcard.example/assets/neon.png","defaultScale":1.0,"defaultTiltDeg":-3
	}`)), "admin-1"))
	if stkRec.Code != http.StatusCreated {
		t.Fatalf("expected 201 creating sticker, got %d: %s", stkRec.Code, stkRec.Body.String())
	}

	// 4. Reject invalid Spotify URL on theme creation
	badThemeRec := httptest.NewRecorder()
	h.ServeHTTP(badThemeRec, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/admin/themes", strings.NewReader(`{
		"slug":"bad-spotify","name":"Bad Spotify","status":"published",
		"config":{"audio":{"kind":"spotify","spotifyUrl":"https://evil.example/track/123"}}
	}`)), "admin-1"))
	if badThemeRec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid Spotify URL, got %d: %s", badThemeRec.Code, badThemeRec.Body.String())
	}

	// 5. Accept valid Spotify URL on theme creation
	goodThemeRec := httptest.NewRecorder()
	h.ServeHTTP(goodThemeRec, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/admin/themes", strings.NewReader(`{
		"slug":"hk-night","name":"Hong Kong Night","status":"published",
		"config":{"audio":{"kind":"spotify","spotifyUrl":"https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT"}}
	}`)), "admin-1"))
	if goodThemeRec.Code != http.StatusCreated {
		t.Fatalf("expected 201 for valid theme, got %d: %s", goodThemeRec.Code, goodThemeRec.Body.String())
	}

	// 6. Enforce 12-sticker cap on postcard creation
	stickers := make([]string, 13)
	for i := range stickers {
		stickers[i] = `{"face":"front","xPct":50,"yPct":50,"scale":1,"rotationDeg":0}`
	}
	tooManyStickersRec := httptest.NewRecorder()
	h.ServeHTTP(tooManyStickersRec, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/postcards", strings.NewReader(`{
		"mode":"personal",
		"theme":{"placedStickers":[`+strings.Join(stickers, ",")+`]},
		"content":{"title":"Hi","message":"Hello"}
	}`)), "party-1"))
	if tooManyStickersRec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for 13 stickers, got %d: %s", tooManyStickersRec.Code, tooManyStickersRec.Body.String())
	}

	// 7. Admin font & audio upload validation
	woff2 := make([]byte, 64)
	copy(woff2[:4], []byte("wOF2"))
	fontUpRec := httptest.NewRecorder()
	h.ServeHTTP(fontUpRec, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/admin/uploads/font", bytes.NewReader(woff2)), "admin-1"))
	if fontUpRec.Code != http.StatusCreated {
		t.Fatalf("expected 201 for valid woff2 upload, got %d: %s", fontUpRec.Code, fontUpRec.Body.String())
	}

	badAudioRec := httptest.NewRecorder()
	h.ServeHTTP(badAudioRec, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/admin/uploads/audio", strings.NewReader("<html>nope</html>")), "admin-1"))
	if badAudioRec.Code != http.StatusUnsupportedMediaType {
		t.Fatalf("expected 415 for disguised HTML audio upload, got %d", badAudioRec.Code)
	}
}

func TestEndToEndAdminCatalogToAttenderSnapshotPreservation(t *testing.T) {
	h, _ := newTestRouter(t, 20)

	// 1. Admin creates Font, Sticker Pack + Stickers, and Theme World
	fontRec := httptest.NewRecorder()
	h.ServeHTTP(fontRec, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/admin/fonts", strings.NewReader(`{
		"slug":"hk-display","name":"HK Display","source":"google","cssFamily":"Noto Sans HK","googleWeights":[400,700],"status":"published"
	}`)), "admin-1"))
	if fontRec.Code != http.StatusCreated {
		t.Fatalf("create font failed: %d %s", fontRec.Code, fontRec.Body.String())
	}

	packRec := httptest.NewRecorder()
	h.ServeHTTP(packRec, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/admin/sticker-packs", strings.NewReader(`{
		"slug":"hk-pack","name":"HK Pack","status":"published"
	}`)), "admin-1"))
	if packRec.Code != http.StatusCreated {
		t.Fatalf("create pack failed: %d %s", packRec.Code, packRec.Body.String())
	}
	var pack store.StickerPack
	decodeEnvelopeData(t, packRec.Body.Bytes(), &pack)

	stkRec := httptest.NewRecorder()
	h.ServeHTTP(stkRec, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/admin/sticker-packs/"+pack.ID+"/stickers", strings.NewReader(`{
		"label":"Tram","imageUrl":"https://media.postcard.example/assets/tram.png","defaultScale":1,"defaultTiltDeg":-4
	}`)), "admin-1"))
	if stkRec.Code != http.StatusCreated {
		t.Fatalf("create sticker failed: %d %s", stkRec.Code, stkRec.Body.String())
	}

	themeRec := httptest.NewRecorder()
	h.ServeHTTP(themeRec, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/admin/themes", strings.NewReader(`{
		"slug":"hk-neon-world","name":"Hong Kong Neon","tagline":"Electric harbor nights","status":"published",
		"config":{
			"surface":{"deskBg":"#0d0f18","cardBg":"#171a29","cardBorder":"#ff3e7f","textPrimary":"#ffffff","textMuted":"#c3c9d9","accentColor":"#00f0ff","isDark":true},
			"audio":{"kind":"spotify","spotifyUrl":"https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT"},
			"ambientEffect":{"kind":"soft-glow","color":"#ff3e7f","intensity":0.35}
		}
	}`)), "admin-1"))
	if themeRec.Code != http.StatusCreated {
		t.Fatalf("create theme failed: %d %s", themeRec.Code, themeRec.Body.String())
	}
	var theme store.ThemeWorld
	decodeEnvelopeData(t, themeRec.Body.Bytes(), &theme)

	// 2. Partyholder publishes a postcard mixing stickers on both front and back faces
	createRec := httptest.NewRecorder()
	h.ServeHTTP(createRec, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/postcards", strings.NewReader(`{
		"mode":"group",
		"theme":{
			"version":2,
			"themeWorldSlug":"hk-neon-world",
			"surface":{"deskBg":"#0d0f18","cardBg":"#171a29","cardBorder":"#ff3e7f","textPrimary":"#ffffff","textMuted":"#c3c9d9","accentColor":"#00f0ff","isDark":true},
			"audio":{"kind":"spotify","spotifyUrl":"https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT"},
			"placedStickers":[
				{"id":"p1","stickerId":"s1","imageUrl":"https://media.postcard.example/assets/tram.png","label":"Tram","face":"front","xPct":25,"yPct":30,"scale":1.1,"rotationDeg":-4,"zIndex":1},
				{"id":"p2","stickerId":"s2","imageUrl":"https://media.postcard.example/assets/neon.png","label":"Neon","face":"back","xPct":75,"yPct":70,"scale":0.9,"rotationDeg":6,"zIndex":2}
			]
		},
		"content":{"title":"Midnight Dim Sum","message":"Meet at Central Pier!","senderName":"Kai"}
	}`)), "party-1"))
	if createRec.Code != http.StatusCreated {
		t.Fatalf("publish postcard failed: %d %s", createRec.Code, createRec.Body.String())
	}
	var created createPostcardResponse
	decodeEnvelopeData(t, createRec.Body.Bytes(), &created)

	// 3. Anonymous attender views postcard and submits RSVP
	rsvpRec := httptest.NewRecorder()
	h.ServeHTTP(rsvpRec, httptest.NewRequest(http.MethodPost, "/api/v1/postcards/"+created.Slug+"/rsvps", strings.NewReader(`{
		"guestName":"Mei","status":"going","note":"Can't wait!"
	}`)))
	if rsvpRec.Code != http.StatusCreated {
		t.Fatalf("anonymous RSVP failed: %d %s", rsvpRec.Code, rsvpRec.Body.String())
	}

	// 4. Admin archives the Theme World
	archiveRec := httptest.NewRecorder()
	h.ServeHTTP(archiveRec, withBearer(httptest.NewRequest(http.MethodPut, "/api/v1/admin/themes/"+theme.ID, strings.NewReader(`{
		"slug":"hk-neon-world","name":"Hong Kong Neon","tagline":"Archived","status":"archived",
		"config":{"surface":{"deskBg":"#0d0f18"}}
	}`)), "admin-1"))
	if archiveRec.Code != http.StatusOK {
		t.Fatalf("archive theme failed: %d %s", archiveRec.Code, archiveRec.Body.String())
	}

	// 5. Public catalog omits the archived theme, while the sent postcard snapshot remains intact
	catRec := httptest.NewRecorder()
	h.ServeHTTP(catRec, httptest.NewRequest(http.MethodGet, "/api/v1/catalog", nil))
	if strings.Contains(catRec.Body.String(), "hk-neon-world") {
		t.Fatalf("expected archived theme to be omitted from public catalog")
	}

	cardRec := httptest.NewRecorder()
	h.ServeHTTP(cardRec, httptest.NewRequest(http.MethodGet, "/api/v1/postcards/"+created.Slug, nil))
	if cardRec.Code != http.StatusOK {
		t.Fatalf("fetch sent postcard after archive failed: %d", cardRec.Code)
	}
	body := cardRec.Body.String()
	if !strings.Contains(body, "hk-neon-world") || !strings.Contains(body, "tram.png") || !strings.Contains(body, "neon.png") {
		t.Fatalf("sent postcard frozen snapshot did not remain intact: %s", body)
	}

	// 6. Partyholder sees their postcard & RSVP count on /api/v1/me/postcards
	meRec := httptest.NewRecorder()
	h.ServeHTTP(meRec, withBearer(httptest.NewRequest(http.MethodGet, "/api/v1/me/postcards", nil), "party-1"))
	if meRec.Code != http.StatusOK || !strings.Contains(meRec.Body.String(), "Midnight Dim Sum") {
		t.Fatalf("expected partyholder dashboard to list postcard, got %d: %s", meRec.Code, meRec.Body.String())
	}
}

func TestAdminVideoUploadAndLivingPhotoAttachment(t *testing.T) {
	h, _ := newTestRouter(t, 20)

	// Create a postcard with a photo as partyholder
	createRec := httptest.NewRecorder()
	h.ServeHTTP(createRec, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/postcards", strings.NewReader(`{
		"mode":"personal",
		"theme":{"version":2,"themeWorldSlug":"vintage-air-mail"},
		"content":{"title":"Sunday Dinner","message":"See you soon","senderName":"Maya"},
		"photoUrl":"https://media.postcard.example/uploads/family.jpg"
	}`)), "party-1"))
	if createRec.Code != http.StatusCreated {
		t.Fatalf("create postcard failed: %d %s", createRec.Code, createRec.Body.String())
	}
	var created createPostcardResponse
	decodeEnvelopeData(t, createRec.Body.Bytes(), &created)

	// Build a minimal valid MP4 header
	validMP4 := make([]byte, 64)
	validMP4[3] = 0x20
	copy(validMP4[4:8], []byte("ftyp"))
	copy(validMP4[8:12], []byte("isom"))

	// Non-admin & anonymous cannot upload video
	anonUp := httptest.NewRecorder()
	h.ServeHTTP(anonUp, httptest.NewRequest(http.MethodPost, "/api/v1/admin/uploads/video", bytes.NewReader(validMP4)))
	if anonUp.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for anonymous video upload, got %d", anonUp.Code)
	}
	partyUp := httptest.NewRecorder()
	h.ServeHTTP(partyUp, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/admin/uploads/video", bytes.NewReader(validMP4)), "party-1"))
	if partyUp.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for partyholder video upload, got %d", partyUp.Code)
	}

	// Admin disguised HTML upload is rejected with 415
	badUp := httptest.NewRecorder()
	h.ServeHTTP(badUp, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/admin/uploads/video", strings.NewReader("<html><script>alert(1)</script></html>")), "admin-1"))
	if badUp.Code != http.StatusUnsupportedMediaType {
		t.Fatalf("expected 415 for HTML disguised as video, got %d: %s", badUp.Code, badUp.Body.String())
	}

	// Admin oversized (>20MB) upload is rejected with 413
	oversized := make([]byte, media.MaxVideoBytes+1024)
	copy(oversized[4:8], []byte("ftyp"))
	copy(oversized[8:12], []byte("isom"))
	bigUp := httptest.NewRecorder()
	h.ServeHTTP(bigUp, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/admin/uploads/video", bytes.NewReader(oversized)), "admin-1"))
	if bigUp.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("expected 413 for oversized video, got %d: %s", bigUp.Code, bigUp.Body.String())
	}

	// Admin valid MP4 upload succeeds
	okUp := httptest.NewRecorder()
	h.ServeHTTP(okUp, withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/admin/uploads/video", bytes.NewReader(validMP4)), "admin-1"))
	if okUp.Code != http.StatusCreated {
		t.Fatalf("expected 201 for valid MP4 upload, got %d: %s", okUp.Code, okUp.Body.String())
	}
	var uploaded struct {
		URL         string `json:"url"`
		ContentType string `json:"contentType"`
	}
	decodeEnvelopeData(t, okUp.Body.Bytes(), &uploaded)
	if uploaded.ContentType != "video/mp4" || !strings.Contains(uploaded.URL, "/videos/") || !strings.HasSuffix(uploaded.URL, ".mp4") {
		t.Fatalf("unexpected upload response: %+v", uploaded)
	}

	// Non-admin cannot look up or attach living photo
	partyGet := httptest.NewRecorder()
	h.ServeHTTP(partyGet, withBearer(httptest.NewRequest(http.MethodGet, "/api/v1/admin/postcards/"+created.Slug, nil), "party-1"))
	if partyGet.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for partyholder admin postcard lookup, got %d", partyGet.Code)
	}
	partyPut := httptest.NewRecorder()
	h.ServeHTTP(partyPut, withBearer(httptest.NewRequest(http.MethodPut, "/api/v1/admin/postcards/"+created.Slug+"/living-photo", strings.NewReader(`{"livingPhotoMode":"fallback"}`)), "party-1"))
	if partyPut.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for partyholder living photo attach, got %d", partyPut.Code)
	}

	// Admin lookup succeeds
	adminGet := httptest.NewRecorder()
	h.ServeHTTP(adminGet, withBearer(httptest.NewRequest(http.MethodGet, "/api/v1/admin/postcards/"+created.Slug, nil), "admin-1"))
	if adminGet.Code != http.StatusOK {
		t.Fatalf("expected 200 for admin postcard lookup, got %d: %s", adminGet.Code, adminGet.Body.String())
	}

	// Validation: mode=video without videoUrl -> 400
	badMode := httptest.NewRecorder()
	h.ServeHTTP(badMode, withBearer(httptest.NewRequest(http.MethodPut, "/api/v1/admin/postcards/"+created.Slug+"/living-photo", strings.NewReader(`{"livingPhotoMode":"video"}`)), "admin-1"))
	if badMode.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for video mode without videoUrl, got %d", badMode.Code)
	}

	// Validation: unsupported mode -> 400
	badEnum := httptest.NewRecorder()
	h.ServeHTTP(badEnum, withBearer(httptest.NewRequest(http.MethodPut, "/api/v1/admin/postcards/"+created.Slug+"/living-photo", strings.NewReader(`{"livingPhotoMode":"cartoon"}`)), "admin-1"))
	if badEnum.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid livingPhotoMode, got %d", badEnum.Code)
	}

	// Unknown slug -> 404
	notFound := httptest.NewRecorder()
	h.ServeHTTP(notFound, withBearer(httptest.NewRequest(http.MethodPut, "/api/v1/admin/postcards/missing-slug/living-photo", strings.NewReader(`{"livingPhotoMode":""}`)), "admin-1"))
	if notFound.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for unknown slug, got %d", notFound.Code)
	}

	// Admin attaches video renditions
	attachBody := `{"livingPhotoMode":"video","videoUrl":"` + uploaded.URL + `","videoDownloadUrl":"` + uploaded.URL + `"}`
	attachRec := httptest.NewRecorder()
	h.ServeHTTP(attachRec, withBearer(httptest.NewRequest(http.MethodPut, "/api/v1/admin/postcards/"+created.Slug+"/living-photo", strings.NewReader(attachBody)), "admin-1"))
	if attachRec.Code != http.StatusOK {
		t.Fatalf("expected 200 for attach living photo, got %d: %s", attachRec.Code, attachRec.Body.String())
	}

	// Public postcard endpoint returns attached Living Photo fields
	pubGet := httptest.NewRecorder()
	h.ServeHTTP(pubGet, httptest.NewRequest(http.MethodGet, "/api/v1/postcards/"+created.Slug, nil))
	if pubGet.Code != http.StatusOK {
		t.Fatalf("expected 200 for public postcard get, got %d", pubGet.Code)
	}
	var pubCard store.Postcard
	decodeEnvelopeData(t, pubGet.Body.Bytes(), &pubCard)
	if pubCard.LivingPhotoMode != store.LivingPhotoModeVideo || pubCard.VideoURL != uploaded.URL || pubCard.VideoDownloadURL != uploaded.URL {
		t.Fatalf("expected public postcard to include Living Photo fields, got %+v", pubCard)
	}

	// Admin switches to fallback mode (clears video URLs)
	fbRec := httptest.NewRecorder()
	h.ServeHTTP(fbRec, withBearer(httptest.NewRequest(http.MethodPut, "/api/v1/admin/postcards/"+created.Slug+"/living-photo", strings.NewReader(`{"livingPhotoMode":"fallback"}`)), "admin-1"))
	if fbRec.Code != http.StatusOK {
		t.Fatalf("expected 200 for fallback mode, got %d: %s", fbRec.Code, fbRec.Body.String())
	}
	var fbCard store.Postcard
	decodeEnvelopeData(t, fbRec.Body.Bytes(), &fbCard)
	if fbCard.LivingPhotoMode != store.LivingPhotoModeFallback || fbCard.VideoURL != "" || fbCard.VideoDownloadURL != "" {
		t.Fatalf("expected fallback mode with empty video URLs, got %+v", fbCard)
	}

	// Admin clears Living Photo
	clearRec := httptest.NewRecorder()
	h.ServeHTTP(clearRec, withBearer(httptest.NewRequest(http.MethodPut, "/api/v1/admin/postcards/"+created.Slug+"/living-photo", strings.NewReader(`{"livingPhotoMode":""}`)), "admin-1"))
	if clearRec.Code != http.StatusOK {
		t.Fatalf("expected 200 for clear living photo, got %d: %s", clearRec.Code, clearRec.Body.String())
	}
	var clearedCard store.Postcard
	decodeEnvelopeData(t, clearRec.Body.Bytes(), &clearedCard)
	if clearedCard.LivingPhotoMode != "" || clearedCard.VideoURL != "" || clearedCard.VideoDownloadURL != "" {
		t.Fatalf("expected cleared living photo fields, got %+v", clearedCard)
	}
}

func TestRevealSceneValidationAndLiveOverlay(t *testing.T) {
	h, _ := newTestRouter(t, 10)

	// 1. Admin creates a Theme World without a revealScene
	createThemeReq := withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/admin/themes", strings.NewReader(`{
		"slug": "harbour-test",
		"name": "Harbour Test",
		"tagline": "Paper harbour test",
		"status": "published",
		"config": {
			"surface": {"deskBg":"#101820","cardBg":"#1b2430","cardBorder":"#334455","textPrimary":"#fff","textMuted":"#ccc","accentColor":"#f59e0b"},
			"audio": {"kind": "none"}
		}
	}`)), "admin-1")
	createThemeRec := httptest.NewRecorder()
	h.ServeHTTP(createThemeRec, createThemeReq)
	if createThemeRec.Code != http.StatusCreated {
		t.Fatalf("expected 201 creating theme world, got %d: %s", createThemeRec.Code, createThemeRec.Body.String())
	}
	var tw store.ThemeWorld
	decodeEnvelopeData(t, createThemeRec.Body.Bytes(), &tw)

	// 2. Partyholder publishes a postcard using that Theme World
	createCardReq := withBearer(httptest.NewRequest(http.MethodPost, "/api/v1/postcards", strings.NewReader(`{
		"mode": "personal",
		"theme": {
			"version": 2,
			"themeWorldSlug": "harbour-test",
			"surface": {"deskBg":"#101820","cardBg":"#1b2430","cardBorder":"#334455","textPrimary":"#fff","textMuted":"#ccc","accentColor":"#f59e0b"}
		},
		"content": {
			"title": "Ferry at Dusk",
			"message": "Meet at Star Ferry pier.",
			"senderName": "Mei"
		}
	}`)), "party-1")
	createCardRec := httptest.NewRecorder()
	h.ServeHTTP(createCardRec, createCardReq)
	if createCardRec.Code != http.StatusCreated {
		t.Fatalf("expected 201 creating postcard, got %d: %s", createCardRec.Code, createCardRec.Body.String())
	}
	var created createPostcardResponse
	decodeEnvelopeData(t, createCardRec.Body.Bytes(), &created)

	// Before upgrade, public postcard has no revealScene
	beforeRec := httptest.NewRecorder()
	h.ServeHTTP(beforeRec, httptest.NewRequest(http.MethodGet, "/api/v1/postcards/"+created.Slug, nil))
	if beforeRec.Code != http.StatusOK {
		t.Fatalf("expected 200 reading postcard, got %d", beforeRec.Code)
	}
	var beforeCard store.Postcard
	decodeEnvelopeData(t, beforeRec.Body.Bytes(), &beforeCard)
	if len(beforeCard.RevealScene) != 0 {
		t.Fatalf("expected empty revealScene before upgrade, got %s", string(beforeCard.RevealScene))
	}

	// 3. Invalid revealScene configs must be rejected with 400
	invalidPayloads := []string{
		// > 4 layers
		`{"slug":"harbour-test","name":"Harbour Test","status":"published","config":{"revealScene":{"version":1,"direction":"Too many","breakEffect":"paper-part","cameraMove":"pan-horizontal","signatureMoment":"parallax-glide","layers":[{"id":"1","imageUrl":"https://cdn.example/1.png","depth":0},{"id":"2","imageUrl":"https://cdn.example/2.png","depth":1},{"id":"3","imageUrl":"https://cdn.example/3.png","depth":2},{"id":"4","imageUrl":"https://cdn.example/4.png","depth":3},{"id":"5","imageUrl":"https://cdn.example/5.png","depth":3}]}}}`,
		// Invalid breakEffect
		`{"slug":"harbour-test","name":"Harbour Test","status":"published","config":{"revealScene":{"version":1,"direction":"Bad break","breakEffect":"explode","cameraMove":"pan-horizontal","signatureMoment":"parallax-glide","layers":[{"id":"1","imageUrl":"https://cdn.example/1.png","depth":0}]}}}`,
		// Unsafe URL
		`{"slug":"harbour-test","name":"Harbour Test","status":"published","config":{"revealScene":{"version":1,"direction":"Bad url","breakEffect":"paper-part","cameraMove":"pan-horizontal","signatureMoment":"parallax-glide","layers":[{"id":"1","imageUrl":"javascript:alert(1)","depth":0}]}}}`,
		// Out-of-bounds establishing beat (< 800ms)
		`{"slug":"harbour-test","name":"Harbour Test","status":"published","config":{"revealScene":{"version":1,"direction":"Too fast","breakEffect":"neon-ignite","cameraMove":"forward-glide","signatureMoment":"staggered-glow","beatDurationsMs":{"establishing":200},"layers":[{"id":"1","imageUrl":"https://cdn.example/1.png","depth":0}]}}}`,
	}
	for i, body := range invalidPayloads {
		badRec := httptest.NewRecorder()
		h.ServeHTTP(badRec, withBearer(httptest.NewRequest(http.MethodPut, "/api/v1/admin/themes/"+tw.ID, strings.NewReader(body)), "admin-1"))
		if badRec.Code != http.StatusBadRequest {
			t.Fatalf("case %d: expected 400 for invalid revealScene, got %d: %s", i, badRec.Code, badRec.Body.String())
		}
	}

	// 4. Admin updates Theme World with a valid revealScene
	validUpdate := `{
		"slug": "harbour-test",
		"name": "Harbour Test",
		"tagline": "Paper harbour test",
		"status": "published",
		"config": {
			"surface": {"deskBg":"#101820","cardBg":"#1b2430","cardBorder":"#334455","textPrimary":"#fff","textMuted":"#ccc","accentColor":"#f59e0b"},
			"audio": {"kind": "none"},
			"revealScene": {
				"version": 1,
				"direction": "Harbour crossing with a paper-layer skyline.",
				"durationMs": 4000,
				"breakEffect": "paper-part",
				"cameraMove": "pan-horizontal",
				"signatureMoment": "parallax-glide",
				"layers": [
					{"id": "sky", "imageUrl": "https://cdn.example/sky.webp", "depth": 0},
					{"id": "skyline", "imageUrl": "https://cdn.example/skyline.webp", "depth": 1, "enterFrom": "right"}
				],
				"sfxAudioUrl": "https://cdn.example/ferry-horn.mp3"
			}
		}
	}`
	updRec := httptest.NewRecorder()
	h.ServeHTTP(updRec, withBearer(httptest.NewRequest(http.MethodPut, "/api/v1/admin/themes/"+tw.ID, strings.NewReader(validUpdate)), "admin-1"))
	if updRec.Code != http.StatusOK {
		t.Fatalf("expected 200 updating theme with valid revealScene, got %d: %s", updRec.Code, updRec.Body.String())
	}

	// 5. Already-published postcard now picks up live revealScene at read time without mutating host fields
	afterRec := httptest.NewRecorder()
	h.ServeHTTP(afterRec, httptest.NewRequest(http.MethodGet, "/api/v1/postcards/"+created.Slug, nil))
	if afterRec.Code != http.StatusOK {
		t.Fatalf("expected 200 reading upgraded postcard, got %d", afterRec.Code)
	}
	var afterCard store.Postcard
	decodeEnvelopeData(t, afterRec.Body.Bytes(), &afterCard)
	if len(afterCard.RevealScene) == 0 {
		t.Fatalf("expected already-published postcard to receive live revealScene")
	}
	if string(afterCard.ContentJSON) != string(beforeCard.ContentJSON) {
		t.Fatalf("host content mutated: before=%s after=%s", string(beforeCard.ContentJSON), string(afterCard.ContentJSON))
	}
	if string(afterCard.ThemeJSON) != string(beforeCard.ThemeJSON) {
		t.Fatalf("frozen theme snapshot mutated: before=%s after=%s", string(beforeCard.ThemeJSON), string(afterCard.ThemeJSON))
	}
}
