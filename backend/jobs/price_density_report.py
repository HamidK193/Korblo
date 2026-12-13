"""Preisdichte je zweistelligem Postleitzahl-Gebiet (Marketing A1, docs/MARKETING.md Abschnitt 6).

Nur lesen: zählt die öffentlichen Preisbeobachtungen (is_public, Deutschland) der letzten 14 Tage je
PLZ-Gebiet, die Ketten mit mindestens einem Preis und die Basics-Typen mit frischem Preis. Ein Preis gehört
zum Gebiet seiner Filiale (stores.postcode). Fehlt der Filiale die Postleitzahl, gilt die der nächsten
Filiale mit Postleitzahl im Umkreis von 5 km. Preise ohne Filiale und Ort (kettenweit, vor allem Prospekt-
angebote) gelten in den Apps an jeder Filiale der Kette und zählen deshalb in jedem Gebiet, in dem die Kette
Filialen hat. Keine personenbezogenen Daten: nur Summen je Gebiet.

Aufruf: python price_density_report.py [--days 14] [--out ../../docs/marketing/preisdichte.md]
Braucht SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY (Tabelle price_observations ist nicht öffentlich lesbar);
Workflow .github/workflows/price-density-report.yml.
"""

from __future__ import annotations

import argparse
import json
import math
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path

PAGE = 1000
NEAREST_KM = 5.0
# „Fast leer“: weniger Basics gesamt (mit Filiale + kettenweit) als das.
NEARLY_EMPTY_BASICS = 10
ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUT = ROOT / "docs" / "marketing" / "preisdichte.md"


@dataclass
class Area:
    prices: int = 0                    # Preise mit Filiale im Gebiet
    chain_prices: int = 0              # kettenweite Preise der Ketten mit Filialen im Gebiet
    chains: set[str] = field(default_factory=set)          # Ketten mit mindestens einem Preis (beides)
    basics: set[str] = field(default_factory=set)          # Basics aus Preisen mit Filiale
    total_basics: set[str] = field(default_factory=set)    # Basics gesamt (mit Filiale + kettenweit)
    stores: int = 0
    store_chains: set[str] = field(default_factory=set)    # Ketten mit Filialen im Gebiet


