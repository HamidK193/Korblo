#!/usr/bin/env bash
# ITMS-90738 kann trotz eines korrekten Info.plist durch leere lokale Texte entstehen.
set -euo pipefail
app="${1:?Pfad zu Korblo.app fehlt}"
for file in "$app/Info.plist" "$app"/{de,en,tr}.lproj/InfoPlist.strings; do
  for key in NSLocationWhenInUseUsageDescription NSCameraUsageDescription; do
    value="$(plutil -extract "$key" raw -o - "$file")" || exit 1
    if [[ ! "$value" =~ [^[:space:]] || "$value" == "$key" ]]; then
      echo "::error::$key fehlt in $file"
      exit 1
    fi
  done
done
echo "Kamera- und Standorttexte im App-Paket bestätigt (de, en, tr)."
