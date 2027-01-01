#!/usr/bin/env bash
# Baut die iPhone-App und laedt sie zu TestFlight hoch. Gemeinsam genutzt von
# .github/workflows/ios-testflight.yml und codemagic.yaml (kostenlose Cloud-Macs).
# Nur in CI: das Skript ueberschreibt Config/Secrets.xcconfig und loescht sie danach.
#
# Pflicht: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8_BASE64 (App-Store-Connect-API-Schluessel,
#          Rolle Admin, .p8 als Base64 oder als Dateiinhalt), APPLE_TEAM_ID, SUPABASE_ANON_KEY,
#          SUPABASE_URL (oder SUPABASE_HOST ohne https://) und APPLE_CERTIFICATE_KEY (RSA-Schlüssel des
#          Vertriebszertifikats, PEM; Sicherung beim Betreiber unter ~/.config/korblo/apple/).
#
# Signierung: Ohne registriertes Gerät kann Xcode kein Entwicklungsprofil erzeugen („Your team has
# no devices“). Deshalb holt bzw. erzeugt codemagic-cli-tools über den API-Schlüssel das
# Vertriebszertifikat (passend zu APPLE_CERTIFICATE_KEY) und das App-Store-Profil, und das Projekt
# wird manuell damit signiert.
# Optional: GOOGLE_IOS_CLIENT_ID, GOOGLE_REVERSED_CLIENT_ID, PF_BUNDLE_ID (Default de.korblo.app),
#           PF_BUILD_NUMBER (Default: fortlaufend 1, 2, 3 … aus App Store Connect, über alle Versionen hinweg;
#           Betreiberentscheidung 13.12.2026, siehe scripts/marketing_version.py --build-number),
#           PF_MARKETING_VERSION (z. B. 1.1.0 für einen größeren Sprung; sonst automatisch, siehe
#           scripts/marketing_version.py: offene Version in App Store Connect, sonst +1 in der letzten Stelle).
#           PF_LANGUAGE_PREVIEW=YES für den Sprachtest in der bestehenden App-Store-Version.
#           PF_PLUS_SANDBOX_PREVIEW=YES und REVENUECAT_APPLE_SDK_KEY für die Kaufprobe in TestFlight.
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
for name in ASC_KEY_ID ASC_ISSUER_ID ASC_KEY_P8_BASE64 APPLE_TEAM_ID SUPABASE_HOST SUPABASE_ANON_KEY APPLE_CERTIFICATE_KEY; do
  if [ -z "${!name:-}" ]; then missing="$missing $name"; fi
done
if [ -n "$missing" ]; then
  echo "Fehlende Werte:$missing" >&2
  exit 1
fi

PF_BUNDLE_ID="${PF_BUNDLE_ID:-de.korblo.app}"
PF_BUILD_NUMBER="${PF_BUILD_NUMBER:-}"
PF_LANGUAGE_PREVIEW="${PF_LANGUAGE_PREVIEW:-NO}"
PF_PLUS_SANDBOX_PREVIEW="${PF_PLUS_SANDBOX_PREVIEW:-NO}"
PF_PLUS_PRODUCTION="${PF_PLUS_PRODUCTION:-NO}"
if [[ "$PF_PLUS_PRODUCTION" == YES && ( "$PF_PLUS_SANDBOX_PREVIEW" == YES || "$PF_LANGUAGE_PREVIEW" == YES ) ]]; then
  echo "::error::Regulärer Plus-Kauf und Vorschau schließen sich aus." >&2
  exit 1
fi
if [[ ( "$PF_PLUS_SANDBOX_PREVIEW" == YES || "$PF_PLUS_PRODUCTION" == YES ) && ! "${REVENUECAT_APPLE_SDK_KEY:-}" =~ ^appl_[A-Za-z0-9]+$ ]]; then
  echo "::error::Der öffentliche Apple-SDK-Schlüssel für Plus fehlt oder ist ungültig." >&2
  exit 1
fi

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
  if [[ "$PF_PLUS_SANDBOX_PREVIEW" == YES || "$PF_PLUS_PRODUCTION" == YES ]]; then
    echo "REVENUECAT_APPLE_SDK_KEY = $REVENUECAT_APPLE_SDK_KEY"
    echo "PLUS_PURCHASE_ENABLED = $PF_PLUS_PRODUCTION"
  fi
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
if [ "$PF_LANGUAGE_PREVIEW" = NO ]; then
  python3 scripts/prepare_store_languages.py