def _km(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat = math.radians((a[0] + b[0]) / 2)
    dx = (a[1] - b[1]) * 111.32 * math.cos(lat)
    dy = (a[0] - b[0]) * 110.57
    return math.hypot(dx, dy)


def _area_of(postcode: str | None) -> str | None:
    code = (postcode or "").strip()
    return code[:2] if len(code) == 5 and code.isdigit() else None


def store_areas(stores: list[dict]) -> dict[str, str]:
    """Filiale → zweistelliges Gebiet; ohne Postleitzahl die der nächsten Filiale bis 5 km."""
    areas: dict[str, str] = {}
    grid: dict[tuple[int, int], list[tuple[tuple[float, float], str]]] = defaultdict(list)
    for store in stores:
        area = _area_of(store.get("postcode"))
        if not area:
            continue
        areas[store["id"]] = area
        if store.get("latitude") is not None and store.get("longitude") is not None:
            point = (store["latitude"], store["longitude"])
            grid[(int(point[0] * 10), int(point[1] * 10))].append((point, area))
    for store in stores:
        if store["id"] in areas or store.get("latitude") is None or store.get("longitude") is None:
            continue
        point = (store["latitude"], store["longitude"])
        cell = (int(point[0] * 10), int(point[1] * 10))
        best: tuple[float, str] | None = None
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                for other, area in grid.get((cell[0] + dy, cell[1] + dx), []):
                    distance = _km(point, other)
                    if distance <= NEAREST_KM and (best is None or distance < best[0]):
                        best = (distance, area)
        if best:
            areas[store["id"]] = best[1]
    return areas


def is_chain_wide(row: dict) -> bool:
    """Preis ohne Filiale und ohne Ort: gilt in den Apps an jeder Filiale der Kette (Prospektpreise)."""
    return (bool(row.get("retailer_id")) and not row.get("store_id") and not row.get("location_source_ref")
            and not row.get("region"))


def build_report(observations: list[dict], stores: list[dict], basic_type_of: dict[str, str]) -> dict:
    areas_by_store = store_areas(stores)
    areas: dict[str, Area] = defaultdict(Area)
    for store in stores:
        area = areas_by_store.get(store["id"])
        if area:
            areas[area].stores += 1
            if store.get("retailer_id"):
                areas[area].store_chains.add(store["retailer_id"])
    national = Area()
    unknown = Area()
    chain_wide: dict[str, Area] = defaultdict(Area)
    for row in observations:
        basic = basic_type_of.get(row.get("product_id") or "")
        chain = row.get("retailer_id")
        if is_chain_wide(row):
            targets = [national] + ([chain_wide[chain]] if chain else [])
        elif row.get("store_id") and row["store_id"] in areas_by_store:
            targets = [areas[areas_by_store[row["store_id"]]]]
        else:
            targets = [unknown]
        for target in targets:
            target.prices += 1
            if chain:
                target.chains.add(chain)
            if basic:
                target.basics.add(basic)
                target.total_basics.add(basic)
    for area in areas.values():
        for chain in area.store_chains:
            prices = chain_wide.get(chain)
            if prices:
                area.chain_prices += prices.prices
                area.chains.add(chain)
                area.total_basics |= prices.basics
    return {"areas": dict(areas), "national": national, "unknown": unknown, "chain_wide": dict(chain_wide)}


def _chains(count: int) -> str:
    return "1 Kette" if count == 1 else f"{count} Ketten"


def render(report: dict, *, days: int, total_basics: int, generated: datetime,
           basic_names: dict[str, str] | None = None) -> str:
    areas: dict[str, Area] = report["areas"]
    national: Area = report["national"]
    unknown: Area = report["unknown"]
    ordered = sorted(areas.items(), key=lambda item: (-len(item[1].total_basics), -(item[1].prices + item[1].chain_prices),
                                                      -item[1].prices, item[0]))
    with_store = [code for code, area in areas.items() if area.prices]
    nearly_empty = [code for code, area in ordered if len(area.total_basics) < NEARLY_EMPTY_BASICS]
    no_price = [code for code, area in ordered if area.prices + area.chain_prices == 0]
    total = sum(area.prices for area in areas.values())
    covered = set(national.basics) | {b for area in areas.values() for b in area.basics} | unknown.basics
    lines = [
        "# Preisdichte je Postleitzahl-Gebiet",
        "",
        f"Stand: {generated:%d.%m.%Y %H:%M} UTC. Öffentliche Preisbeobachtungen der letzten {days} Tage, je",
        "zweistelligem PLZ-Gebiet. Erzeugt mit `backend/jobs/price_density_report.py` (Workflow",
        "„Price density report“); nur Summen, keine personenbezogenen Daten. Preise sind Beobachtungen, keine",
        "garantierten Marktpreise.",
        "",
        "„Mit Filiale“: Preis an einer bestimmten Filiale im Gebiet. „Kettenweit“: Preis ohne Filiale (vor allem",
        "Prospektangebote), der in den Apps an jeder Filiale der Kette gilt; er zählt in jedem Gebiet, in dem die",
        "Kette Filialen hat (Filialen aus unserer Datenbank). „Basics gesamt“ ist die Zahl, die Nutzer im Gebiet sehen.",
        "",
        "## Zusammenfassung",
        "",
        f"- {total} Preise mit Filiale in {len(with_store)} von {len(areas)} Gebieten; dazu {national.prices} "
        f"kettenweite Preise von {_chains(len(national.chains))} mit {len(national.basics)} von {total_basics} Basics"
        + (f"; {unknown.prices} Preise ohne zuordenbares Gebiet (Orte ohne Postleitzahl, Läden ohne Kette)" if unknown.prices else "") + ".",
        f"- Basics mit frischem Preis irgendwo in Deutschland: {len(covered)} von {total_basics}.",
        f"- Fast leer (weniger als {NEARLY_EMPTY_BASICS} Basics gesamt): {len(nearly_empty)} von {len(areas)} Gebieten, "
        f"davon {len(no_price)} ganz ohne Preis.",
        "- Die zehn besten Gebiete (nach Basics gesamt, dann Preisen):",
        "",
    ]
    for rank, (code, area) in enumerate(ordered[:10], start=1):
        lines.append(f"  {rank}. **{code}xxx**: {len(area.total_basics)} von {total_basics} Basics, "
                     f"{area.prices} {'Preis' if area.prices == 1 else 'Preise'} mit Filiale + {area.chain_prices} kettenweit, {_chains(len(area.chains))}")
    if basic_names:
        missing = sorted(basic_names[b] for b in basic_names if b not in covered)
        lines += ["", f"Basics ohne frischen Preis ({len(missing)}): " + (", ".join(missing) if missing else "keine") + "."]
    lines += [
        "",
        "## Alle Gebiete",
        "",
        f"Sortiert nach Basics gesamt. „Basics“: wie viele der {total_basics} Basics-Typen dort einen Preis aus den",
        f"letzten {days} Tagen haben. „Filialen“: Filialen der Standardketten im Gebiet (aus OpenStreetMap).",
        "",
        "| PLZ-Gebiet | Preise mit Filiale | Preise kettenweit | Ketten mit Preis | Basics mit Filiale | Basics gesamt | Filialen |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for code, area in ordered:
        lines.append(f"| {code}xxx | {area.prices} | {area.chain_prices} | {len(area.chains)} | {len(area.basics)} | "
                     f"{len(area.total_basics)} | {area.stores} |")
    lines += ["", "## Kettenweite Preise je Kette", "", "| Kette | Preise | Basics |", "|---|---:|---:|"]
    for chain, area in sorted(report["chain_wide"].items(), key=lambda item: -item[1].prices):
        lines.append(f"| {chain} | {area.prices} | {len(area.basics)} |")
    return "\n".join(lines) + "\n"


def _fetch(client, table: str, columns: str, apply=lambda query: query) -> list[dict]:
    rows: list[dict] = []
    offset = 0
    while True:
        query = apply(client.table(table).select(columns)).order("id")
        page = query.range(offset, offset + PAGE - 1).execute().data or []
        rows.extend(page)
        if len(page) < PAGE:
            return rows
        offset += PAGE


def main() -> None:
    from agent_common import load_dotenv, require_client
    from product_types import product_types

    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--days", type=int, default=14)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()
    load_dotenv()
    client = require_client()
    now = datetime.now(timezone.utc)
    since = (now - timedelta(days=args.days)).isoformat()
    observations = _fetch(
        client, "price_observations", "id,store_id,retailer_id,product_id,region,location_source_ref",
        lambda q: q.eq("is_public", True).eq("country_code", "DE").gte("observed_at", since).lte("observed_at", now.isoformat()))
    stores = _fetch(client, "stores", "id,retailer_id,postcode,latitude,longitude", lambda q: q.eq("is_active", True))
    products = _fetch(client, "products", "id,basic_type", lambda q: q.not_.is_("basic_type", "null"))
    basic_type_of = {row["id"]: row["basic_type"] for row in products}
    types = product_types()
    basic_type_of.update({kind.id: kind.id for kind in types})
    report = build_report(observations, stores, basic_type_of)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(render(report, days=args.days, total_basics=len(types), generated=now,
                                    basic_names={kind.id: kind.name for kind in types}), encoding="utf-8")
    print(json.dumps({
        "observations": len(observations), "stores": len(stores), "areas": len(report["areas"]),
        "national": report["national"].prices,
        "basics_covered": len(set(report["national"].basics) | {b for a in report["areas"].values() for b in a.basics}
                              | report["unknown"].basics), "unknown": report["unknown"].prices, "out": str(args.out),
    }, indent=2))


if __name__ == "__main__":
    main()
