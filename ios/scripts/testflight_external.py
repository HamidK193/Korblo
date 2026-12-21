"""Externer TestFlight-Test: Gruppe mit öffentlichem Link, Tester per Adresse, Beta-Prüfung bei Apple.

Auftrag des Betreibers vom 13.12.2026: ein Link, über den neue Tester dazukommen, und einzelne Adressen
als Tester. Externe Tester brauchen keinen Zugriff auf das Entwicklerkonto; dafür prüft Apple den Build
vorher (Beta-Prüfung). Das Skript ist wiederholbar: Vorhandenes bleibt, nur Fehlendes wird ergänzt.

Ablauf:
1. Beta-Informationen der App (Beschreibung, Feedback-Adresse, Website, Datenschutz), nur leere Felder.
2. Angaben für die Beta-Prüfung (Kontakt aus dem Impressum der Website, Hinweis für die Prüfer), nur leere Felder.
3. Externe Gruppe mit öffentlichem Link (Obergrenze) und Feedback.
4. Build in die Gruppe, Text „Was testen“, Exportangabe, Einreichung zur Beta-Prüfung.
5. Adressen aus TESTFLIGHT_TESTERS (eine je Zeile) als Tester der Gruppe.
6. Der öffentliche Link wird nur verschlüsselt ausgegeben (PF_LINK_KEY_B64: öffentlicher Schlüssel als PEM, base64).

Das Repository ist öffentlich, das Protokoll auch. Deshalb gibt das Skript nie Adressen, Kontaktangaben oder
den Link aus, sondern nur Anzahlen und Zustände; Fehlertexte von Apple werden auf Code und Titel gekürzt.

Umgebung: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8_BASE64, TESTFLIGHT_TESTERS, PF_BUNDLE_ID (Default de.korblo.app),
PF_EXTERNAL_GROUP (Default „Freunde & Familie“), PF_EXTERNAL_BUILD (Build-Nummer, leer = neuester gültiger),
PF_EXTERNAL_VERSION (Versionsnummer dazu, z. B. 1.0.1; leer = egal),
PF_EXTERNAL_PENDING_ONLY (true = nur nachreichen: der neueste verarbeitete Build kommt in die Gruppe und zur
Beta-Prüfung, sobald Apple keinen früheren derselben Version mehr prüft, auch wenn er die Gruppe nie erreicht hat;
Tester bleiben unberührt; für den geplanten Lauf),
PF_EXTERNAL_WAIT_MINUTES (so lange auf die Verarbeitung des Builds warten, Default 0), PF_WHATS_NEW,
PF_LINK_KEY_B64, PF_DRY_RUN (true = nur lesen). Braucht nur Python 3 und openssl.
Selbsttest ohne Netz: python3 testflight_external.py --selftest
"""

from __future__ import annotations

import base64
import html
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import traceback
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://api.appstoreconnect.apple.com/v1"
ROOT = Path(__file__).resolve().parents[2]
IMPRINT = ROOT / "web" / "public" / "impressum" / "index.html"

LOCALE = "de-DE"
DESCRIPTION = (
    "Korblo vergleicht Lebensmittelpreise der Supermärkte in deiner Nähe: Suche, Angebote, ein Korb mit dem "
    "günstigsten Markt und eine Karte der Filialen im Umkreis. Die Preise sind Beobachtungen mit Datum, "
    "keine garantierten Ladenpreise."
)
FEEDBACK_EMAIL = "hallo@korblo.de"
MARKETING_URL = "https://korblo.de"
PRIVACY_URL = "https://korblo.de/datenschutz/"
REVIEW_NOTES = "Keine Anmeldung nötig; Standort per Postleitzahl, z. B. 70173."
WHATS_NEW = (
    "Bitte teste Suche, Angebote, Korb und den Standort mit der Karte der Filialen. Rückmeldung am einfachsten "
    "über ein Bildschirmfoto: in TestFlight teilen und kurz dazuschreiben, was nicht stimmt."
)
LINK_LIMIT = 100

_private: set[str] = set()
_prefix = ""


def hide(*values: str | None) -> None:
    """Werte, die nie im Protokoll stehen dürfen (zusätzlich zur Maskierung durch GitHub)."""
    for value in values:
        value = (value or "").strip()
        if len(value) >= 3 and value not in _private:
            _private.add(value)
            if os.environ.get("GITHUB_ACTIONS") == "true":
                print(f"::add-mask::{value}")