fi
xcodegen generate --spec project.yml

# Zertifikat und App-Store-Profil über die App-Store-Connect-API (keine Geräte nötig).
python3 -m venv "$work/cm"
"$work/cm/bin/pip" install --quiet --disable-pip-version-check "codemagic-cli-tools==0.73.0"
export PATH="$work/cm/bin:$PATH"
export APP_STORE_CONNECT_ISSUER_ID="$ASC_ISSUER_ID"
export APP_STORE_CONNECT_KEY_IDENTIFIER="$ASC_KEY_ID"
APP_STORE_CONNECT_PRIVATE_KEY="$(cat "$work/asc.p8")"
CERTIFICATE_PRIVATE_KEY="$APPLE_CERTIFICATE_KEY"
export APP_STORE_CONNECT_PRIVATE_KEY CERTIFICATE_PRIVATE_KEY
keychain initialize
trap 'keychain use-login >/dev/null 2>&1 || true; rm -rf "$work"; rm -f Config/Secrets.xcconfig' EXIT
app-store-connect fetch-signing-files "$PF_BUNDLE_ID" --platform IOS --type IOS_APP_STORE --create
keychain add-certificates
export_options="$work/export_options.plist"
xcode-project use-profiles --project Preisfuchs.xcodeproj --export-options-plist "$export_options"

# Vorschauen verwenden eine vorhandene offene App-Store-Version.
if [ "$PF_LANGUAGE_PREVIEW" = YES ] || [ "$PF_PLUS_SANDBOX_PREVIEW" = YES ]; then
  PF_VERSION="$("$work/cm/bin/python" scripts/marketing_version.py --existing-version)"
else
  PF_VERSION="$("$work/cm/bin/python" scripts/marketing_version.py)"
fi
# Build-Nummer fortlaufend aus App Store Connect (höchste einfache Nummer + 1). Ohne Antwort von Apple bricht
# der Lauf hier ab; eine Ersatznummer könnte doppelt vergeben werden.
if [ -z "$PF_BUILD_NUMBER" ]; then
  PF_BUILD_NUMBER="$("$work/cm/bin/python" scripts/marketing_version.py --build-number)"
fi
case "$PF_BUILD_NUMBER" in
  ''|*[!0-9.]*) echo "Build-Nummer '$PF_BUILD_NUMBER' ist ungültig." >&2; exit 1 ;;
esac
echo "Version $PF_VERSION ($PF_BUILD_NUMBER)"

xcodebuild archive -project Preisfuchs.xcodeproj -scheme Preisfuchs \
  -configuration Release -destination "generic/platform=iOS" \
  -archivePath "$work/Preisfuchs.xcarchive" \
  MARKETING_VERSION="$PF_VERSION" CURRENT_PROJECT_VERSION="$PF_BUILD_NUMBER" \
  LANGUAGE_PREVIEW_ENABLED="$PF_LANGUAGE_PREVIEW" PLUS_SANDBOX_PREVIEW_ENABLED="$PF_PLUS_SANDBOX_PREVIEW"

# Prüfungen vor dem Upload (Sekunden): nichts Geheimes im Paket, Pflichtangaben für Apple vorhanden.
app="$work/Preisfuchs.xcarchive/Products/Applications/Korblo.app"
plist="$app/Info.plist"
fail() { echo "::error::Vor dem Upload: $*" >&2; exit 1; }
test -d "$app" || fail "Korblo.app fehlt im Archiv"
test -f "$app/PrivacyInfo.xcprivacy" || fail "PrivacyInfo.xcprivacy fehlt im App-Paket"
bash scripts/check_usage_descriptions.sh "$app" "$PF_LANGUAGE_PREVIEW"
[ "$(plutil -extract CFBundleIdentifier raw -o - "$plist")" = "$PF_BUNDLE_ID" ] || fail "Bundle-ID weicht ab"
[ "$(plutil -extract CFBundleShortVersionString raw -o - "$plist")" = "$PF_VERSION" ] || fail "Version weicht ab"
[ "$(plutil -extract CFBundleVersion raw -o - "$plist")" = "$PF_BUILD_NUMBER" ] || fail "Buildnummer weicht ab"
[ "$(plutil -extract PFLanguagePreviewEnabled raw -o - "$plist")" = "$PF_LANGUAGE_PREVIEW" ] || fail "Sprachvorschau weicht ab"
[ "$(plutil -extract NSPrivacyTracking raw -o - "$app/PrivacyInfo.xcprivacy")" = false ] || fail "Unerwartetes Tracking"
if [[ "$PF_PLUS_SANDBOX_PREVIEW" == NO && "$PF_PLUS_PRODUCTION" == NO ]]; then
  [ -z "$(plutil -extract PFRevenueCatAppleKey raw -o - "$plist")" ] || fail "Unerwarteter Kauf-Schlüssel"
  echo "Archiv ohne Käufe und ohne Tracking bestätigt."
