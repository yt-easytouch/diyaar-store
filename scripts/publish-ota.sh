#!/usr/bin/env bash
# Builds the web bundle and publishes it as a live update to updates-apps.yool.tech.
#
#   npm run version:set 1.0.8                            # bump first: same code = no update
#   UPDATE_UPLOAD_TOKEN=xxx npm run ota:publish          # live channel (everyone)
#   UPDATE_UPLOAD_TOKEN=xxx npm run ota:publish -- test  # test channel only
#
# Only web changes (JS/CSS/UI) can ship this way. A new plugin, permission or native
# config needs a new APK / store build first: raise minNativeVersion in version.json
# to that build's code so older installs are sent to the store instead of crashing.
set -euo pipefail

CHANNEL="${1:-live}"
SERVER="${UPDATE_SERVER_URL:-https://updates-apps.yool.tech}"
PACKAGE_ID="so.diyaar.business"
: "${UPDATE_UPLOAD_TOKEN:?Set UPDATE_UPLOAD_TOKEN (the app's token on the update server)}"

case "$CHANNEL" in live|test) ;; *) echo "Channel must be live or test, got: $CHANNEL" >&2; exit 1 ;; esac

cd "$(dirname "$0")/.."

# Fan the committed version out to the files the build reads; never invents a new code.
npm run --silent version:sync
VERSION_CODE="$(node scripts/version-code.mjs)"
VERSION_NAME="$(node scripts/version-code.mjs versionName)"
MIN_NATIVE="$(node scripts/version-code.mjs minNativeVersion)"

VITE_UPDATE_CHANNEL="$CHANNEL" npm run build

rm -f bundle.zip
# index.html must sit at the zip root; that is what the updater unpacks.
(cd dist && zip -qr ../bundle.zip .)
trap 'rm -f bundle.zip' EXIT

curl -fsS -X POST "$SERVER/api/upload" \
  -H "Authorization: Bearer $UPDATE_UPLOAD_TOKEN" \
  -F "package_id=$PACKAGE_ID" \
  -F "channel=$CHANNEL" \
  -F "type=ota" \
  -F "platform=all" \
  -F "version_name=$VERSION_NAME" \
  -F "version_code=$VERSION_CODE" \
  -F "min_native_version=$MIN_NATIVE" \
  --form-string "notes=${NOTES:-$(git log -1 --pretty=%s)}" \
  -F "file=@bundle.zip"
echo
echo "Published $VERSION_NAME (build $VERSION_CODE) to $CHANNEL"
