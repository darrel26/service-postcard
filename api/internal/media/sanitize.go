package media

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"image"
	"image/jpeg"
	"image/png"
	"io"
	"net/http"

	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"
	"golang.org/x/image/draw"
	"golang.org/x/image/webp"
)

const (
	MaxUploadBytes     = 5 << 20  // 5 MB
	MaxFontBytes       = 2 << 20  // 2 MB
	MaxAudioBytes      = 5 << 20  // 5 MB
	MaxVideoBytes      = 20 << 20 // 20 MB
	MaxImageDimension  = 4096
	MaxResizedEdge     = 1600
	DefaultJPEGQuality = 86
)

var (
	ErrFileTooLarge         = errors.New("file exceeds 5 MB limit")
	ErrFontTooLarge         = errors.New("font file exceeds 2 MB limit")
	ErrAudioTooLarge        = errors.New("audio file exceeds 5 MB limit")
	ErrVideoTooLarge        = errors.New("video file exceeds 20 MB limit")
	ErrUnsupportedMediaType = errors.New("unsupported media type: only JPEG, PNG, and WebP images are allowed")
	ErrUnsupportedFontType  = errors.New("unsupported font type: only WOFF2 fonts are allowed")
	ErrUnsupportedAudioType = errors.New("unsupported audio type: only MP3, OGG, and M4A audio files are allowed")
	ErrUnsupportedVideoType = errors.New("unsupported video type: only MP4 videos are allowed")
	ErrImageDimensions      = errors.New("image dimensions exceed maximum allowed 4096x4096")
	ErrInvalidImage         = errors.New("invalid or corrupted image payload")
)

type SanitizedImage struct {
	Data        []byte
	ContentType string
	Ext         string
	Width       int
	Height      int
}

type ValidatedAsset struct {
	Data        []byte
	ContentType string
	Ext         string
}

type detectedFormat string

const (
	formatJPEG detectedFormat = "jpeg"
	formatPNG  detectedFormat = "png"
	formatWebP detectedFormat = "webp"
)

// ReadAndSanitizeContext wraps ReadAndSanitize in an OpenTelemetry child span
// for CPU-bound image decode/resize/re-encode visibility.
func ReadAndSanitizeContext(ctx context.Context, r io.Reader) (*SanitizedImage, error) {
	_, span := otel.Tracer("service-postcard/media").Start(ctx, "media.SanitizeImage")
	defer span.End()

	res, err := ReadAndSanitize(r)
	if err != nil {
		span.RecordError(err)
		span.SetStatus(codes.Error, err.Error())
		return nil, err
	}
	span.SetAttributes(
		attribute.String("image.content_type", res.ContentType),
		attribute.Int("image.width", res.Width),
		attribute.Int("image.height", res.Height),
		attribute.Int("image.bytes", len(res.Data)),
	)
	return res, nil
}

// ReadAndSanitize reads up to MaxUploadBytes+1 from r and validates, decodes,
// resizes (if needed), and re-encodes the image to strip EXIF and polyglot payloads.
func ReadAndSanitize(r io.Reader) (*SanitizedImage, error) {
	limited := io.LimitReader(r, MaxUploadBytes+1)
	raw, err := io.ReadAll(limited)
	if err != nil {
		return nil, fmt.Errorf("read upload: %w", err)
	}
	if len(raw) == 0 {
		return nil, ErrInvalidImage
	}
	if len(raw) > MaxUploadBytes {
		return nil, ErrFileTooLarge
	}
	return SanitizeBytes(raw)
}

