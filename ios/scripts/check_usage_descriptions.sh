#!/usr/bin/env bash
# ITMS-90738 kann trotz eines korrekten Info.plist durch leere lokale Texte entstehen.
set -euo pipefail
app="${1:?Pfad zu Korblo.app fehlt}"
files=("$app/Info.plist" "$app/de.lproj/InfoPlist.strings")
if [ "${2:-YES}" = NO ]; then
  [[ ! -e "$app/en.lproj" && ! -e "$app/tr.lproj" ]] || { echo "Unerwartete Vorschausprache im Archiv"; exit 1; }
  [ "$(plutil -extract CFBundleLocalizations.0 raw -o - "$app/Info.plist")" = de ] || exit 1
else
  files+=("$app/en.lproj/InfoPlist.strings" "$app/tr.lproj/InfoPlist.strings")
fi
for file in "${files[@]}"; do
  for key in NSLocationWhenInUseUsageDescription NSCameraUsageDescription; do
    value="$(plutil -extract "$key" raw -o - "$file")" || exit 1
    if [[ ! "$value" =~ [^[:space:]] || "$value" == "$key" ]]; then
      echo "::error::$key fehlt in $file"
      exit 1
    fi
  done
done
echo "Kamera- und Standorttexte für alle ausgelieferten Sprachen bestätigt."
