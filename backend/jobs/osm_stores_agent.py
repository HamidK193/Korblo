"""Weekly agent: supermarket, drugstore and organic chains from OpenStreetMap.

Loads known supermarket, drugstore and organic chains per state via Overpass
and upserts address, coordinates and opening hours into `stores`. Data is
© OpenStreetMap contributors under ODbL 1.0; attribution must stay visible.

Public Overpass servers are often "at capacity", so the agent is built to catch up:
- It runs daily but only fetches states whose newest store is older than
  OSM_REFRESH_DAYS. A state a busy server dropped is retried the next day.
- A state is written only if its result is plausible (not empty, not far below the
  active stores already known). Overpass can answer with an empty or cut-off list
  instead of an error; such a result would otherwise deactivate real branches.
- Branches that vanished from OSM are deactivated per state, right after that
  state was refreshed, so one failing state does not block the others.
"""
from __future__ import annotations

import json
import os
import re
import time
import unicodedata
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import urlsplit

import requests

from agent_common import USER_AGENT, Deadline, finish_update_run, is_dry_run, load_dotenv, require_client, start_update_run

SOURCE = "OpenStreetMap"
LICENSE = "ODbL 1.0 – © OpenStreetMap contributors"
# Public Overpass instances, tried in turn; the first is the main one. The VK Maps
# instance answered reliably in December 2026; overpass.kumi.systems hung until timeout.
OVERPASS_URLS = [url.strip() for url in os.getenv(
    "OVERPASS_URL", "https://overpass-api.de/api/interpreter,https://maps.mail.ru/osm/tools/overpass/api/interpreter",
).split(",") if url.strip()]
FETCH_ATTEMPTS = 4
# Wall-clock budget so retries end the run cleanly before the workflow timeout.
MAX_SECONDS = float(os.getenv("OSM_MAX_SECONDS", "5400"))
RETRY_ROUNDS = int(os.getenv("OSM_RETRY_ROUNDS", "2"))
STATE_PAUSE_SECONDS = float(os.getenv("OVERPASS_PAUSE_SECONDS", "10"))
# A state is fetched again once its last complete refresh is this old (0 = always).
REFRESH_DAYS = float(os.getenv("OSM_REFRESH_DAYS", "6"))
# A state that still fails when its data is this old makes the run fail (exit 1).
ALERT_DAYS = float(os.getenv("OSM_ALERT_DAYS", "9"))
# A result below this share of the active stores already known is not trusted.
MIN_SHARE = float(os.getenv("OSM_MIN_SHARE", "0.8"))
MIN_KNOWN_STORES = 50  # below that, small states may vary a lot; only empty results are rejected

STATES = {
    "DE-BW": "Baden-Württemberg", "DE-BY": "Bayern", "DE-BE": "Berlin", "DE-BB": "Brandenburg",
    "DE-HB": "Bremen", "DE-HH": "Hamburg", "DE-HE": "Hessen", "DE-MV": "Mecklenburg-Vorpommern",
    "DE-NI": "Niedersachsen", "DE-NW": "Nordrhein-Westfalen", "DE-RP": "Rheinland-Pfalz",
    "DE-SL": "Saarland", "DE-SN": "Sachsen", "DE-ST": "Sachsen-Anhalt",
    "DE-SH": "Schleswig-Holstein", "DE-TH": "Thüringen",
}