// SanitizeBytes validates magic bytes, enforces max dimensions via DecodeConfig,
// decodes pixels, optionally scales down to MaxResizedEdge, and re-encodes cleanly.
func SanitizeBytes(raw []byte) (*SanitizedImage, error) {
	if len(raw) == 0 {
		return nil, ErrInvalidImage
	}
	if len(raw) > MaxUploadBytes {
		return nil, ErrFileTooLarge
	}

	format, err := detectMagicFormat(raw)
	if err != nil {
		return nil, err
	}

	cfg, err := decodeConfigForFormat(raw, format)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrInvalidImage, err)
	}
	if cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width > MaxImageDimension || cfg.Height > MaxImageDimension {
		return nil, ErrImageDimensions
	}

	img, err := decodeForFormat(raw, format)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrInvalidImage, err)
	}

	img = resizeIfNeeded(img, MaxResizedEdge)
	bounds := img.Bounds()

	var out bytes.Buffer
	switch format {
	case formatPNG, formatWebP:
		// Re-encode PNG and WebP as clean PNG to preserve alpha transparency while stripping metadata.
		enc := png.Encoder{CompressionLevel: png.DefaultCompression}
		if err := enc.Encode(&out, img); err != nil {
			return nil, fmt.Errorf("re-encode png: %w", err)
		}
		return &SanitizedImage{
			Data:        out.Bytes(),
			ContentType: "image/png",
			Ext:         ".png",
			Width:       bounds.Dx(),
			Height:      bounds.Dy(),
		}, nil
	default:
		if err := jpeg.Encode(&out, img, &jpeg.Options{Quality: DefaultJPEGQuality}); err != nil {
			return nil, fmt.Errorf("re-encode jpeg: %w", err)
		}
		return &SanitizedImage{
			Data:        out.Bytes(),
			ContentType: "image/jpeg",
			Ext:         ".jpg",
			Width:       bounds.Dx(),
			Height:      bounds.Dy(),
		}, nil
	}
}

func detectMagicFormat(raw []byte) (detectedFormat, error) {
	// Cross-check net/http MIME sniffing in addition to explicit magic bytes.
	sniffed := http.DetectContentType(raw)

	if len(raw) >= 3 && raw[0] == 0xFF && raw[1] == 0xD8 && raw[2] == 0xFF {
		if sniffed == "image/jpeg" {
			return formatJPEG, nil
		}
		return "", ErrUnsupportedMediaType
	}
	if len(raw) >= 8 && bytes.Equal(raw[:8], []byte{0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A}) {
		if sniffed == "image/png" {
			return formatPNG, nil
		}
		return "", ErrUnsupportedMediaType
	}
	if len(raw) >= 12 && bytes.Equal(raw[:4], []byte("RIFF")) && bytes.Equal(raw[8:12], []byte("WEBP")) {
		if sniffed == "image/webp" {
			return formatWebP, nil
		}
		return "", ErrUnsupportedMediaType
	}
	return "", ErrUnsupportedMediaType
}

func decodeConfigForFormat(raw []byte, format detectedFormat) (image.Config, error) {
	r := bytes.NewReader(raw)
	switch format {
	case formatJPEG:
		return jpeg.DecodeConfig(r)
	case formatPNG:
		return png.DecodeConfig(r)
	case formatWebP:
		return webp.DecodeConfig(r)
	default:
		return image.Config{}, ErrUnsupportedMediaType
	}
}

func decodeForFormat(raw []byte, format detectedFormat) (image.Image, error) {
	r := bytes.NewReader(raw)
	switch format {
	case formatJPEG:
		return jpeg.Decode(r)
	case formatPNG:
		return png.Decode(r)
	case formatWebP:
		return webp.Decode(r)
	default:
		return nil, ErrUnsupportedMediaType
	}
}

func resizeIfNeeded(src image.Image, maxEdge int) image.Image {
	b := src.Bounds()
	w, h := b.Dx(), b.Dy()
	if w <= maxEdge && h <= maxEdge {
		return src
	}
	var newW, newH int
	if w >= h {
		newW = maxEdge
		newH = max(1, (h*maxEdge)/w)
	} else {
		newH = maxEdge
		newW = max(1, (w*maxEdge)/h)
	}
	dst := image.NewRGBA(image.Rect(0, 0, newW, newH))
	draw.CatmullRom.Scale(dst, dst.Bounds(), src, b, draw.Over, nil)
	return dst
}

// ReadAndValidateFont reads up to MaxFontBytes+1 and verifies WOFF2 magic bytes.
func ReadAndValidateFont(r io.Reader) (*ValidatedAsset, error) {
	limited := io.LimitReader(r, MaxFontBytes+1)
	raw, err := io.ReadAll(limited)
	if err != nil {
		return nil, fmt.Errorf("read font upload: %w", err)
	}
	return ValidateFontBytes(raw)
}

