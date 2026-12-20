#!/usr/bin/env bash
set -euo pipefail

# Prepare a raw Google Flow / Veo export for Postcard Studio Living Photo:
#   - Strips all audio tracks (-an) and container metadata (-map_metadata -1)
#   - Outputs a web-optimized silent 720p H.264 MP4 (+faststart, target ~1-3 MB)
#   - Outputs a silent 1080p H.264 MP4 for keepsake download
#
# Usage:
#   ./scripts/prep-living-photo.sh <input.mp4> [output_dir]

usage() {
  cat <<'EOF'
Usage: scripts/prep-living-photo.sh <input.mp4> [output_dir]

Produces two silent, metadata-stripped H.264 MP4 files:
  <output_dir>/<stem>-720p-web.mp4       (for in-frame mobile playback)
  <output_dir>/<stem>-1080p-keepsake.mp4 (for "Save video" download)

Requires ffmpeg installed locally (e.g. brew install ffmpeg).
EOF
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" || $# -lt 1 ]]; then
  usage
  exit $([[ $# -lt 1 ]] && echo 1 || echo 0)
fi

INPUT="$1"
OUT_DIR="${2:-$(dirname "$INPUT")}"

if [[ ! -f "$INPUT" ]]; then
  echo "Error: input file not found: $INPUT" >&2
  exit 1
fi

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "Error: ffmpeg is required but not installed (try: brew install ffmpeg)" >&2
  exit 1
fi

mkdir -p "$OUT_DIR"

BASENAME="$(basename "$INPUT")"
STEM="${BASENAME%.*}"
WEB_OUT="${OUT_DIR}/${STEM}-720p-web.mp4"
DL_OUT="${OUT_DIR}/${STEM}-1080p-keepsake.mp4"

echo "Preparing 720p web rendition -> $WEB_OUT"
ffmpeg -y -hide_banner -loglevel error \
  -i "$INPUT" \
  -an \
  -map_metadata -1 \
  -vf "scale='min(1280,iw)':-2" \
  -c:v libx264 \
  -profile:v main \
  -level 4.0 \
  -pix_fmt yuv420p \
  -crf 24 \
  -preset slow \
  -movflags +faststart \
  "$WEB_OUT"

echo "Preparing 1080p keepsake rendition -> $DL_OUT"
ffmpeg -y -hide_banner -loglevel error \
  -i "$INPUT" \
  -an \
  -map_metadata -1 \
  -vf "scale='min(1920,iw)':-2" \
  -c:v libx264 \
  -profile:v high \
  -level 4.1 \
  -pix_fmt yuv420p \
  -crf 19 \
  -preset slow \
  -movflags +faststart \
  "$DL_OUT"

echo "Done:"
ls -lh "$WEB_OUT" "$DL_OUT"