def mask(text: str) -> str:
    for value in sorted(_private, key=len, reverse=True):
        text = text.replace(value, "‹verborgen›")
    text = re.sub(r"[\w.+-]+@[\w-]+(\.[\w-]+)+", "‹adresse›", text)
    text = re.sub(r"https://testflight\.apple\.com/\S+", "‹link›", text)
    return re.sub(r"\+?\d[\d ()/-]{6,}\d", "‹nummer›", text)


def say(message: str) -> None:
    lead = "" if message.startswith("::") else _prefix
    print(lead + mask(message), flush=True)


# --- Anmeldung -----------------------------------------------------------------------------------------------

def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def der_to_raw(der: bytes) -> bytes:
    """ECDSA-Signatur von openssl (DER: SEQUENCE{INTEGER r, INTEGER s}) als r||s mit je 32 Byte (JWT ES256)."""
    if not der or der[0] != 0x30:
        raise ValueError("keine DER-Signatur")
    pos = 2 if der[1] < 0x80 else 2 + (der[1] & 0x7F)
    numbers = []
    for _ in range(2):
        if der[pos] != 0x02:
            raise ValueError("keine DER-Signatur")
        length = der[pos + 1]
        numbers.append(int.from_bytes(der[pos + 2:pos + 2 + length], "big"))
        pos += 2 + length
    return numbers[0].to_bytes(32, "big") + numbers[1].to_bytes(32, "big")


def private_key_pem(secret: str) -> bytes:
    """ASC_KEY_P8_BASE64 darf Base64 oder der Dateiinhalt selbst sein (wie in testflight.sh). Ergebnis ist
    immer eine sauber umbrochene PEM-Datei, auch wenn beim Einfügen Zeilenumbrüche verloren gingen."""
    text = secret if "PRIVATE KEY" in secret else base64.b64decode(secret).decode("latin-1")
    match = re.search(r"-----BEGIN PRIVATE KEY-----(.*?)-----END PRIVATE KEY-----", text, flags=re.S)
    if match:
        body = re.sub(r"\\n|\s+", "", match.group(1))
    else:  # DER ohne Kopfzeilen
        body = base64.b64encode(text.encode("latin-1")).decode()
    lines = [body[index:index + 64] for index in range(0, len(body), 64)]
    return ("-----BEGIN PRIVATE KEY-----\n" + "\n".join(lines) + "\n-----END PRIVATE KEY-----\n").encode()


class Client:
    def __init__(self, key_id: str, issuer: str, key_pem: bytes, dry_run: bool) -> None:
        self.key_id, self.issuer, self.key_pem, self.dry_run = key_id, issuer, key_pem, dry_run
        self._token, self._token_time = "", 0.0

    def token(self) -> str:
        now = time.time()
        if self._token and now - self._token_time < 600:
            return self._token
        header = b64url(json.dumps({"alg": "ES256", "kid": self.key_id, "typ": "JWT"}).encode())
        claims = b64url(json.dumps({"iss": self.issuer, "iat": int(now), "exp": int(now) + 900,
                                    "aud": "appstoreconnect-v1"}).encode())
        message = f"{header}.{claims}".encode()
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "key.p8"
            path.touch(mode=0o600)
            path.write_bytes(self.key_pem)
            result = subprocess.run(["openssl", "dgst", "-sha256", "-sign", str(path)], input=message,
                                    capture_output=True, check=False)
        if result.returncode != 0:
            raise RuntimeError("API-Schlüssel nicht lesbar (ASC_KEY_P8_BASE64)")
        self._token = f"{header}.{claims}.{b64url(der_to_raw(result.stdout))}"
        self._token_time = now
        return self._token

    def call(self, method: str, path: str, params: dict | None = None, body: dict | None = None):
        """Ergebnis: (Status, JSON oder {}). Fehler von Apple kommen als Status ≥ 400 mit gekürztem Text zurück."""
        if self.dry_run and method != "GET":
            return 0, {}
        url = f"{API}{path}"
        if params:
            url += "?" + urllib.parse.urlencode(params)
        data = json.dumps(body).encode() if body is not None else None
        request = urllib.request.Request(url, data=data, method=method)
        request.add_header("Authorization", f"Bearer {self.token()}")
        if data is not None:
            request.add_header("Content-Type", "application/json")
        for attempt in range(4):
            try:
                with urllib.request.urlopen(request, timeout=40) as response:
                    raw = response.read()
                    return response.status, (json.loads(raw) if raw else {})
            except urllib.error.HTTPError as error:
                raw = error.read()
                if error.code in (429, 500, 502, 503, 504) and attempt < 3:
                    time.sleep(5 * (attempt + 1))
                    continue
                try:
                    parsed = json.loads(raw)
                except ValueError:
                    parsed = {}
                return error.code, parsed
            except (urllib.error.URLError, TimeoutError):
                if attempt == 3:
                    return 599, {}
                time.sleep(5 * (attempt + 1))
        return 599, {}


