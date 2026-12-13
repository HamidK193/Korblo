"""Fähigkeiten der App-ID in App Store Connect einschalten (wiederholbar, ändert nur Fehlendes).

Seit 13.12.2026: „Sign in with Apple“ (APPLE_ID_AUTH) für die native Anmeldung mit Apple. Das Entitlement steht
in ios/project.yml; ohne die Fähigkeit an der App-ID fehlt sie im App-Store-Profil und der Export scheitert.
Nach dem Einschalten wird Apples bisheriges Profil ungültig; testflight.sh legt beim nächsten Build über
`fetch-signing-files --create` ein neues an.

Umgebung: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8_BASE64, PF_BUNDLE_ID (Default de.korblo.app),
PF_DRY_RUN (true = nur lesen). Braucht nur Python 3 und openssl (wie testflight_external.py).
"""

from __future__ import annotations

import os
import sys

from testflight_external import Client, ok, private_key_pem, problem

# Fähigkeit → Einstellungen, die Apple beim Einschalten verlangt.
WANTED: dict[str, list[dict]] = {
    "APPLE_ID_AUTH": [{"key": "APPLE_ID_AUTH_APP_CONSENT", "options": [{"key": "PRIMARY_APP_CONSENT"}]}],
}


def bundle_id_resource(api: Client, identifier: str) -> str | None:
    status, payload = api.call("GET", "/bundleIds", {"filter[identifier]": identifier, "limit": 200})
    if not ok(status):
        print(f"::error::Bundle-ID nicht lesbar ({problem(status, payload)})")
        return None
    for item in payload.get("data") or []:
        if (item.get("attributes") or {}).get("identifier") == identifier:
            return item["id"]
    print(f"::error::Bundle-ID {identifier} gibt es in App Store Connect nicht")
    return None


def capabilities(api: Client, resource: str) -> set[str] | None:
    status, payload = api.call("GET", f"/bundleIds/{resource}/bundleIdCapabilities", {"limit": 200})
    if not ok(status):
        print(f"::error::Fähigkeiten nicht lesbar ({problem(status, payload)})")
        return None
    return {(item.get("attributes") or {}).get("capabilityType", "") for item in payload.get("data") or []}


def main() -> int:
    missing = [name for name in ("ASC_KEY_ID", "ASC_ISSUER_ID", "ASC_KEY_P8_BASE64") if not os.environ.get(name)]
    if missing:
        print(f"::error::Fehlende Werte: {' '.join(missing)}")
        return 1
    identifier = os.environ.get("PF_BUNDLE_ID") or "de.korblo.app"
    dry_run = os.environ.get("PF_DRY_RUN", "").lower() == "true"
    api = Client(os.environ["ASC_KEY_ID"], os.environ["ASC_ISSUER_ID"],
                 private_key_pem(os.environ["ASC_KEY_P8_BASE64"]), dry_run)
    resource = bundle_id_resource(api, identifier)
    if resource is None:
        return 1
    present = capabilities(api, resource)
    if present is None:
        return 1
    print(f"{identifier}: {', '.join(sorted(present)) or 'keine Fähigkeiten'}")
    failed = False
    for capability, settings in WANTED.items():
        if capability in present:
            print(f"- {capability}: schon an")
            continue
        body = {"data": {"type": "bundleIdCapabilities",
                         "attributes": {"capabilityType": capability, "settings": settings},
                         "relationships": {"bundleId": {"data": {"type": "bundleIds", "id": resource}}}}}
        status, payload = api.call("POST", "/bundleIdCapabilities", body=body)
        if ok(status) and status != 0:
            print(f"- {capability}: eingeschaltet")
        elif status == 0:
            print(f"- {capability}: fehlt (Probelauf, nichts geändert)")
        else:
            print(f"::error::{capability} nicht eingeschaltet ({problem(status, payload)})")
            failed = True
    if not dry_run and not failed:
        after = capabilities(api, resource) or set()
        lacking = [name for name in WANTED if name not in after]
        if lacking:
            print(f"::error::Nach dem Einschalten fehlt noch: {', '.join(lacking)}")
            failed = True
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