# id -> (display name, normalized_name, normalized OSM brand values)
RETAILERS = {
    "aldi_sued": ("Aldi Süd", "aldi sued", {"aldi sued", "aldi sud"}),
    "aldi_nord": ("Aldi Nord", "aldi nord", {"aldi nord"}),
    "lidl": ("Lidl", "lidl", {"lidl"}),
    "rewe": ("Rewe", "rewe", {"rewe", "rewe city", "rewe center", "rewe to go"}),
    "edeka": ("Edeka", "edeka", {"edeka", "e center", "edeka center", "e aktiv markt", "edeka xpress"}),
    "kaufland": ("Kaufland", "kaufland", {"kaufland"}),
    "penny": ("Penny", "penny", {"penny"}),
    # Plain "Netto" in Germany is almost always Netto Marken-Discount; the
    # Danish chain is identified via its Wikidata ID below.
    "netto_md": ("Netto Marken-Discount", "netto marken-discount", {"netto marken discount", "netto"}),
    "netto_dansk": ("Netto (Stavenhagen)", "netto stavenhagen", set()),
    "norma": ("Norma", "norma", {"norma"}),
    "globus": ("Globus", "globus", {"globus"}),
    "marktkauf": ("Marktkauf", "marktkauf", {"marktkauf"}),
    "nahkauf": ("nahkauf", "nahkauf", {"nahkauf"}),
    "tegut": ("tegut", "tegut", {"tegut", "tegut teo"}),
    "famila": ("famila", "famila", {"famila"}),
    "hit": ("HIT", "hit", {"hit"}),
    "dm": ("dm-drogerie markt", "dm drogerie markt", {"dm", "dm drogerie markt", "dm drogeriemarkt"}),
    "rossmann": ("Rossmann", "rossmann", {"rossmann", "rossmann drogeriemarkt"}),
    "mueller": ("Müller", "mueller", {"mueller", "mueller drogeriemarkt", "mueller drogerie"}),
    "budni": ("Budni", "budni", {"budni", "budnikowsky"}),
    "denns": ("denn's Biomarkt", "denns biomarkt", {"denns", "denns biomarkt", "denn s biomarkt"}),
    "alnatura": ("Alnatura", "alnatura", {"alnatura", "alnatura super natur markt"}),
    "bio_company": ("BIO COMPANY", "bio company", {"bio company"}),
    "basic": ("basic", "basic", {"basic", "basic bio", "basic biomarkt", "basic bio supermarkt"}),
}
WIKIDATA_RETAILERS = {
    "Q41171672": "aldi_sued", "Q41171373": "aldi_nord", "Q151954": "lidl",
    "Q879858": "netto_md", "Q552652": "netto_dansk",
}


def normalize(value: str) -> str:
    value = value.lower().replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss")
    value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", value).strip()


BRAND_INDEX = {alias: retailer_id for retailer_id, (_, _, aliases) in RETAILERS.items() for alias in aliases}


def detect_retailer(tags: dict[str, str]) -> str | None:
    wikidata = tags.get("brand:wikidata")
    if wikidata in WIKIDATA_RETAILERS:
        return WIKIDATA_RETAILERS[wikidata]
    if tags.get("brand"):
        return BRAND_INDEX.get(normalize(tags["brand"]))
    # Without a brand tag, only trust names that start with a known chain.
    name = normalize(tags.get("name", ""))
    for alias in sorted(BRAND_INDEX, key=len, reverse=True):
        # Ambiguous names also belong to unrelated bakeries, butchers, etc.
        # Müller and basic therefore require an explicit, recognized brand tag.
        if BRAND_INDEX[alias] in {"mueller", "basic"}:
            continue
        if name == alias or name.startswith(alias + " "):
            return BRAND_INDEX[alias]
    return None


def store_row(element: dict[str, Any], state: str, seen_at: str) -> dict[str, Any] | None:
    tags = element.get("tags") or {}
    retailer_id = detect_retailer(tags)
    lat = element.get("lat", (element.get("center") or {}).get("lat"))
    lon = element.get("lon", (element.get("center") or {}).get("lon"))
    if not retailer_id or not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
        return None
    source_ref = f"{element['type']}/{element['id']}"
    street = " ".join(filter(None, [tags.get("addr:street"), tags.get("addr:housenumber")])) or None
    return {
        "id": str(uuid.uuid5(uuid.NAMESPACE_URL, f"https://www.openstreetmap.org/{source_ref}")),
        "retailer_id": retailer_id,
        "name": tags.get("name") or RETAILERS[retailer_id][0],
        "street": street,
        "postcode": tags.get("addr:postcode"),
        "city": tags.get("addr:city"),
        "state": state,
        "latitude": lat,
        "longitude": lon,
        "opening_hours": tags.get("opening_hours"),
        "source": SOURCE,
        "source_ref": source_ref,
        "source_license": LICENSE,
        "is_active": True,
        "last_seen_at": seen_at,
        "updated_at": seen_at,
    }


