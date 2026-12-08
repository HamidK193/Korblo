#!/usr/bin/env bash
# Baut die iPhone-App und laedt sie zu TestFlight hoch. Gemeinsam genutzt von
# .github/workflows/ios-testflight.yml und codemagic.yaml (kostenlose Cloud-Macs).
# Nur in CI: das Skript ueberschreibt Config/Secrets.xcconfig und loescht sie danach.
#
# Pflicht: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8_BASE64 (App-Store-Connect-API-Schluessel,
#          Rolle Admin, .p8 als Base64), APPLE_TEAM_ID, SUPABASE_ANON_KEY und
#          SUPABASE_URL (oder SUPABASE_HOST ohne https://).
# Optional: GOOGLE_IOS_CLIENT_ID, GOOGLE_REVERSED_CLIENT_ID, PF_BUNDLE_ID (Default de.korblo.app),
#           PF_BUILD_NUMBER (Default UTC-Zeit JJMMTT.HHMM, steigt auf beiden Servern immer weiter).
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "${CI:-}" != "true" ]; then
  echo "Nur fuer CI gedacht (ueberschreibt Config/Secrets.xcconfig)." >&2
  exit 1
fi

SUPABASE_HOST="${SUPABASE_HOST:-${SUPABASE_URL:-}}"
SUPABASE_HOST="${SUPABASE_HOST#https://}"
SUPABASE_HOST="${SUPABASE_HOST%/}"
missing=""
for name in ASC_KEY_ID ASC_ISSUER_ID ASC_KEY_P8_BASE64 APPLE_TEAM_ID SUPABASE_HOST SUPABASE_ANON_KEY; do
  if [ -z "${!name:-}" ]; then missing="$missing $name"; fi
done
if [ -n "$missing" ]; then
  echo "Fehlende Werte:$missing" >&2
  exit 1
fi

PF_BUNDLE_ID="${PF_BUNDLE_ID:-de.korblo.app}"
PF_BUILD_NUMBER="${PF_BUILD_NUMBER:-$(date -u +%y%m%d.%H%M)}"

work="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/korblo-ios.XXXXXX")"
trap 'rm -rf "$work"; rm -f Config/Secrets.xcconfig' EXIT
umask 077

{
  echo "SUPABASE_HOST = $SUPABASE_HOST"
  echo "SUPABASE_ANON_KEY = $SUPABASE_ANON_KEY"
  echo "GOOGLE_IOS_CLIENT_ID = ${GOOGLE_IOS_CLIENT_ID:-}"
  echo "GOOGLE_REVERSED_CLIENT_ID = ${GOOGLE_REVERSED_CLIENT_ID:-}"
  echo "DEVELOPMENT_TEAM = $APPLE_TEAM_ID"
  echo "PF_BUNDLE_ID = $PF_BUNDLE_ID"
} > Config/Secrets.xcconfig
printf '%s' "$ASC_KEY_P8_BASE64" | base64 --decode > "$work/asc.p8"

xcodebuild -version
command -v xcodegen >/dev/null || brew install xcodegen
xcodegen generate --spec project.yml

auth=(
  -allowProvisioningUpdates
  -authenticationKeyPath "$work/asc.p8"
  -authenticationKeyID "$ASC_KEY_ID"
  -authenticationKeyIssuerID "$ASC_ISSUER_ID"
)

xcodebuild archive -project Preisfuchs.xcodeproj -scheme Preisfuchs \
  -configuration Release -destination "generic/platform=iOS" \
  -archivePath "$work/Preisfuchs.xcarchive" \
  "${auth[@]}" \
  CURRENT_PROJECT_VERSION="$PF_BUILD_NUMBER"

xcodebuild -exportArchive -archivePath "$work/Preisfuchs.xcarchive" \
  -exportOptionsPlist Config/ExportOptions.plist \
  -exportPath "$work/export" \
  "${auth[@]}"

echo "Build $PF_BUILD_NUMBER an App Store Connect uebergeben; nach der Verarbeitung erscheint er in TestFlight."
