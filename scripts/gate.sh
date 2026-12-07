#!/usr/bin/env bash
# Build the site for the design gate and run the taste kit's gate on it.
# Usage: scripts/gate.sh            (from the repo root)
# Kit: $TASTE_SKILL, else ~/.agents/skills/design-taste-frontend. CI clones it at scripts/kit-version.
#
# The gate serves `dist-gate` at the root of its own server, so the site is built with SITE_BASE=/.
# The gate is OFF until armed, so every run arms a fresh build (`--start --new`), then runs it.
# Exit 0 on `GATE: PASS` or `GATE: OPEN`; 1 on any other last line. The kit's own exit code is not
# used: it exits 1 on OPEN.
set -uo pipefail

KIT="${TASTE_SKILL:-$HOME/.agents/skills/design-taste-frontend}"
test -f "$KIT/scripts/gate.mjs" || { echo "GATE: SETUP (kit not found at $KIT; set TASTE_SKILL)" >&2; exit 3; }

npm run --silent build:gate || { echo "GATE: ERROR (site build failed)" >&2; exit 2; }

node "$KIT/scripts/gate.mjs" --start dist-gate/index.html --root dist-gate --new \
  --kind software --category "markdown notes app for Mac" --primary "Download for Mac" >/dev/null || true

node "$KIT/scripts/gate.mjs" | tee .taste-skill/last-gate.txt
last="$(grep -E '^GATE:' .taste-skill/last-gate.txt | tail -1)"
case "$last" in
  "GATE: PASS"*|"GATE: OPEN"*) exit 0 ;;
  *) exit 1 ;;
esac