def overpass_query(iso_code: str) -> str:
    return f"""
[out:json][timeout:600];
area["ISO3166-2"="{iso_code}"]["admin_level"="4"]->.state;
nwr["shop"~"^(supermarket|discount_supermarket|chemist|organic)$"](area.state);
out center tags;
"""


def log(message: str) -> None:
    print(f"[{datetime.now(UTC):%H:%M:%S}] {message}", flush=True)


def fetch_state(session: requests.Session, iso_code: str, first_mirror: int = 0) -> list[dict[str, Any]]:
    """One state from Overpass. Busy servers (429/5xx), "runtime error" remarks
    (timeout, out of memory) and network errors move on to the next mirror,
    with growing pauses in between."""
    last_problem = "unavailable"
    for attempt in range(FETCH_ATTEMPTS):
        url = OVERPASS_URLS[(first_mirror + attempt) % len(OVERPASS_URLS)]
        try:
            response = session.post(url, data={"data": overpass_query(iso_code)}, timeout=(15, 700))
            if response.status_code in {429, 502, 503, 504}:
                last_problem = f"http {response.status_code}"
            else:
                response.raise_for_status()
                payload = response.json()
                remark = payload.get("remark") or ""
                if not remark.lower().startswith("runtime error"):
                    return payload.get("elements", [])
                last_problem = remark[:120]
        except (requests.ConnectionError, requests.Timeout, ValueError) as error:
            last_problem = type(error).__name__
        log(f"{iso_code}: {urlsplit(url).hostname} -> {last_problem}")
        if attempt + 1 < FETCH_ATTEMPTS:
            time.sleep(30 * (attempt + 1))
    raise ValueError(f"Overpass failed for {iso_code}: {last_problem}")


def retailer_rows() -> list[dict[str, str]]:
    return [{"id": rid, "name": name, "normalized_name": norm} for rid, (name, norm, _) in RETAILERS.items()]


def parse_time(value: Any) -> datetime | None:
    if not isinstance(value, str):
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)


def is_due(last_refresh: datetime | None, now: datetime, max_age_days: float) -> bool:
    return last_refresh is None or now - last_refresh >= timedelta(days=max_age_days)


def last_refresh(client, state: str) -> datetime | None:
    """Newest last_seen_at of the state's OSM stores, i.e. its last complete refresh."""
    rows = (client.table("stores").select("last_seen_at").eq("source", SOURCE).eq("state", state)
            .order("last_seen_at", desc=True).limit(1).execute().data)
    return parse_time(rows[0].get("last_seen_at")) if rows else None


def active_store_count(client, state: str) -> int:
    response = (client.table("stores").select("id", count="exact", head=True).eq("source", SOURCE)
                .eq("state", state).eq("is_active", True).execute())
    return response.count or 0


def implausible(found: int, known_active: int) -> str | None:
    """Why a result is not trusted, or None if it looks complete."""
    if found == 0:
        return "empty result"
    if known_active >= MIN_KNOWN_STORES and found < MIN_SHARE * known_active:
        return f"only {found} of {known_active} known active stores"
    return None


def refresh_state(client, session: requests.Session, iso_code: str, state: str, started: str,
                  first_mirror: int = 0) -> dict[str, Any]:
    """Fetches one state and, if the result is plausible, upserts it and deactivates
    the state's branches that are no longer in OSM. Raises ValueError otherwise,
    leaving the stored state untouched so a later run can retry it."""
    began = time.monotonic()
    elements = fetch_state(session, iso_code, first_mirror)
    rows = {row["id"]: row for e in elements if (row := store_row(e, state, started))}
    known_active = active_store_count(client, state) if client else 0
    if reason := implausible(len(rows), known_active):
        raise ValueError(f"Implausible result for {iso_code}: {reason}")
    result = {"elements": len(elements), "stores": len(rows), "known_active": known_active, "deactivated": 0}
    if client:
        batch = list(rows.values())
        for offset in range(0, len(batch), 500):
            client.table("stores").upsert(batch[offset:offset + 500]).execute()
        closed = (client.table("stores").update({"is_active": False}).eq("source", SOURCE).eq("state", state)
                  .eq("is_active", True).lt("last_seen_at", started).execute().data)
        result["deactivated"] = len(closed)
    result["seconds"] = round(time.monotonic() - began)
    log(f"{iso_code}: {len(rows)} stores ({known_active} known active), "
        f"{result['deactivated']} deactivated, {result['seconds']} s")
    return result


