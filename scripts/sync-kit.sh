#!/usr/bin/env bash
# Copy the taste kit's assets into public/assets, pruned to what the site can load.
# Usage: scripts/sync-kit.sh [kit-dir]   (default: $TASTE_SKILL or ~/.agents/skills/design-taste-frontend)
# Run from the repo root. The kit's files are never edited: re-run this after bumping scripts/kit-version.
set -euo pipefail
KIT="${1:-${TASTE_SKILL:-$HOME/.agents/skills/design-taste-frontend}}"
test -f "$KIT/assets/system.css" || { echo "not a kit folder: $KIT" >&2; exit 1; }
rm -rf public/assets
mkdir -p public/assets
cp -R "$KIT/assets/." public/assets/
rm -rf public/assets/photos public/assets/objects public/assets/scenes public/assets/components \
       public/assets/layout/img public/assets/starter.html
find public/assets -type d \( -name demo -o -name _demo \) -prune -exec rm -rf {} +
find public/assets -name demo.html -delete
find public/assets -name gallery.html -delete
echo "kit synced from $KIT -> public/assets ($(du -sh public/assets | cut -f1))"
