#!/bin/sh
# Freezes what the Sore Spot arm runs, from the product as it is now:
#   1. typechecks the product (npx tsc --noEmit -p ../../../sore-spot);
#   2. typechecks this CLI against the product's src/core and src/shared;
#   3. bundles it into one file, dist/sore-spot-check.mjs;
#   4. copies the product's current skill text to SKILL.snapshot.md;
#   5. writes the change since trial 1 (commit fb2f690) of the skill and agentText.ts to
#      ../product-diff-vs-fb2f690.diff.
# Run once before registration. run.sh does not run it again: the frozen files are hashed.
set -e
cd "$(dirname "$0")"
PRODUCT=../../../sore-spot
(cd "$PRODUCT" && npx tsc --noEmit -p .)
"$PRODUCT/node_modules/.bin/tsc" --noEmit --strict --target es2022 --module esnext --moduleResolution bundler \
  --skipLibCheck --types node --typeRoots "$PRODUCT/node_modules/@types" src/cli.ts
"$PRODUCT/node_modules/.bin/esbuild" src/cli.ts --bundle --platform=node --format=esm --target=node20 \
  --outfile=dist/sore-spot-check.mjs --log-level=warning
cp "$PRODUCT/skills/sore-spot-check/SKILL.md" SKILL.snapshot.md
git -C "$PRODUCT" diff fb2f690 -- skills/sore-spot-check/SKILL.md src/shared/agentText.ts > ../product-diff-vs-fb2f690.diff
git -C "$PRODUCT" rev-parse HEAD > ../product-head.txt
echo "built dist/sore-spot-check.mjs"
