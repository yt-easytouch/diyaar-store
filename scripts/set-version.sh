#!/usr/bin/env bash
# Sets the version name and/or the version code, then fans both out to every file
# that carries them (version.json, src/app-config.ts, build.gradle, the iOS pbxproj).
#
#   ./scripts/set-version.sh 2.2.0            name 2.2.0, new code from the clock
#   ./scripts/set-version.sh 2.2.0 3524800    name 2.2.0, code exactly 3524800
#   ./scripts/set-version.sh --code 3524800   code only, name untouched
#   ./scripts/set-version.sh                  re-sync, code untouched
#
# This is the only thing that moves the version code. Plain builds and CI reuse
# whatever is in version.json, so the published code is always the committed one.
#
# An explicit code is written exactly as given, even if it is lower than the current
# one — that is the deliberate way to put a device below a published bundle to test
# an OTA.

set -euo pipefail
cd "$(dirname "$0")/.."

name=""
code=""

while [ $# -gt 0 ]; do
  case "$1" in
    --code) code="${2:-}"; shift 2 ;;
    -h|--help) sed -n '2,15p' "$0" | cut -c3-; exit 0 ;;
    *)
      if [ -z "$name" ]; then name="$1"; else code="$1"; fi
      shift ;;
  esac
done

if [ -n "$name" ] && ! echo "$name" | grep -qE '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$'; then
  echo "Not a semver version: $name" >&2
  exit 1
fi

if [ -n "$code" ] && ! echo "$code" | grep -qE '^[0-9]+$'; then
  echo "Version code must be a whole number: $code" >&2
  exit 1
fi

before_name="$(node -pe "require('./package.json').version")"
before_code="$(node -pe "require('./version.json').versionCode")"

if [ -n "$name" ]; then
  node -e '
    const fs = require("fs");
    const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
    pkg.version = process.argv[1];
    fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
  ' "$name"
fi

if [ -n "$code" ]; then
  BUILD_NUMBER="$code" npm run --silent version:sync
elif [ -n "$name" ]; then
  npm run --silent version:sync -- --bump
else
  npm run --silent version:sync
fi

after_name="$(node -pe "require('./version.json').versionName")"
after_code="$(node -pe "require('./version.json').versionCode")"

echo
echo "  name  $before_name -> $after_name"
echo "  code  $before_code -> $after_code"

if [ "$after_code" -lt "$before_code" ]; then
  echo
  echo "  Note: the code went backwards. Installs already on a higher code will not"
  echo "  be offered anything until a bundle above theirs is published."
fi
