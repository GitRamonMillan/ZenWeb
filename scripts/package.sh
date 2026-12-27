#!/bin/sh
set -eu
cd "$(dirname "$0")/../extension"
node --check player.js
node --check worker.js
node --check exif-reader.js
node -e 'const m = require("./manifest.json")
if (m.manifest_version !== 3 || m.background.service_worker !== "worker.js") process.exit(1)
console.log(m.name, m.version)'
tmp=$(mktemp -d ../.zenweb-package.XXXXXX)
trap 'rm -f "$tmp/ZenWeb.zip"; rmdir "$tmp"' EXIT
zip -q -X "$tmp/ZenWeb.zip" manifest.json worker.js player.js exif-reader.js ExifReader-LICENSE
unzip -t "$tmp/ZenWeb.zip"
mv "$tmp/ZenWeb.zip" ../ZenWeb.zip
