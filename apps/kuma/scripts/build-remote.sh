#!/bin/sh
# Builds what runs away from this computer: Kuma's server, and its sandboxes.
set -e
cd "$(dirname "$0")/.."
out=${1:-dist/remote}
# Only the app on a computer uses these two.
local="--external playwright-core --external @earendil-works/pi-coding-agent"
rm -rf "$out"
mkdir -p "$out"
bun build src/server/index.ts --target=node $local --outfile="$out/server.mjs"
bun build src/sandbox/runner.ts --target=node --outfile="$out/runner.mjs"
bun build src/extension/kuma.ts --target=node $local --outfile="$out/pi-extension.js"
cp remote/* "$out/"
