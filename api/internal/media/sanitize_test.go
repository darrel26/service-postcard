package media

import (
	"bytes"
	"encoding/binary"
	"errors"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"testing"
)

func makeTestJPEGWithEXIFAndPolyglot(t *testing.T) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 64, 48))
	for y := 0; y < 48; y++ {
		for x := 0; x < 64; x++ {
			img.Set(x, y, color.RGBA{R: 180, G: 120, B: 90, A: 255})
		}
	}
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, img, &jpeg.Options{Quality: 90}); err != nil {
		t.Fatalf("encode base jpeg: %v", err)
	}
	raw := buf.Bytes()

	// Inject a synthetic EXIF APP1 segment right after the SOI marker (0xFF 0xD8).
	exifPayload := []byte("Exif\x00\x00GPS_LAT=37.7749;CAMERA=TestPhone")
	segLen := uint16(len(exifPayload) + 2)
	var out bytes.Buffer
	out.Write(raw[:2]) // SOI
	out.Write([]byte{0xFF, 0xE1})
	_ = binary.Write(&out, binary.BigEndian, segLen)
	out.Write(exifPayload)
	out.Write(raw[2:])
	// Append trailing polyglot HTML payload after EOI.
	out.WriteString("<script>alert('xss')</script>")
	return out.Bytes()
}

func TestSanitizeStripsEXIFAndPolyglot(t *testing.T) {
	dirty := makeTestJPEGWithEXIFAndPolyglot(t)
	if !bytes.Contains(dirty, []byte("GPS_LAT=37.7749")) {
		t.Fatalf("test fixture missing EXIF payload")
	}

	clean, err := SanitizeBytes(dirty)
	if err != nil {
		t.Fatalf("SanitizeBytes failed: %v", err)
	}
	if clean.ContentType != "image/jpeg" || clean.Ext != ".jpg" {
		t.Fatalf("unexpected format: %s %s", clean.ContentType, clean.Ext)
	}
	if bytes.Contains(clean.Data, []byte("Exif")) || bytes.Contains(clean.Data, []byte("GPS_LAT")) {
		t.Fatalf("sanitized JPEG still contains EXIF metadata")
	}
	if bytes.Contains(clean.Data, []byte("<script>")) {
		t.Fatalf("sanitized JPEG still contains trailing polyglot bytes")
	}
	if clean.Width != 64 || clean.Height != 48 {
		t.Fatalf("unexpected dimensions: %dx%d", clean.Width, clean.Height)
	}
}