def problem(status: int, payload: dict) -> str:
    """Kurzer Fehlertext ohne den Wortlaut von Apple (er kann Adressen enthalten)."""
    if status == 0:
        return "Probelauf, nichts geändert"
    parts = []
    for error in (payload.get("errors") or [])[:3]:
        parts.append(" ".join(str(error.get(key, "")) for key in ("code", "title")).strip())
    return f"HTTP {status}" + (": " + "; ".join(parts) if parts else "")


def ok(status: int) -> bool:
    return status in (0, 200, 201, 204)


# --- Kontakt aus dem Impressum -------------------------------------------------------------------------------

def phone_e164(value: str) -> str:
    """„0711 123456“ → „+49 711 123456“; Nummern mit Ländervorwahl bleiben."""
    value = value.strip()
    digits = re.sub(r"[^\d+]", "", value)
    if digits.startswith("+"):
        return digits
    if digits.startswith("00"):
        return "+" + digits[2:]
    if digits.startswith("0"):
        return "+49" + digits[1:]
    return digits


def contact_from_imprint(page: str) -> dict[str, str]:
    """Vorname, Nachname, Telefon und E-Mail aus dem Impressum; fehlende Teile fehlen im Ergebnis."""
    result: dict[str, str] = {}
    mail = re.search(r'href="mailto:([^"?]+)', page)
    if mail:
        result["contactEmail"] = html.unescape(mail.group(1)).strip()
    phone = re.search(r'href="tel:([^"]+)', page)
    if phone:
        result["contactPhone"] = phone_e164(html.unescape(phone.group(1)))
    # „Verantwortlich …“: „Vorname Nachname, Anschrift wie oben“.
    paragraphs = re.findall(r"<h2[^>]*>(.*?)</h2>\s*<p[^>]*>(.*?)</p>", page, flags=re.S)
    for heading, text in paragraphs:
        if "erantwortlich" not in heading:
            continue
        name = html.unescape(re.sub(r"<[^>]+>", " ", text)).split(",")[0].split()
        if len(name) >= 2:
            result["contactFirstName"] = " ".join(name[:-1])
            result["contactLastName"] = name[-1]
    return result


# --- Schritte ------------------------------------------------------------------------------------------------

def ensure_beta_info(api: Client, app_id: str) -> None:
    status, payload = api.call("GET", f"/apps/{app_id}/betaAppLocalizations", {"limit": 50})
    if not ok(status):
        say(f"Beta-Informationen: nicht lesbar ({problem(status, payload)})")
        return
    wanted = {"description": DESCRIPTION, "feedbackEmail": FEEDBACK_EMAIL, "marketingUrl": MARKETING_URL,
              "privacyPolicyUrl": PRIVACY_URL}
    rows = payload.get("data", [])
    for row in rows:
        attributes = row.get("attributes", {})
        missing = {key: value for key, value in wanted.items() if not (attributes.get(key) or "").strip()}
        locale = attributes.get("locale")
        if not missing:
            say(f"Beta-Informationen ({locale}): vollständig")
            continue
        status, answer = api.call("PATCH", f"/betaAppLocalizations/{row['id']}", body={"data": {
            "type": "betaAppLocalizations", "id": row["id"], "attributes": missing}})
        say(f"Beta-Informationen ({locale}): {len(missing)} Felder ergänzt"
            if ok(status) else f"Beta-Informationen ({locale}): {problem(status, answer)}")
    if not any(row.get("attributes", {}).get("locale") == LOCALE for row in rows):
        status, answer = api.call("POST", "/betaAppLocalizations", body={"data": {
            "type": "betaAppLocalizations", "attributes": {"locale": LOCALE, **wanted},
            "relationships": {"app": {"data": {"type": "apps", "id": app_id}}}}})
        say(f"Beta-Informationen ({LOCALE}): angelegt" if ok(status)
            else f"Beta-Informationen ({LOCALE}): {problem(status, answer)}")


