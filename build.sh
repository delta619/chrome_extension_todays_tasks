#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"

VERSION=$(jq -r '.version' manifest.prod.json)
OUT="$PWD/dist/todays-tasks-v${VERSION}.zip"
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT

npm test --silent

mkdir -p dist "$STAGE/src/images"
cp manifest.prod.json "$STAGE/manifest.json"
cp -R _locales "$STAGE/"
cp -R src/background.js src/core src/content src/popup "$STAGE/src/"
cp src/images/icon16.png src/images/icon48.png src/images/icon128.png "$STAGE/src/images/"
find "$STAGE" -name .DS_Store -delete

rm -f "$OUT"
(cd "$STAGE" && zip -qr "$OUT" .)
echo "Built: dist/$(basename "$OUT")"
