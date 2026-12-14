#!/bin/sh
# Rebuild web/vendor/spessasynth from npm (run from the repo root). Usage: sh tools/vendor-spessasynth.sh 4.4.13
set -e
VER="${1:-4.4.13}"
OUT="$(pwd)/web/vendor/spessasynth"
TMP="$(mktemp -d)"
cd "$TMP"
npm init -y >/dev/null
npm install --silent "spessasynth_lib@$VER" esbuild
npx esbuild node_modules/spessasynth_lib/dist/index.js --bundle --format=esm --minify --legal-comments=eof \
  --outfile="$OUT/spessasynth_lib.min.js"
sed '/^\/\/# sourceMappingURL=/d' node_modules/spessasynth_lib/dist/spessasynth_processor.min.js > "$OUT/spessasynth_processor.min.js"
mkdir -p "$OUT/licenses"
for p in spessasynth_lib spessasynth_core fflate stb-vorbis; do
  cp "node_modules/$p/LICENSE" "$OUT/licenses/$p-LICENSE.txt"
  echo "$p $(node -p "require('./node_modules/$p/package.json').version")"
done
rm -rf "$TMP"