def ensure_review_detail(api: Client, app_id: str) -> None:
    status, payload = api.call("GET", f"/apps/{app_id}/betaAppReviewDetail")
    if not ok(status) or not payload.get("data"):
        say(f"Angaben für die Beta-Prüfung: nicht lesbar ({problem(status, payload)})")
        return
    row = payload["data"]
    attributes = row.get("attributes", {})
    contact = contact_from_imprint(IMPRINT.read_text(encoding="utf-8")) if IMPRINT.exists() else {}
    hide(*contact.values(), *(part for part in contact.get("contactFirstName", "").split()))
    hide(*(str(attributes.get(key) or "") for key in ("contactFirstName", "contactLastName", "contactPhone",
                                                       "contactEmail")))
    wanted: dict[str, object] = {**contact, "notes": REVIEW_NOTES}
    missing = {key: value for key, value in wanted.items() if not str(attributes.get(key) or "").strip()}
    if attributes.get("demoAccountRequired") is None:
        missing["demoAccountRequired"] = False
    absent = [key for key in ("contactFirstName", "contactLastName", "contactPhone", "contactEmail")
              if not str(attributes.get(key) or "").strip() and key not in contact]
    if absent:
        say(f"Angaben für die Beta-Prüfung: {len(absent)} Kontaktfelder fehlen und stehen nicht im Impressum")
    if not missing:
        say("Angaben für die Beta-Prüfung: vollständig")
        return
    status, answer = api.call("PATCH", f"/betaAppReviewDetails/{row['id']}", body={"data": {
        "type": "betaAppReviewDetails", "id": row["id"], "attributes": missing}})
    say(f"Angaben für die Beta-Prüfung: {len(missing)} Felder ergänzt" if ok(status)
        else f"Angaben für die Beta-Prüfung: {problem(status, answer)}")


def ensure_group(api: Client, app_id: str, name: str, *, existing_only: bool = False) -> dict | None:
    status, payload = api.call("GET", "/betaGroups", {"filter[app]": app_id, "filter[name]": name, "limit": 20})
    if not ok(status):
        say(f"Gruppe: nicht lesbar ({problem(status, payload)})")
        return None
    link_on = {"publicLinkEnabled": True, "publicLinkLimitEnabled": True, "publicLinkLimit": LINK_LIMIT}
    rows = [row for row in payload.get("data", []) if row.get("attributes", {}).get("name") == name]
    if rows:
        group = rows[0]
        attributes = group.get("attributes", {})
        if attributes.get("isInternalGroup"):
            say("Gruppe: Es gibt schon eine interne Gruppe mit diesem Namen; bitte anderen Namen wählen")
            return None
        if existing_only:
            say("Gruppe: vorhandene externe Gruppe bestätigt")
            return group
        changes = {key: value for key, value in {**link_on, "feedbackEnabled": True}.items()
                   if attributes.get(key) != value}
        if changes:
            status, answer = api.call("PATCH", f"/betaGroups/{group['id']}", body={"data": {
                "type": "betaGroups", "id": group["id"], "attributes": changes}})
            say("Gruppe: vorhanden, Link und Feedback eingeschaltet" if ok(status)
                else f"Gruppe: vorhanden, Link noch nicht einschaltbar ({problem(status, answer)})")
        else:
            say("Gruppe: vorhanden, Link und Feedback sind an")
        return group
    if existing_only:
        say("Gruppe: vorhandene externe Gruppe fehlt")
        return None
    relation = {"app": {"data": {"type": "apps", "id": app_id}}}
    base = {"name": name, "isInternalGroup": False, "feedbackEnabled": True}
    status, answer = api.call("POST", "/betaGroups", body={"data": {
        "type": "betaGroups", "attributes": {**base, **link_on}, "relationships": relation}})
    if status == 0:
        say("Gruppe: würde angelegt (Probelauf)")
        return None
    if ok(status):
        say("Gruppe: angelegt, öffentlicher Link an")
        return answer.get("data")
    first = problem(status, answer)
    status, answer = api.call("POST", "/betaGroups", body={"data": {
        "type": "betaGroups", "attributes": base, "relationships": relation}})
    if ok(status):
        say(f"Gruppe: angelegt, Link noch nicht einschaltbar ({first})")
        return answer.get("data")
    say(f"Gruppe: nicht angelegt ({problem(status, answer)})")
    return None


