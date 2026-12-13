"""Preisdichte je zweistelligem Postleitzahl-Gebiet (Marketing A1, docs/MARKETING.md Abschnitt 6).

Nur lesen: zählt die öffentlichen Preisbeobachtungen (is_public, Deutschland) der letzten 14 Tage je
PLZ-Gebiet, die Ketten mit mindestens einem Preis und die Basics-Typen mit frischem Preis. Ein Preis gehört
zum Gebiet seiner Filiale (stores.postcode). Fehlt der Filiale die Postleitzahl, gilt die der nächsten
Filiale mit Postleitzahl im Umkreis von 5 km. Preise ohne Filiale (bundesweite Prospektangebote) stehen in
einer eigenen Zeile und zählen für kein Gebiet. Keine personenbezogenen Daten: nur Summen je Gebiet.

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
# „Fast leer“: weniger Preise als das in 14 Tagen.
NEARLY_EMPTY = 20
ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUT = ROOT / "docs" / "marketing" / "preisdichte.md"


@dataclass
class Area:
    prices: int = 0
    chains: set[str] = field(default_factory=set)
    basics: set[str] = field(default_factory=set)
    stores: int = 0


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


def build_report(observations: list[dict], stores: list[dict], basic_type_of: dict[str, str]) -> dict:
    areas_by_store = store_areas(stores)
    areas: dict[str, Area] = defaultdict(Area)
    for area in areas_by_store.values():
        areas[area].stores += 1
    national = Area()
    unknown = Area()
    for row in observations:
        store_id = row.get("store_id")
        if not store_id:
            target = national
        else:
            area = areas_by_store.get(store_id)
            target = areas[area] if area else unknown
        target.prices += 1
        if row.get("retailer_id"):
            target.chains.add(row["retailer_id"])
        basic = basic_type_of.get(row.get("product_id") or "")
        if basic:
            target.basics.add(basic)
    return {"areas": dict(areas), "national": national, "unknown": unknown}


def render(report: dict, *, days: int, total_basics: int, generated: datetime) -> str:
    areas: dict[str, Area] = report["areas"]
    ordered = sorted(areas.items(), key=lambda item: (-item[1].prices, -len(item[1].chains), item[0]))
    priced = [item for item in ordered if item[1].prices]
    nearly_empty = [code for code, area in ordered if area.prices < NEARLY_EMPTY]
    empty = [code for code, area in ordered if area.prices == 0]
    total = sum(area.prices for area in areas.values())
    lines = [
        "# Preisdichte je Postleitzahl-Gebiet",
        "",
        f"Stand: {generated:%d.%m.%Y %H:%M} UTC. Öffentliche Preisbeobachtungen der letzten {days} Tage, je",
        "zweistelligem PLZ-Gebiet. Erzeugt mit `backend/jobs/price_density_report.py` (Workflow",
        "„Price density report“); nur Summen, keine personenbezogenen Daten. Preise sind Beobachtungen, keine",
        "garantierten Marktpreise.",
        "",
        "## Zusammenfassung",
        "",
        f"- {total} Preise mit Filiale in {len(priced)} von {len(areas)} Gebieten; dazu "
        f"{report['national'].prices} Prospektpreise ohne Filiale von {len(report['national'].chains)} Ketten mit "
        f"{len(report['national'].basics)} von {total_basics} Basics (bundesweit, keinem Gebiet zugeordnet)"
        + (f" und {report['unknown'].prices} Preise an Filialen ohne bekannte Postleitzahl" if report["unknown"].prices else "")
        + ".",
        f"- Fast leer (weniger als {NEARLY_EMPTY} Preise): {len(nearly_empty)} von {len(areas)} Gebieten, "
        f"davon {len(empty)} ganz ohne Preis.",
        "- Die zehn besten Gebiete:",
        "",
    ]
    for rank, (code, area) in enumerate(priced[:10], start=1):
        chains = "1 Kette" if len(area.chains) == 1 else f"{len(area.chains)} Ketten"
        lines.append(f"  {rank}. **{code}xxx**: {area.prices} Preise, {chains}, "
                     f"{len(area.basics)} von {total_basics} Basics")
    if not priced:
        lines.append("  (keine)")
    lines += [
        "",
        "## Alle Gebiete",
        "",
        f"Sortiert nach Preisen. „Basics“: wie viele der {total_basics} Basics-Typen dort einen Preis aus den letzten",
        f"{days} Tagen haben. „Filialen“: Filialen der Standardketten im Gebiet (aus OpenStreetMap).",
        "",
        "| PLZ-Gebiet | Preise | Ketten mit Preis | Basics mit Preis | Filialen |",
        "|---|---:|---:|---:|---:|",
    ]
    for code, area in ordered:
        lines.append(f"| {code}xxx | {area.prices} | {len(area.chains)} | {len(area.basics)} | {area.stores} |")
    national = report["national"]
    lines.append(f"| bundesweit (ohne Filiale) | {national.prices} | {len(national.chains)} | {len(national.basics)} | – |")
    if report["unknown"].prices:
        unknown = report["unknown"]
        lines.append(f"| Filiale ohne PLZ | {unknown.prices} | {len(unknown.chains)} | {len(unknown.basics)} | – |")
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
        client, "price_observations", "id,store_id,retailer_id,product_id",
        lambda q: q.eq("is_public", True).eq("country_code", "DE").gte("observed_at", since).lte("observed_at", now.isoformat()))
    stores = _fetch(client, "stores", "id,postcode,latitude,longitude", lambda q: q.eq("is_active", True))
    products = _fetch(client, "products", "id,basic_type", lambda q: q.not_.is_("basic_type", "null"))
    basic_type_of = {row["id"]: row["basic_type"] for row in products}
    types = product_types()
    basic_type_of.update({kind.id: kind.id for kind in types})
    report = build_report(observations, stores, basic_type_of)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(render(report, days=args.days, total_basics=len(types), generated=now), encoding="utf-8")
    print(json.dumps({
        "observations": len(observations), "stores": len(stores), "areas": len(report["areas"]),
        "national": report["national"].prices, "unknown": report["unknown"].prices, "out": str(args.out),
    }, indent=2))


if __name__ == "__main__":
    main()