def main() -> None:
    load_dotenv()
    dry_run = is_dry_run()
    client = require_client()
    now = datetime.now(UTC)
    started = now.isoformat()
    only = {code.strip() for code in os.getenv("OSM_STATES", "").split(",") if code.strip()}
    selected = {code: name for code, name in STATES.items() if not only or code in only}
    # Explicitly named states are always fetched; otherwise only those due for a refresh.
    refresh_days = 0 if only else REFRESH_DAYS
    last_seen = {code: last_refresh(client, name) for code, name in selected.items()} if client else {}
    pending = [(code, name) for code, name in selected.items() if is_due(last_seen.get(code), now, refresh_days)]
    if not pending:
        log(f"Nothing due: every state was refreshed within the last {REFRESH_DAYS:g} days.")
        return
    log(f"Due: {', '.join(code for code, _ in pending)}")
    report: dict[str, Any] = {"status": "failed", "dry_run": dry_run, "due": [code for code, _ in pending],
                              "states": {}, "errors": [], "imported": 0, "deactivated": 0}
    errors: dict[str, str] = {}
    run_id = start_update_run(client, SOURCE) if client else None
    try:
        if client:
            client.table("retailers").upsert(retailer_rows()).execute()
        with requests.Session() as session:
            session.headers.update({"User-Agent": USER_AGENT, "Accept": "application/json"})
            deadline = Deadline(MAX_SECONDS)
            for round_number in range(RETRY_ROUNDS + 1):
                failed: list[tuple[str, str]] = []
                for index, (iso_code, state) in enumerate(pending):
                    if deadline.expired():
                        failed.append((iso_code, state))
                        errors[iso_code] = "time budget used up"
                        continue
                    if index or round_number:
                        time.sleep(STATE_PAUSE_SECONDS)
                    try:
                        # Each round starts at another mirror.
                        report["states"][iso_code] = refresh_state(client, session, iso_code, state, started,
                                                                   first_mirror=round_number)
                        errors.pop(iso_code, None)
                    except (requests.RequestException, ValueError) as error:
                        failed.append((iso_code, state))
                        errors[iso_code] = str(error)[:200]
                        log(f"{iso_code}: not refreshed ({errors[iso_code]})")
                pending = failed
                if not pending or deadline.expired():
                    break
                time.sleep(STATE_PAUSE_SECONDS * 6)  # let Overpass recover before the next round
        report["errors"] = [{"state": code, "detail": detail} for code, detail in errors.items()]
        report["imported"] = sum(state["stores"] for state in report["states"].values())
        report["deactivated"] = sum(state["deactivated"] for state in report["states"].values())
        report["status"] = "failed" if not report["states"] else "partial" if errors else "succeeded"
    except Exception as error:
        report["error_type"] = type(error).__name__
        raise
    finally:
        if client and run_id:
            finish_update_run(client, run_id, status=report["status"], report=report)
        print(json.dumps(report, ensure_ascii=False, indent=2))
    if not errors:
        return
    overdue = sorted(code for code in errors if is_due(last_seen.get(code), now, ALERT_DAYS))
    if overdue:
        print(f"::error::OSM stores older than {ALERT_DAYS:g} days and still not refreshed: {', '.join(overdue)}")
        raise SystemExit(1)
    print(f"::warning::OSM: {', '.join(sorted(errors))} not refreshed; the next daily run retries them.")


if __name__ == "__main__":
    main()