def enable_link(api: Client, group: dict) -> dict:
    """Stand der Gruppe neu lesen; ist der Link noch aus, noch einmal einschalten (geht erst mit einem Build)."""
    status, payload = api.call("GET", f"/betaGroups/{group['id']}")
    current = payload.get("data") if ok(status) and payload.get("data") else group
    if not current.get("attributes", {}).get("publicLinkEnabled"):
        status, answer = api.call("PATCH", f"/betaGroups/{group['id']}", body={"data": {
            "type": "betaGroups", "id": group["id"],
            "attributes": {"publicLinkEnabled": True, "publicLinkLimitEnabled": True,
                           "publicLinkLimit": LINK_LIMIT}}})
        if ok(status) and answer.get("data"):
            current = answer["data"]
        elif status != 0:
            say(f"Öffentlicher Link: nicht einschaltbar ({problem(status, answer)})")
    return current


def waits_for_earlier_build(text: str) -> bool:
    """Apple prüft je Version nur einen Build zur selben Zeit; der nächste muss warten, bis der frühere durch ist."""
    return "ANOTHER_BUILD_IN_REVIEW" in text


def report_upload_state(api: Client, app_id: str, number: str, version: str) -> None:
    status, payload = api.call("GET", f"/apps/{app_id}/buildUploads", {
        "filter[cfBundleVersion]": number, "filter[cfBundleShortVersionString]": version,
        "filter[platform]": "IOS", "fields[buildUploads]": "state", "limit": 20,
    })
    if not ok(status):
        say(f"Upload {version} ({number}): Status nicht lesbar (HTTP {status})")
        return
    details = [(row.get("attributes", {}).get("state") or {}) for row in payload.get("data", [])]
    states = sorted({detail.get("state") or "unbekannt" for detail in details})
    codes = sorted({code for detail in details for error in (detail.get("errors") or [])
                    if (code := error.get("code")) and re.fullmatch(r"[A-Z0-9_.-]+", code)})
    say(f"Upload {version} ({number}): {', '.join(states) or 'kein Datensatz sichtbar'}")
    if codes:
        say(f"App Store Connect meldet Upload-Fehlercodes: {', '.join(codes)}")


def find_build(api: Client, app_id: str, number: str, wait_minutes: int, version: str = "") -> dict | None:
    deadline = time.time() + wait_minutes * 60
    while True:
        params = {"filter[app]": app_id, "sort": "-uploadedDate", "limit": 20,
                  "fields[builds]": "version,uploadedDate,processingState,usesNonExemptEncryption,expired"}
        if number:
            params["filter[version]"] = number
        if version:
            params["filter[preReleaseVersion.version]"] = version
        if api.dry_run and number and version:
            params["filter[processingState]"] = "PROCESSING,FAILED,INVALID,VALID"
        status, payload = api.call("GET", "/builds", params)
        if not ok(status):
            say(f"Build: nicht lesbar ({problem(status, payload)})")
            return None
        rows = payload.get("data", [])
        valid = [row for row in rows if row["attributes"].get("processingState") == "VALID"
                 and not row["attributes"].get("expired")]
        if valid:
            return valid[0]
        states = sorted({row["attributes"].get("processingState") or "?" for row in rows})
        if time.time() >= deadline:
            say(f"Build {number or '(neuester)'}: nicht bereit (Zustände: {', '.join(states) or 'keiner gefunden'})")
            return None
        say(f"Build {number or '(neuester)'}: wird noch verarbeitet ({', '.join(states) or 'noch nicht sichtbar'})")
        time.sleep(60)


