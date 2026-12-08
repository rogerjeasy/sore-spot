#!/bin/sh
# Bundles the CLI and the Sore Spot code it imports into one frozen file, dist/sore-spot-check.mjs.
set -e
cd "$(dirname "$0")"
ESBUILD="${ESBUILD:-../../../sore-spot/node_modules/.bin/esbuild}"
"$ESBUILD" src/cli.ts --bundle --platform=node --format=esm --target=node20 --outfile=dist/sore-spot-check.mjs --log-level=warning
