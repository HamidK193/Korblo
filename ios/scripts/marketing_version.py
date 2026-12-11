"""Bestimmt die Versionsnummer (CFBundleShortVersionString) für den nächsten iPhone-Build.

Regel (Betreiberwunsch 11.12.2026: „mit jeder neuen Version automatisch die Versionsnummer ändern“):
- Gibt es in App Store Connect eine noch offene Version (in Vorbereitung, in Prüfung, abgelehnt),
  bekommt der Build genau deren Nummer. Alle Test-Builds landen so in derselben Version.
- Ist die neueste Version schon freigegeben oder veröffentlicht, nimmt Apple für diese Nummer keine
  Builds mehr an. Dann wird die letzte Stelle hochgezählt (1.0.0 → 1.0.1) und die neue Version in
  App Store Connect gleich angelegt.
- PF_MARKETING_VERSION (z. B. 1.1.0) erzwingt eine Nummer für größere Sprünge; fehlt sie in App
  Store Connect, wird sie angelegt.
- Untergrenze ist MARKETING_VERSION aus ios/project.yml. Ist die API nicht erreichbar, gilt diese.

Ausgabe: nur die Versionsnummer auf stdout, Hinweise auf stderr.
Umgebung: APP_STORE_CONNECT_ISSUER_ID, APP_STORE_CONNECT_KEY_IDENTIFIER,
APP_STORE_CONNECT_PRIVATE_KEY, PF_BUNDLE_ID; braucht PyJWT und requests (aus codemagic-cli-tools).
Selbsttest ohne Netz: python3 marketing_version.py --selftest
"""

from __future__ import annotations

import os
import re
import sys
import time
from pathlib import Path

API = "https://api.appstoreconnect.apple.com/v1"

# Versionen in diesen Zuständen nehmen keine neuen Builds mehr an.
CLOSED = {
    "READY_FOR_SALE", "READY_FOR_DISTRIBUTION", "PENDING_DEVELOPER_RELEASE", "PENDING_APPLE_RELEASE",
    "PROCESSING_FOR_APP_STORE", "PROCESSING_FOR_DISTRIBUTION", "ACCEPTED", "REPLACED_WITH_NEW_VERSION",
    "DEVELOPER_REMOVED_FROM_SALE", "REMOVED_FROM_SALE",
}


def log(message: str) -> None:
    print(message, file=sys.stderr)


def parse(version: str) -> tuple[int, int, int]:
    parts = [int(p) for p in re.findall(r"\d+", version)[:3]]
    return tuple(parts + [0] * (3 - len(parts)))  # type: ignore[return-value]


def bump(version: str) -> str:
    major, minor, patch = parse(version)
    return f"{major}.{minor}.{patch + 1}"


def choose(base: str, versions: list[tuple[str, str]], forced: str = "") -> tuple[str, bool]:
    """versions: (versionString, state) aus App Store Connect. Ergebnis: (Nummer, anlegen?)."""
    known = {parse(v): v for v, _ in versions}
    if forced:
        return known.get(parse(forced), forced), parse(forced) not in known
    open_versions = [v for v, state in versions if state not in CLOSED]
    if open_versions:
        best = max(open_versions, key=parse)
        if parse(best) >= parse(base):
            return best, False
    closed = [v for v, state in versions if state in CLOSED]
    if closed:
        candidate = bump(max(closed, key=parse))
        if parse(candidate) < parse(base):
            candidate = base
        return candidate, parse(candidate) not in known
    return base, bool(versions) and parse(base) not in known


def base_version() -> str:
    text = (Path(__file__).resolve().parents[1] / "project.yml").read_text()
    match = re.search(r"MARKETING_VERSION:\s*([\d.]+)", text)
    return match.group(1) if match else "1.0.0"


def api(session, method: str, path: str, **kwargs):
    response = session.request(method, f"{API}{path}", timeout=30, **kwargs)
    if response.status_code >= 400:
        raise RuntimeError(f"{method} {path}: HTTP {response.status_code} {response.text[:300]}")
    return response.json()


def main() -> int:
    base = base_version()
    forced = os.environ.get("PF_MARKETING_VERSION", "").strip()
    if forced and not re.fullmatch(r"\d+\.\d+(\.\d+)?", forced):
        log(f"PF_MARKETING_VERSION {forced!r} ist keine Versionsnummer (z. B. 1.1.0).")
        return 1
    try:
        import jwt
        import requests

        now = int(time.time())
        token = jwt.encode(
            {"iss": os.environ["APP_STORE_CONNECT_ISSUER_ID"], "iat": now, "exp": now + 600,
             "aud": "appstoreconnect-v1"},
            os.environ["APP_STORE_CONNECT_PRIVATE_KEY"], algorithm="ES256",
            headers={"kid": os.environ["APP_STORE_CONNECT_KEY_IDENTIFIER"], "typ": "JWT"},
        )
        session = requests.Session()
        session.headers["Authorization"] = f"Bearer {token}"
        bundle = os.environ.get("PF_BUNDLE_ID", "de.korblo.app")
        apps = api(session, "GET", "/apps", params={"filter[bundleId]": bundle})["data"]
        if not apps:
            log(f"App {bundle} nicht in App Store Connect gefunden, nehme {forced or base}.")
            print(forced or base)
            return 0
        app_id = apps[0]["id"]
        rows = api(session, "GET", f"/apps/{app_id}/appStoreVersions",
                   params={"filter[platform]": "IOS", "limit": 200})["data"]
        versions = [
            (r["attributes"]["versionString"],
             r["attributes"].get("appVersionState") or r["attributes"].get("appStoreState") or "")
            for r in rows
        ]
        log("App Store Connect: " + (", ".join(f"{v} ({s})" for v, s in versions) or "noch keine Version"))
        version, create = choose(base, versions, forced)
        if create:
            api(session, "POST", "/appStoreVersions", json={"data": {
                "type": "appStoreVersions",
                "attributes": {"platform": "IOS", "versionString": version},
                "relationships": {"app": {"data": {"type": "apps", "id": app_id}}},
            }})
            log(f"Version {version} in App Store Connect angelegt.")
    except Exception as error:  # Netz/API: Build nicht blockieren, Untergrenze nehmen
        version = forced or base
        log(f"::warning::Versionsabgleich mit App Store Connect fehlgeschlagen ({error}); nehme {version}.")
    print(version)
    return 0


def selftest() -> None:
    assert choose("1.0.0", []) == ("1.0.0", False)
    assert choose("1.0.0", [("1.0", "PREPARE_FOR_SUBMISSION")]) == ("1.0", False)
    assert choose("1.0.0", [("1.0", "WAITING_FOR_REVIEW")]) == ("1.0", False)
    assert choose("1.0.0", [("1.0", "READY_FOR_SALE")]) == ("1.0.1", True)
    assert choose("1.0.0", [("1.0.1", "PREPARE_FOR_SUBMISSION"), ("1.0", "READY_FOR_SALE")]) == ("1.0.1", False)
    assert choose("1.2.0", [("1.0.3", "READY_FOR_SALE")]) == ("1.2.0", True)
    assert choose("1.0.0", [("1.0", "READY_FOR_SALE")], forced="1.1.0") == ("1.1.0", True)
    assert choose("1.0.0", [("1.1", "PREPARE_FOR_SUBMISSION")], forced="1.1.0") == ("1.1", False)
    print("selftest ok")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        selftest()
        sys.exit(0)
    sys.exit(main())