def release_build(api: Client, group: dict, build: dict, whats_new: str) -> str:
    """Build in die Gruppe, „Was testen“, Exportangabe, Einreichung. Ergebnis: Zustand der Beta-Prüfung."""
    build_id = build["id"]
    number = build["attributes"].get("version")
    if build["attributes"].get("usesNonExemptEncryption") is None:
        status, answer = api.call("PATCH", f"/builds/{build_id}", body={"data": {
            "type": "builds", "id": build_id, "attributes": {"usesNonExemptEncryption": False}}})
        say(f"Build {number}: Exportangabe gesetzt (keine eigene Verschlüsselung)" if ok(status)
            else f"Build {number}: Exportangabe nicht gesetzt ({problem(status, answer)})")
    status, answer = api.call("POST", f"/betaGroups/{group['id']}/relationships/builds",
                              body={"data": [{"type": "builds", "id": build_id}]})
    say(f"Build {number}: in der Gruppe" if ok(status) or status == 409
        else f"Build {number}: nicht in die Gruppe aufgenommen ({problem(status, answer)})")

    status, payload = api.call("GET", f"/builds/{build_id}/betaBuildLocalizations", {"limit": 50})
    rows = payload.get("data", []) if ok(status) else []
    for row in rows:
        if (row.get("attributes", {}).get("whatsNew") or "").strip():
            continue
        api.call("PATCH", f"/betaBuildLocalizations/{row['id']}", body={"data": {
            "type": "betaBuildLocalizations", "id": row["id"], "attributes": {"whatsNew": whats_new}}})
    if ok(status) and not any(row.get("attributes", {}).get("locale") == LOCALE for row in rows):
        api.call("POST", "/betaBuildLocalizations", body={"data": {
            "type": "betaBuildLocalizations", "attributes": {"locale": LOCALE, "whatsNew": whats_new},
            "relationships": {"build": {"data": {"type": "builds", "id": build_id}}}}})
    say(f"Build {number}: Text „Was testen“ steht")

    status, payload = api.call("GET", f"/builds/{build_id}/betaAppReviewSubmission")
    existing = payload.get("data") if ok(status) else None
    if existing:
        state = existing.get("attributes", {}).get("betaReviewState") or "?"
        say(f"Build {number}: schon eingereicht, Beta-Prüfung {state}")
        return state
    status, answer = api.call("POST", "/betaAppReviewSubmissions", body={"data": {
        "type": "betaAppReviewSubmissions",
        "relationships": {"build": {"data": {"type": "builds", "id": build_id}}}}})
    if status == 0:
        say(f"Build {number}: würde zur Beta-Prüfung eingereicht (Probelauf)")
        return "PROBELAUF"
    if ok(status):
        state = (answer.get("data") or {}).get("attributes", {}).get("betaReviewState") or "WAITING_FOR_REVIEW"
        say(f"Build {number}: zur Beta-Prüfung eingereicht ({state})")
        return state
    reason = problem(status, answer)
    if waits_for_earlier_build(reason):
        say(f"::notice::Build {number}: wartet. Apple prüft gerade einen früheren Build dieser Version; "
            "der geplante Lauf reicht ihn danach von selbst ein.")
        return "WARTET"
    say(f"Build {number}: Einreichung abgelehnt ({reason})")
    return "NICHT_EINGEREICHT"


def invite_testers(api: Client, app_id: str, group: dict, addresses: list[str]) -> dict[str, int]:
    counts = {"neu": 0, "zugeordnet": 0, "fehler": 0}
    for address in addresses:
        status, answer = api.call("POST", "/betaTesters", body={"data": {
            "type": "betaTesters", "attributes": {"email": address},
            "relationships": {"betaGroups": {"data": [{"type": "betaGroups", "id": group["id"]}]}}}})
        if status in (0, 201):
            counts["neu"] += 1
            continue
        first = problem(status, answer)
        status, found = api.call("GET", "/betaTesters", {"filter[email]": address, "limit": 5})
        rows = found.get("data", []) if ok(status) else []
        if rows:
            status, answer = api.call("POST", f"/betaGroups/{group['id']}/relationships/betaTesters",
                                      body={"data": [{"type": "betaTesters", "id": rows[0]["id"]}]})
            if ok(status) or status == 409:
                counts["zugeordnet"] += 1
                continue
            first = problem(status, answer)
        counts["fehler"] += 1
        say(f"Tester {counts['neu'] + counts['zugeordnet'] + counts['fehler']}: nicht eingeladen ({first})")
    return counts


def encrypt_link(link: str, key_b64: str) -> str | None:
    """Link mit dem öffentlichen Schlüssel verschlüsseln (RSA-OAEP), base64 in einer Zeile."""
    try:
        pem = base64.b64decode(key_b64, validate=True)
    except ValueError:
        return None
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / "link.pub"
        path.write_bytes(pem)
        result = subprocess.run(["openssl", "pkeyutl", "-encrypt", "-pubin", "-inkey", str(path),
                                 "-pkeyopt", "rsa_padding_mode:oaep"], input=link.encode(),
                                capture_output=True, check=False)
    return base64.b64encode(result.stdout).decode() if result.returncode == 0 and result.stdout else None


def addresses_from(text: str) -> list[str]:
    seen: list[str] = []
    for line in text.replace(",", "\n").replace(";", "\n").splitlines():
        value = line.strip()
        if re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value) and value.lower() not in (v.lower() for v in seen):
            seen.append(value)
    return seen


