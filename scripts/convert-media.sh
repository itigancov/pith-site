#!/usr/bin/env bash
# Convert a GIF to the files the page serves: mp4 (H.264), webm (VP9) and a poster PNG: the frame at
# POSTER_AT seconds (default 5, the Search results of the stand-in; the page optimizes it to WebP).
# Needs ffmpeg. The converted files are checked in, so the build and CI never need ffmpeg: run this
# only when a source GIF changes, then commit the output.
# Usage: scripts/convert-media.sh <name.gif> [<name.gif> ...]   (output next to each GIF)
#   e.g. scripts/convert-media.sh src/assets/media/search-results-light.gif
set -euo pipefail

command -v ffmpeg >/dev/null || { echo "ffmpeg not found (brew install ffmpeg)" >&2; exit 1; }
[ "$#" -gt 0 ] || { echo "usage: $0 <name.gif> ..." >&2; exit 2; }

for gif in "$@"; do
  base="${gif%.gif}"
  # even dimensions and yuv420p: what H.264 and every browser's decoder accept
  vf="fps=15,scale=trunc(iw/2)*2:trunc(ih/2)*2:flags=lanczos,format=yuv420p"
  ffmpeg -y -loglevel error -i "$gif" -vf "$vf" -an -c:v libx264 -preset slow -crf 27 -movflags +faststart "$base.mp4"
  ffmpeg -y -loglevel error -i "$gif" -vf "$vf" -an -c:v libvpx-vp9 -b:v 0 -crf 36 -row-mt 1 "$base.webm"
  ffmpeg -y -loglevel error -ss "${POSTER_AT:-5}" -i "$base.mp4" -frames:v 1 "$base.poster.png"
  ls -l "$base.mp4" "$base.webm" "$base.poster.png" | awk '{print $5, $9}'
done