fi
[ "$(plutil -extract PFPlusPurchaseEnabled raw -o - "$plist")" = "$PF_PLUS_PRODUCTION" ] \
  || fail "Regulärer Plus-Kauf entspricht nicht der gewählten Konfiguration"
[ "$(plutil -extract PFPlusSandboxPreviewEnabled raw -o - "$plist")" = "$PF_PLUS_SANDBOX_PREVIEW" ] \
  || fail "Kaufprobe entspricht nicht der gewählten Konfiguration"
if [[ "$PF_PLUS_SANDBOX_PREVIEW" == YES || "$PF_PLUS_PRODUCTION" == YES ]]; then
  [ "$(plutil -extract PFRevenueCatAppleKey raw -o - "$plist")" = "$REVENUECAT_APPLE_SDK_KEY" ] \
    || fail "Der öffentliche Apple-SDK-Schlüssel fehlt im signierten Archiv"
  echo "Signiertes Archiv geprüft. Plus-Konfiguration stimmt."
fi
# Den App-Eintrag und die zugehörige Freigabe des eingebetteten Profils vor dem Export prüfen.
codesign --display --entitlements - --xml "$app" > "$work/app-entitlements.plist" 2>/dev/null \
  || fail "Signierte Entitlements nicht lesbar"
security cms -D -i "$app/embedded.mobileprovision" > "$work/archive-profile.plist" \
  || fail "Eingebettetes App-Store-Profil nicht lesbar"
python3 - "$work/app-entitlements.plist" "$work/archive-profile.plist" <<'PYPROFILE' \
  || fail "Associated Domains oder Apple-Anmeldung in der Signatur oder im App-Store-Profil prüfen"
import plistlib, sys

app_file, profile_file = sys.argv[1:]
with open(app_file, "rb") as stream:
    app = plistlib.load(stream)
with open(profile_file, "rb") as stream:
    profile = plistlib.load(stream)
key = "com.apple.developer.associated-domains"
domain = "applinks:korblo.de"
claimed = app.get(key)
allowed = profile.get("Entitlements", {}).get(key)
if isinstance(allowed, str):
    allowed = [allowed]
signed = isinstance(claimed, list) and domain in claimed
permitted = isinstance(allowed, list) and (domain in allowed or "*" in allowed)
print(f"App-Signatur für {domain}: {'bestätigt' if signed else 'fehlt'} (Typ: {type(claimed).__name__}).")
print(f"App-Store-Profil für {domain}: {'bestätigt' if permitted else 'fehlt'} (Typ: {type(allowed).__name__}).")
apple = "com.apple.developer.applesignin"
grant = profile.get("Entitlements", {}).get(apple, [])
apple_ok = "Default" in app.get(apple, []) and ("Default" in grant or "*" in grant)
print("Apple-Anmeldung in Signatur und Profil:", "bestätigt" if apple_ok else "fehlt")
sys.exit(0 if signed and permitted and apple_ok else 1)
PYPROFILE
echo "Associated Domains bestätigt: App-Signatur und App-Store-Profil erlauben applinks:korblo.de."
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
  -exportOptionsPlist "$export_options" \
  -exportPath "$work/export"

# Hochladen per API-Schlüssel (altool über codemagic-cli-tools).
app-store-connect publish --path "$work/export/*.ipa"

echo "Version $PF_VERSION ($PF_BUILD_NUMBER) an App Store Connect uebergeben; nach der Verarbeitung erscheint er in TestFlight."
# Build-Nummer für Folgeschritte (GitHub Actions: externer TestFlight-Test in ios-testflight.yml).
if [ -n "${GITHUB_OUTPUT:-}" ]; then
  { echo "build=$PF_BUILD_NUMBER"; echo "version=$PF_VERSION"; } >> "$GITHUB_OUTPUT"
fi