def main() -> int:
    env = os.environ
    dry_run = env.get("PF_DRY_RUN", "").strip().lower() == "true"
    addresses = addresses_from(env.get("TESTFLIGHT_TESTERS", ""))
    hide(*addresses)
    try:
        key_pem = private_key_pem(env["ASC_KEY_P8_BASE64"])
        api = Client(env["ASC_KEY_ID"].strip(), env["ASC_ISSUER_ID"].strip(), key_pem, dry_run)
    except (KeyError, ValueError):
        say("::error::ASC_KEY_ID, ASC_ISSUER_ID oder ASC_KEY_P8_BASE64 fehlen oder sind unlesbar.")
        return 1
    say("Probelauf: Es wird nur gelesen. Meldungen über Änderungen zeigen, was ein echter Lauf täte."
        if dry_run else "Externer TestFlight-Test wird eingerichtet.")
    if dry_run:
        global _prefix
        _prefix = "Probelauf · "

    bundle = env.get("PF_BUNDLE_ID", "").strip() or "de.korblo.app"
    status, payload = api.call("GET", "/apps", {"filter[bundleId]": bundle, "fields[apps]": "bundleId"})
    if not ok(status) or not payload.get("data"):
        say(f"::error::App {bundle} nicht gefunden ({problem(status, payload)}).")
        return 1
    app_id = payload["data"][0]["id"]

    pending_only = env.get("PF_EXTERNAL_PENDING_ONLY", "").strip().lower() == "true"
    ensure_beta_info(api, app_id)
    ensure_review_detail(api, app_id)
    group = ensure_group(api, app_id, env.get("PF_EXTERNAL_GROUP", "").strip() or "Freunde & Familie",
                         existing_only=pending_only)

    number = env.get("PF_EXTERNAL_BUILD", "").strip()
    version = env.get("PF_EXTERNAL_VERSION", "").strip()
    if dry_run and number and version:
        report_upload_state(api, app_id, number, version)
    wait_text = env.get("PF_EXTERNAL_WAIT_MINUTES", "").strip()
    wait_minutes = min(int(wait_text), 60) if wait_text.isdigit() else 0
    # Nachreichen (geplanter Lauf): der neueste verarbeitete Build, auch wenn er nie in der Gruppe ankam (Build
    # 1.0.1 (3) am 13.12.2026: Apple brauchte länger als die 60 Minuten des Jobs „external“). release_build legt
    # ihn in die Gruppe und reicht ihn ein; prüft Apple noch einen früheren Build derselben Version, meldet es
    # „wartet“, und der nächste Lauf versucht es wieder. Ein schon eingereichter Build bleibt, wie er ist.
    if pending_only:
        say("Nachreichen: neuester verarbeiteter Build, auch wenn er noch nicht in der Gruppe liegt.")
    build = None
    if not pending_only or group:
        build = find_build(api, app_id, number, wait_minutes, version)
    review = "NICHTS_OFFEN" if pending_only else "KEIN_BUILD"
    if pending_only and not build:
        say("Nachreichen: kein verarbeiteter Build, nichts zu tun.")
    if build:
        say(f"Build: {build['attributes'].get('version')} ist gültig")
    if build and group:
        review = release_build(api, group, build, env.get("PF_WHATS_NEW", "").strip() or WHATS_NEW)
        status, payload = api.call("GET", f"/betaGroups/{group['id']}/builds", {
            "fields[builds]": "version", "limit": 200})
        if ok(status):
            assigned = any(row["id"] == build["id"] for row in payload.get("data", []))
            say(f"Gruppenzuordnung bestätigt: {'ja' if assigned else 'noch nicht sichtbar'}")
        status, payload = api.call("GET", "/buildBetaDetails", {
            "filter[build]": build["id"], "fields[buildBetaDetails]": "externalBuildState", "limit": 1})
        if ok(status) and payload.get("data"):
            state = payload["data"][0].get("attributes", {}).get("externalBuildState")
            if state:
                say(f"Externe Verfügbarkeit laut Apple: {state}")
    elif build and dry_run:
        say(f"Build {build['attributes'].get('version')}: würde in die Gruppe kommen und eingereicht (Probelauf)")

    counts = {"neu": 0, "zugeordnet": 0, "fehler": 0}
    if pending_only:
        addresses = []
    elif group:
        counts = invite_testers(api, app_id, group, addresses)
        group = enable_link(api, group)
    elif dry_run:
        say(f"Tester: {len(addresses)} Adressen würden eingeladen (Probelauf)")

    link = (group or {}).get("attributes", {}).get("publicLink") or ""
    hide(link)
    say("Tester: unverändert (Nachreichen)" if pending_only else
        f"Tester: {len(addresses)} Adressen im Secret, {counts['neu']} neu eingeladen, "
        f"{counts['zugeordnet']} schon bekannt und zugeordnet, {counts['fehler']} mit Fehler")
    say(f"Öffentlicher Link: {'vorhanden' if link else 'noch keiner'}")
    key_b64 = env.get("PF_LINK_KEY_B64", "").strip()
    if link and key_b64:
        sealed = encrypt_link(link, key_b64)
        print(f"LINK_VERSCHLUESSELT={sealed}" if sealed else "Link: Verschlüsseln fehlgeschlagen (Schlüssel prüfen)")
    say(f"Beta-Prüfung: {review}")
    failed = counts["fehler"] > 0 or (not dry_run and (group is None or review in ("KEIN_BUILD", "NICHT_EINGEREICHT")))
    return 1 if failed else 0


