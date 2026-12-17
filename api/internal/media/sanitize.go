package media

import (
	"bytes"
	"errors"
	"fmt"
	"image"
	"image/jpeg"
	"image/png"
	"io"
	"net/http"

	"golang.org/x/image/draw"
	"golang.org/x/image/webp"
)

const (
	MaxUploadBytes    = 5 << 20 // 5 MB
	MaxImageDimension = 4096
	MaxResizedEdge    = 1600
	DefaultJPEGQuality = 86
)

var (
	ErrFileTooLarge         = errors.New("file exceeds 5 MB limit")
	ErrUnsupportedMediaType = errors.New("unsupported media type: only JPEG, PNG, and WebP images are allowed")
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

type detectedFormat string

const (
	formatJPEG detectedFormat = "jpeg"
	formatPNG  detectedFormat = "png"
	formatWebP detectedFormat = "webp"
)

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
	case formatPNG:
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