func TestSanitizeRejectsSVGHTMLPDFGIF(t *testing.T) {
	cases := []struct {
		name string
		data []byte
	}{
		{"svg", []byte(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`)},
		{"html", []byte(`<!DOCTYPE html><html><body>hi</body></html>`)},
		{"pdf", []byte(`%PDF-1.7 fake pdf payload`)},
		{"gif", []byte("GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;")},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := SanitizeBytes(tc.data)
			if !errors.Is(err, ErrUnsupportedMediaType) {
				t.Fatalf("expected ErrUnsupportedMediaType for %s, got %v", tc.name, err)
			}
		})
	}
}

func TestSanitizeRejectsOversizedUpload(t *testing.T) {
	oversized := make([]byte, MaxUploadBytes+1)
	oversized[0], oversized[1], oversized[2] = 0xFF, 0xD8, 0xFF
	_, err := ReadAndSanitize(bytes.NewReader(oversized))
	if !errors.Is(err, ErrFileTooLarge) {
		t.Fatalf("expected ErrFileTooLarge, got %v", err)
	}
}

func TestSanitizeAcceptsPNGAndResizesLargeImage(t *testing.T) {
	img := image.NewRGBA(image.Rect(0, 0, 2000, 1000))
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatalf("encode png: %v", err)
	}

	clean, err := SanitizeBytes(buf.Bytes())
	if err != nil {
		t.Fatalf("SanitizeBytes png failed: %v", err)
	}
	if clean.ContentType != "image/png" || clean.Ext != ".png" {
		t.Fatalf("unexpected png result: %s %s", clean.ContentType, clean.Ext)
	}
	if clean.Width != MaxResizedEdge || clean.Height != 800 {
		t.Fatalf("expected resized 1600x800, got %dx%d", clean.Width, clean.Height)
	}
}

func TestSanitizePreservesPNGAlphaTransparency(t *testing.T) {
	img := image.NewNRGBA(image.Rect(0, 0, 16, 16))
	// Half transparent, half opaque red
	img.SetNRGBA(0, 0, color.NRGBA{R: 0, G: 0, B: 0, A: 0})
	img.SetNRGBA(1, 1, color.NRGBA{R: 255, G: 0, B: 0, A: 255})
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatalf("encode transparent png: %v", err)
	}

	clean, err := SanitizeBytes(buf.Bytes())
	if err != nil {
		t.Fatalf("SanitizeBytes failed: %v", err)
	}
	if clean.ContentType != "image/png" {
		t.Fatalf("expected image/png, got %s", clean.ContentType)
	}
	decoded, err := png.Decode(bytes.NewReader(clean.Data))
	if err != nil {
		t.Fatalf("decode sanitized png: %v", err)
	}
	_, _, _, a0 := decoded.At(0, 0).RGBA()
	_, _, _, a1 := decoded.At(1, 1).RGBA()
	if a0 != 0 || a1 != 0xFFFF {
		t.Fatalf("alpha channel not preserved: (0,0)=%d (1,1)=%d", a0, a1)
	}
}

func TestValidateFontBytes(t *testing.T) {
	validWoff2 := make([]byte, 64)
	copy(validWoff2[:4], []byte("wOF2"))
	asset, err := ValidateFontBytes(validWoff2)
	if err != nil {
		t.Fatalf("expected valid woff2, got %v", err)
	}
	if asset.ContentType != "font/woff2" || asset.Ext != ".woff2" {
		t.Fatalf("unexpected font asset: %+v", asset)
	}

	// Disguised HTML
	if _, err := ValidateFontBytes([]byte("<html><script>alert(1)</script></html>")); !errors.Is(err, ErrUnsupportedFontType) {
		t.Fatalf("expected ErrUnsupportedFontType for HTML, got %v", err)
	}

	// Oversized
	oversized := make([]byte, MaxFontBytes+1)
	copy(oversized[:4], []byte("wOF2"))
	if _, err := ValidateFontBytes(oversized); !errors.Is(err, ErrFontTooLarge) {
		t.Fatalf("expected ErrFontTooLarge, got %v", err)
	}
}

func TestValidateAudioBytes(t *testing.T) {
	cases := []struct {
		name string
		data []byte
		ct   string
		ext  string
	}{
		{"mp3-id3", append([]byte("ID3\x03\x00"), make([]byte, 16)...), "audio/mpeg", ".mp3"},
		{"mp3-sync", append([]byte{0xFF, 0xFB, 0x90, 0x00}, make([]byte, 16)...), "audio/mpeg", ".mp3"},
		{"ogg", append([]byte("OggS"), make([]byte, 16)...), "audio/ogg", ".ogg"},
		{"m4a", append([]byte{0x00, 0x00, 0x00, 0x20, 'f', 't', 'y', 'p', 'M', '4', 'A', ' '}, make([]byte, 16)...), "audio/mp4", ".m4a"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			asset, err := ValidateAudioBytes(tc.data)
			if err != nil {
				t.Fatalf("expected valid %s, got %v", tc.name, err)
			}
			if asset.ContentType != tc.ct || asset.Ext != tc.ext {
				t.Fatalf("unexpected audio result: %+v", asset)
			}
		})
	}

	if _, err := ValidateAudioBytes([]byte("<html>not audio</html>")); !errors.Is(err, ErrUnsupportedAudioType) {
		t.Fatalf("expected ErrUnsupportedAudioType for HTML, got %v", err)
	}

	oversized := make([]byte, MaxAudioBytes+1)
	copy(oversized[:3], []byte("ID3"))
	if _, err := ValidateAudioBytes(oversized); !errors.Is(err, ErrAudioTooLarge) {
		t.Fatalf("expected ErrAudioTooLarge, got %v", err)
	}
}

func TestValidateVideoBytes(t *testing.T) {
	for _, brand := range []string{"isom", "mp42", "avc1", "M4V "} {
		t.Run("valid-"+brand, func(t *testing.T) {
			data := make([]byte, 32)
			data[3] = 0x20
			copy(data[4:8], []byte("ftyp"))
			copy(data[8:12], []byte(brand))
			asset, err := ValidateVideoBytes(data)
			if err != nil {
				t.Fatalf("expected valid mp4 (%s), got %v", brand, err)
			}
			if asset.ContentType != "video/mp4" || asset.Ext != ".mp4" {
				t.Fatalf("unexpected video result: %+v", asset)
			}
		})
	}

	invalidCases := []struct {
		name string
		data []byte
	}{
		{"empty", []byte{}},
		{"truncated", []byte{0x00, 0x00, 0x00, 0x18, 'f', 't', 'y', 'p'}},
		{"html", []byte("<html><script>alert(1)</script></html>")},
		{"svg", []byte(`<svg xmlns="http://www.w3.org/2000/svg"></svg>`)},
		{"webm", append([]byte{0x1A, 0x45, 0xDF, 0xA3}, make([]byte, 24)...)},
		{"unsupported-brand", []byte{0x00, 0x00, 0x00, 0x18, 'f', 't', 'y', 'p', 'q', 't', ' ', ' '}},
	}
	for _, tc := range invalidCases {
		t.Run("invalid-"+tc.name, func(t *testing.T) {
			if _, err := ValidateVideoBytes(tc.data); !errors.Is(err, ErrUnsupportedVideoType) {
				t.Fatalf("expected ErrUnsupportedVideoType for %s, got %v", tc.name, err)
			}
		})
	}

	oversized := make([]byte, MaxVideoBytes+1)
	copy(oversized[4:8], []byte("ftyp"))
	copy(oversized[8:12], []byte("isom"))
	if _, err := ValidateVideoBytes(oversized); !errors.Is(err, ErrVideoTooLarge) {
		t.Fatalf("expected ErrVideoTooLarge, got %v", err)
	}
}
