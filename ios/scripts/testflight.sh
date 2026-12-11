#!/usr/bin/env bash
# Baut die iPhone-App und laedt sie zu TestFlight hoch. Gemeinsam genutzt von
# .github/workflows/ios-testflight.yml und codemagic.yaml (kostenlose Cloud-Macs).
# Nur in CI: das Skript ueberschreibt Config/Secrets.xcconfig und loescht sie danach.
#
# Pflicht: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8_BASE64 (App-Store-Connect-API-Schluessel,
#          Rolle Admin, .p8 als Base64 oder als Dateiinhalt), APPLE_TEAM_ID, SUPABASE_ANON_KEY und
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
# ASC_KEY_P8_BASE64 darf Base64 oder der Dateiinhalt selbst sein (-----BEGIN PRIVATE KEY----- …),
# damit man ihn auch im Browser als Secret einfügen kann.
case "$ASC_KEY_P8_BASE64" in
  *"BEGIN PRIVATE KEY"*) printf '%s\n' "$ASC_KEY_P8_BASE64" > "$work/asc.p8" ;;
  *) printf '%s' "$ASC_KEY_P8_BASE64" | base64 --decode > "$work/asc.p8" ;;
esac
grep -q "BEGIN PRIVATE KEY" "$work/asc.p8" || { echo "ASC_KEY_P8_BASE64 ist keine gültige .p8-Datei." >&2; exit 1; }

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

# Prüfungen vor dem Upload (Sekunden): nichts Geheimes im Paket, Pflichtangaben für Apple vorhanden.
app="$work/Preisfuchs.xcarchive/Products/Applications/Korblo.app"
plist="$app/Info.plist"
fail() { echo "::error::Vor dem Upload: $*" >&2; exit 1; }
test -d "$app" || fail "Korblo.app fehlt im Archiv"
test -f "$app/PrivacyInfo.xcprivacy" || fail "PrivacyInfo.xcprivacy fehlt im App-Paket"
[ "$(plutil -extract ITSAppUsesNonExemptEncryption raw -o - "$plist")" = "false" ] \
  || fail "ITSAppUsesNonExemptEncryption muss false sein"
if [ "$(plutil -extract NSAppTransportSecurity.NSAllowsArbitraryLoads raw -o - "$plist" 2>/dev/null)" = "true" ]; then
  fail "NSAllowsArbitraryLoads ist an (unverschlüsselte Verbindungen)"
fi
[ "$(plutil -extract PFSupabaseHost raw -o - "$plist")" != "" ] || fail "Supabase-Host fehlt (Demo-Modus im Store-Build)"
leaks=$(find "$app" \( -name '*.xcconfig' -o -name '*.p8' -o -name '*.p12' -o -name '*.mobileprovision.bak' \
  -o -name '.env*' -o -name '*.pem' \) -print)
[ -z "$leaks" ] || fail "Dateien, die nicht ins Paket gehören: $leaks"
# Im Paket darf nur der öffentliche Schlüssel stehen (anon bzw. sb_publishable_), nie der Service-Schlüssel.
python3 - "$(plutil -extract PFSupabaseAnonKey raw -o - "$plist")" <<'PY' || fail "PFSupabaseAnonKey ist kein öffentlicher Schlüssel"
import base64, json, sys
key = sys.argv[1]
if key.startswith("sb_secret_"):
    sys.exit(1)
if key.count(".") == 2:
    body = key.split(".")[1]
    role = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4))).get("role")
    sys.exit(0 if role == "anon" else 1)
sys.exit(0 if key.startswith("sb_publishable_") else 1)
PY
echo "Vor dem Upload geprüft: Manifest, Verschlüsselungsangabe, ATS, nur öffentlicher Schlüssel, keine Schlüsseldateien."

xcodebuild -exportArchive -archivePath "$work/Preisfuchs.xcarchive" \
  -exportOptionsPlist Config/ExportOptions.plist \
  -exportPath "$work/export" \
  "${auth[@]}"

echo "Build $PF_BUILD_NUMBER an App Store Connect uebergeben; nach der Verarbeitung erscheint er in TestFlight."
