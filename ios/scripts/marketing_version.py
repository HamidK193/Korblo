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
- Liegt die offene Version unter der Untergrenze (1.0 offen, project.yml sagt 1.0.1), wird sie umbenannt statt
  neu angelegt: Apple erlaubt nur eine offene Version, und Texte und Bilder der Store-Seite bleiben so erhalten.
- --existing-version nutzt ausschließlich vorhandene offene Versionen und ändert keine Store-Metadaten.

Build-Nummer (Betreiberentscheidung 13.12.2026: „Zahlen von 1 ab jetzt steigend“): Mit --build-number gibt
das Skript die nächste Build-Nummer aus: die höchste einfache Nummer (1 bis 99999) aller Builds der App in App
Store Connect plus 1, über alle Versionen hinweg fortlaufend. Die alten Datumsnummern (261212.2047) zählen
nicht. Ohne Antwort von Apple bricht das Skript ab; eine Ersatznummer gäbe es nicht ohne Doppelvergabe.

Ausgabe: nur die Versionsnummer (bzw. Build-Nummer) auf stdout, Hinweise auf stderr.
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


def rename_target(version: str, versions: list[tuple[str, str]]) -> str | None:
    """Offene Version unterhalb der gewählten Nummer, die stattdessen umbenannt wird; sonst None."""
    lower = [v for v, state in versions if state not in CLOSED and parse(v) < parse(version)]
    return max(lower, key=parse) if lower else None


def next_build_number(numbers: list[str]) -> int:
    """Höchste einfache Build-Nummer plus 1; Datumsnummern wie 261212.2047 zählen nicht."""
    simple = [int(n) for n in numbers if re.fullmatch(r"[1-9]\d{0,4}", n or "")]
    return max(simple, default=0) + 1


def base_version() -> str:
    text = (Path(__file__).resolve().parents[1] / "project.yml").read_text()
    match = re.search(r"MARKETING_VERSION:\s*([\d.]+)", text)
    return match.group(1) if match else "1.0.0"


def api(session, method: str, path: str, **kwargs):
    response = session.request(method, f"{API}{path}", timeout=30, **kwargs)
    if response.status_code >= 400:
        raise RuntimeError(f"{method} {path}: HTTP {response.status_code} {response.text[:300]}")
    return response.json()


def connect():
    """Angemeldete Sitzung und App-ID (None, wenn die App fehlt)."""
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
    return session, (apps[0]["id"] if apps else None), bundle


def build_number() -> int:
    """Nächste Build-Nummer aus App Store Connect; bricht ab, wenn Apple nicht antwortet."""
    try:
        session, app_id, bundle = connect()
        if not app_id:
            log(f"App {bundle} nicht in App Store Connect gefunden; ohne sie gibt es keine Build-Nummer.")
            return 1
        numbers: list[str] = []
        # Zustände ausdrücklich nennen: So zählen auch Builds mit, die Apple noch verarbeitet oder abgelehnt hat.
        page = api(session, "GET", "/builds", params={
            "filter[app]": app_id, "fields[builds]": "version", "limit": 200,
            "filter[processingState]": "PROCESSING,FAILED,INVALID,VALID"})
        for _ in range(50):
            numbers += [row["attributes"].get("version") or "" for row in page.get("data", [])]
            following = (page.get("links") or {}).get("next")
            if not following:
                break
            response = session.get(following, timeout=30)
            if response.status_code >= 400:
                raise RuntimeError(f"GET builds (Folgeseite): HTTP {response.status_code}")
            page = response.json()
        number = next_build_number(numbers)
        log(f"App Store Connect: {len(numbers)} Builds, nächste Build-Nummer {number}.")
        print(number)
        return 0
    except Exception as error:
        log(f"::error::Build-Nummer nicht ermittelbar ({error}). Kein Upload, damit keine Nummer doppelt vergeben wird.")
        return 1


def main(*, existing_only: bool = False) -> int:
    base = base_version()
    forced = os.environ.get("PF_MARKETING_VERSION", "").strip()
    if forced and not re.fullmatch(r"\d+\.\d+(\.\d+)?", forced):
        log(f"PF_MARKETING_VERSION {forced!r} ist keine Versionsnummer (z. B. 1.1.0).")
        return 1
    try:
        session, app_id, bundle = connect()
        if not app_id:
            if existing_only:
                log(f"::error::App {bundle} nicht in App Store Connect gefunden.")
                return 1
            log(f"App {bundle} nicht in App Store Connect gefunden, nehme {forced or base}.")
            print(forced or base)
            return 0
        rows = api(session, "GET", f"/apps/{app_id}/appStoreVersions",
                   params={"filter[platform]": "IOS", "limit": 200})["data"]
        versions = [
            (r["attributes"]["versionString"],
             r["attributes"].get("appVersionState") or r["attributes"].get("appStoreState") or "")
            for r in rows
        ]
        log("App Store Connect: " + (", ".join(f"{v} ({s})" for v, s in versions) or "noch keine Version"))
        if existing_only:
            available = [v for v, state in versions if state and state not in CLOSED
                         and (not forced or parse(v) == parse(forced))]
            if not available:
                log("::error::Keine passende offene App-Store-Version vorhanden.")
                return 1
            print(max(available, key=parse))
            return 0
        version, create = choose(base, versions, forced)
        old = rename_target(version, versions) if create else None
        if old:
            row_id = next(r["id"] for r in rows if r["attributes"]["versionString"] == old)
            api(session, "PATCH", f"/appStoreVersions/{row_id}", json={"data": {
                "type": "appStoreVersions", "id": row_id, "attributes": {"versionString": version}}})
            log(f"Offene Version {old} in App Store Connect in {version} umbenannt.")
        elif create:
            api(session, "POST", "/appStoreVersions", json={"data": {
                "type": "appStoreVersions",
                "attributes": {"platform": "IOS", "versionString": version},
                "relationships": {"app": {"data": {"type": "apps", "id": app_id}}},
            }})
            log(f"Version {version} in App Store Connect angelegt.")
    except Exception as error:  # Netz/API: Build nicht blockieren, Untergrenze nehmen
        if existing_only:
            log(f"::error::Offene App-Store-Version nicht überprüfbar ({error}).")
            return 1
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
    # Offene Version unter der Untergrenze: umbenennen statt anlegen.
    assert choose("1.0.1", [("1.0", "PREPARE_FOR_SUBMISSION")]) == ("1.0.1", True)
    assert rename_target("1.0.1", [("1.0", "PREPARE_FOR_SUBMISSION")]) == "1.0"
    assert rename_target("1.0.1", [("1.0", "READY_FOR_SALE")]) is None
    assert rename_target("1.0.1", [("1.0.1", "PREPARE_FOR_SUBMISSION")]) is None
    assert rename_target("1.1.0", [("1.0.1", "REJECTED"), ("1.0", "READY_FOR_SALE")]) == "1.0.1"
    # Build-Nummern: 1, 2, 3 … über alle Versionen; Datumsnummern zählen nicht.
    assert next_build_number([]) == 1
    assert next_build_number(["261212.2047", "261211.2009", ""]) == 1
    assert next_build_number(["261212.2047", "1", "2"]) == 3
    assert next_build_number(["7", "12", "3", "1.2", "0", "261212"]) == 13
    print("selftest ok")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        selftest()
        sys.exit(0)
    if "--build-number" in sys.argv:
        sys.exit(build_number())
    sys.exit(main(existing_only="--existing-version" in sys.argv))
