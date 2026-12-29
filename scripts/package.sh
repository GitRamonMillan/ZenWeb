#!/bin/sh
set -eu
cd "$(dirname "$0")/../extension"
node --check player.js
node --check worker.js
node --check exif-reader.js
node ../scripts/check-package.cjs
tmp=$(mktemp -d ../.zenweb-package.XXXXXX)
trap 'rm -f "$tmp/ZenWeb.zip"; rmdir "$tmp"' EXIT
zip -q -X "$tmp/ZenWeb.zip" manifest.json worker.js player.js exif-reader.js ExifReader-LICENSE icons/*.png _locales/*/messages.json
unzip -t "$tmp/ZenWeb.zip"
mv "$tmp/ZenWeb.zip" ../ZenWeb.zip
