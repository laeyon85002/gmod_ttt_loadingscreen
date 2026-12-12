#!/usr/bin/env bash
# Copies the runtime files of the site into an artifact folder for GitHub Pages:
# index.html, style.css, *.js (without tests), img/ and audio/. Usage: bash scripts/collect-site.sh site _site
set -euo pipefail
src="$1"
out="$2"

rm -rf "$out"
mkdir -p "$out"
cp "$src/index.html" "$src/style.css" "$out/"
for f in "$src"/*.js; do
  case "$f" in
    *.test.js) ;;
    *) cp "$f" "$out/" ;;
  esac
done
cp -R "$src/img" "$out/img"
cp -R "$src/audio" "$out/audio"
