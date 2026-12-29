#!/usr/bin/env bash
# Puts a dealer's own pictures in place before a dealer app build (see brands/README.md).
# Usage: scripts/apply-brand.sh <brand folder>   (run in mobile/; the build machine's copy only, never committed)
set -euo pipefail
id="${1:?brand folder name}"
dir="brands/$id"
[[ "$id" =~ ^[a-z0-9-]+$ ]] || { echo "brand name: lowercase letters, digits and - only"; exit 1; }
[ -f "$dir/brand.json" ] || { echo "$dir/brand.json not found"; exit 1; }
node -e "
const b = require('./$dir/brand.json');
for (const k of ['name', 'androidPackage']) if (!b[k]) { console.error('brand.json: ' + k + ' missing'); process.exit(1); }
if (b.androidPackage === 'site.xmarttrack.app') { console.error('a dealer app needs its own package'); process.exit(1); }
"
for file in icon.png adaptive-icon.png splash-icon.png logo-full.png notification-icon.png; do
  if [ -f "$dir/$file" ]; then
    cp "$dir/$file" "assets/$file"
    echo "brand picture: $file"
  else
    echo "not given, XMart Track's stays: $file"
  fi
done
