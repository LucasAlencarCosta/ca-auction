#!/usr/bin/env bash
# Converts the raw demo recordings (docs/delivery/videos/webm/NN-name.webm, written by the demo specs) into
# docs/delivery/videos/flows/NN-name.mp4 (H.264, yuv420p, faststart, crf 23, 1280x800, no audio).
#
# usage: FFMPEG=/path/to/ffmpeg e2e/demo/render.sh [NN-name ...]      (no arguments = every recording)
# FFMPEG defaults to `ffmpeg` from the PATH. Playwright's own recording starts with ~0.4 s of blank page, trimmed here.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SRC="$ROOT/docs/delivery/videos/webm"
OUT="$ROOT/docs/delivery/videos/flows"
FFMPEG="${FFMPEG:-ffmpeg}"
TRIM="${TRIM:-0.5}"
mkdir -p "$OUT"

names=("$@")
if [ ${#names[@]} -eq 0 ]; then
  while IFS= read -r f; do names+=("$(basename "$f" .webm)"); done < <(ls "$SRC"/*.webm 2>/dev/null | sort)
fi
[ ${#names[@]} -gt 0 ] || { echo "no recordings in $SRC (run: npm run demo -w @leiloes/e2e)"; exit 1; }

for n in "${names[@]}"; do
  in="$SRC/$n.webm"
  out="$OUT/$n.mp4"
  [ -f "$in" ] || { echo "missing $in"; exit 1; }
  "$FFMPEG" -y -loglevel error -ss "$TRIM" -i "$in" \
    -vf "scale=1280:800:flags=lanczos,fps=25,format=yuv420p" \
    -c:v libx264 -preset medium -crf 23 -movflags +faststart -an "$out"
  echo "$out"
done