// ValidateFontBytes verifies size <= 2 MB and WOFF2 signature ("wOF2" / 0x774F4632).
func ValidateFontBytes(raw []byte) (*ValidatedAsset, error) {
	if len(raw) == 0 {
		return nil, ErrUnsupportedFontType
	}
	if len(raw) > MaxFontBytes {
		return nil, ErrFontTooLarge
	}
	// WOFF2 header is 48 bytes and starts with "wOF2" (0x77 0x4F 0x46 0x32).
	if len(raw) < 48 || !bytes.Equal(raw[:4], []byte{0x77, 0x4F, 0x46, 0x32}) {
		return nil, ErrUnsupportedFontType
	}
	return &ValidatedAsset{
		Data:        raw,
		ContentType: "font/woff2",
		Ext:         ".woff2",
	}, nil
}

// ReadAndValidateAudio reads up to MaxAudioBytes+1 and verifies MP3, OGG, or M4A magic bytes.
func ReadAndValidateAudio(r io.Reader) (*ValidatedAsset, error) {
	limited := io.LimitReader(r, MaxAudioBytes+1)
	raw, err := io.ReadAll(limited)
	if err != nil {
		return nil, fmt.Errorf("read audio upload: %w", err)
	}
	return ValidateAudioBytes(raw)
}

// ValidateAudioBytes verifies size <= 5 MB and magic bytes for MP3, OGG, or M4A.
func ValidateAudioBytes(raw []byte) (*ValidatedAsset, error) {
	if len(raw) < 4 {
		return nil, ErrUnsupportedAudioType
	}
	if len(raw) > MaxAudioBytes {
		return nil, ErrAudioTooLarge
	}

	// MP3 with ID3 tag or raw MPEG frame sync (0xFF 0xFB / 0xF3 / 0xF2)
	if bytes.Equal(raw[:3], []byte("ID3")) ||
		(raw[0] == 0xFF && (raw[1] == 0xFB || raw[1] == 0xF3 || raw[1] == 0xF2)) {
		return &ValidatedAsset{
			Data:        raw,
			ContentType: "audio/mpeg",
			Ext:         ".mp3",
		}, nil
	}

	// OGG ("OggS")
	if bytes.Equal(raw[:4], []byte("OggS")) {
		return &ValidatedAsset{
			Data:        raw,
			ContentType: "audio/ogg",
			Ext:         ".ogg",
		}, nil
	}

	// M4A (ISO-BMFF container with "ftyp" at offset 4)
	if len(raw) >= 12 && bytes.Equal(raw[4:8], []byte("ftyp")) {
		brand := string(raw[8:12])
		switch brand {
		case "M4A ", "M4B ", "mp42", "isom", "iso2":
			return &ValidatedAsset{
				Data:        raw,
				ContentType: "audio/mp4",
				Ext:         ".m4a",
			}, nil
		}
	}

	return nil, ErrUnsupportedAudioType
}

// ReadAndValidateVideo reads up to MaxVideoBytes+1 and verifies MP4 ISO-BMFF magic bytes.
func ReadAndValidateVideo(r io.Reader) (*ValidatedAsset, error) {
	limited := io.LimitReader(r, MaxVideoBytes+1)
	raw, err := io.ReadAll(limited)
	if err != nil {
		return nil, fmt.Errorf("read video upload: %w", err)
	}
	return ValidateVideoBytes(raw)
}

// ValidateVideoBytes verifies size <= 20 MB and ISO-BMFF "ftyp" MP4 container signature.
func ValidateVideoBytes(raw []byte) (*ValidatedAsset, error) {
	if len(raw) > MaxVideoBytes {
		return nil, ErrVideoTooLarge
	}
	if len(raw) < 12 || !bytes.Equal(raw[4:8], []byte("ftyp")) {
		return nil, ErrUnsupportedVideoType
	}
	brand := string(raw[8:12])
	switch brand {
	case "isom", "iso2", "iso5", "iso6", "mp41", "mp42", "avc1", "M4V ":
		return &ValidatedAsset{
			Data:        raw,
			ContentType: "video/mp4",
			Ext:         ".mp4",
		}, nil
	default:
		return nil, ErrUnsupportedVideoType
	}
}