def selftest() -> None:
    assert waits_for_earlier_build("HTTP 422: ENTITY_UNPROCESSABLE.ANOTHER_BUILD_IN_REVIEW Another build is in review.")
    assert not waits_for_earlier_build("HTTP 409: ENTITY_ERROR.RELATIONSHIP.INVALID")
    # Signatur: DER mit führender Null in r und kurzem s.
    r, s = (1 << 255) + 5, 77
    der_r = b"\x00" + r.to_bytes(32, "big")
    der_s = s.to_bytes(1, "big")
    der = b"\x30" + bytes([4 + len(der_r) + len(der_s)]) + b"\x02" + bytes([len(der_r)]) + der_r \
        + b"\x02" + bytes([len(der_s)]) + der_s
    raw = der_to_raw(der)
    assert len(raw) == 64 and int.from_bytes(raw[:32], "big") == r and int.from_bytes(raw[32:], "big") == s
    body = "QUJD" * 40
    clean = private_key_pem(f"-----BEGIN PRIVATE KEY-----\n{body[:64]}\n{body[64:]}\n-----END PRIVATE KEY-----\n")
    assert clean.count(b"\n") == 5 and clean.endswith(b"-----END PRIVATE KEY-----\n")
    assert private_key_pem(f"-----BEGIN PRIVATE KEY----- {body} -----END PRIVATE KEY-----") == clean
    assert private_key_pem(base64.b64encode(clean).decode()) == clean
    assert private_key_pem(base64.b64encode(base64.b64decode(body)).decode()) == clean
    assert phone_e164("0711 1234567") == "+497111234567"
    assert phone_e164("+49 711 1234567") == "+497111234567"
    assert phone_e164("0049 711/1234567") == "+497111234567"
    page = ('<h2>Angaben</h2><p>Laden – Erika Maria Muster<br>Weg 1</p><h2>Kontakt</h2><p>E-Mail: '
            '<a href="mailto:post@example.org">post@example.org</a><br>Telefon: <a href="tel:+4930123456">030 123456</a>'
            '</p><h2>Verantwortlich für den Inhalt</h2><p>Erika Muster, Anschrift wie oben</p>')
    assert contact_from_imprint(page) == {"contactEmail": "post@example.org", "contactPhone": "+4930123456",
                                          "contactFirstName": "Erika", "contactLastName": "Muster"}
    assert contact_from_imprint("<p>nichts</p>") == {}
    assert addresses_from("a@example.org\n\n A@example.org \nkein\nb@example.org; c@example.org") == [
        "a@example.org", "b@example.org", "c@example.org"]
    hide("geheim@example.org", "Erika")
    text = mask("Fehler für geheim@example.org und x@y.de, Erika, +49 30 123456, https://testflight.apple.com/join/AbC")
    assert "example" not in text and "Erika" not in text and "123456" not in text and "join" not in text, text
    assert problem(409, {"errors": [{"code": "ENTITY_ERROR", "title": "Schon da", "detail": "a@b.de existiert"}]}) \
        == "HTTP 409: ENTITY_ERROR Schon da"
    assert problem(0, {}) == "Probelauf, nichts geändert"
    print("selftest ok")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        selftest()
        sys.exit(0)
    try:
        sys.exit(main())
    except Exception as error:  # nie den Wortlaut ausgeben: Er kann Adressen enthalten (auch kodiert in URLs)
        frame = traceback.extract_tb(error.__traceback__)[-1]
        say(f"::error::Abbruch: {type(error).__name__} in {frame.name}, Zeile {frame.lineno}")
        sys.exit(1)
