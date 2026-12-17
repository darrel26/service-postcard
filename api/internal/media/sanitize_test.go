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
