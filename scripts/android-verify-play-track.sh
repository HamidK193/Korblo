#!/usr/bin/env bash
set -euo pipefail

: "${PLAY_JSON:?Play-Dienstkonto fehlt}"
: "${VERSION_CODE:?Versionscode fehlt}"

credentials=$(mktemp)
edit=''
endpoint=https://androidpublisher.googleapis.com/androidpublisher/v3/applications/de.korblo.app/edits

play_request() {
  curl --fail --silent --show-error --max-time 30 -H "Authorization: Bearer $access_token" "$@"
}

discard_edit() {
  if [[ -n "$edit" ]]; then
    play_request -X DELETE "$endpoint/$edit" >/dev/null || echo "::warning::Play-Prüfentwurf konnte nicht verworfen werden."
    edit=''
  fi
}

cleanup() {
  discard_edit
  rm -f "$credentials"
}

trap cleanup EXIT
printf '%s' "$PLAY_JSON" > "$credentials"
access_token=$(GOOGLE_APPLICATION_CREDENTIALS="$credentials" gcloud auth application-default print-access-token \
  --quiet --scopes=https://www.googleapis.com/auth/androidpublisher)
printf '::add-mask::%s\n' "$access_token"

# Jeder Leseversuch bekommt den aktuellen Stand. Prüfentwürfe werden verworfen.
for attempt in 1 2 3 4 5; do
  edit=$(play_request -H "Content-Type: application/json" --data '{}' "$endpoint" | jq -er .id)
  track=$(play_request "$endpoint/$edit/tracks/internal")
  if release=$(jq -e --arg version "$VERSION_CODE" '
    [.releases[]? | select(.status == "completed" and (.versionCodes | index($version)))]
    | first | select(. != null) | {name, status, versionCodes}
  ' <<< "$track"); then
    printf '%s\n' "$release"
    exit 0
  fi
  discard_edit
  if [[ "$attempt" != 5 ]]; then sleep 20; fi
done
echo "::error::Version $VERSION_CODE ist im internen Track noch nicht als aktiv bestätigt."
exit 1
