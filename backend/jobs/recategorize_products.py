"""Ordnet alle Produkte Kategorien (data/categories.json) und Produkttypen (data/product_types.json) zu.

Nur Vorschau, außer mit --apply.

Nutzt gespeicherte OFF-Tags (off_products) und Namen, keine externen Anfragen.
Geändert werden nur products.category, products.subcategory, products.extra_categories
(weitere Gänge, ab Migration 20261209140000) und products.basic_type.
Kuratierte Standardprodukte bekommen ihre festen Werte aus data/standard_products.json
und sind selbst ihr Produkttyp. Mit --apply werden außerdem die Listen
catalog_categories und product_types aktualisiert.
"""
from __future__ import annotations

import argparse
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

from agent_common import has_column, load_dotenv, require_client
from category_taxonomy import TAXONOMY_PATH, classify, extra_categories
from kaufda_offers_agent import offer_categories
from product_types import match_type, product_types, readable_package

BATCH_SIZE = 200
STANDARD_PRODUCTS = Path(__file__).resolve().parents[2] / "data" / "standard_products.json"


def product_gtins(row: dict) -> list[str]:
    gtins = list(row.get("barcodes") or [])
    if row["id"].startswith("gtin_"):
        gtins.insert(0, row["id"][5:])
    return list(dict.fromkeys(gtins))


def curated_categories() -> dict[str, tuple[str, str]]:
    """Feste Kategorie und Unterkategorie der Standardprodukte (wie sie der Preisjob schreibt)."""
    return {item["id"]: (item["category"], item.get("subcategory") or "")
            for item in json.loads(STANDARD_PRODUCTS.read_text(encoding="utf-8"))}


def category_rows() -> list[dict]:
    """Haupt- und Unterkategorien in Anzeigereihenfolge für die Tabelle catalog_categories."""
    payload = json.loads(TAXONOMY_PATH.read_text(encoding="utf-8"))
    rows = []
    for position, category in enumerate(payload["categories"]):
        rows.append({"id": category["id"], "name": category["name"], "parent_id": None, "position": position})
        for sub_position, sub in enumerate(category["subcategories"]):
            rows.append({"id": f"{category['id']}/{sub['id']}", "name": sub["name"],
                         "parent_id": category["id"], "position": sub_position})
    return rows


def article_packages(client, product_ids: list[str]) -> dict[str, dict]:
    """Packung aus dem Katalogartikel für Produkte, deren Packungstext nicht lesbar ist.

    Open-Prices-Produkte ohne Mengenangabe in Open Food Facts stehen mit „unbekannt“ in products.package_size;
    die Packung steht dann nur am Artikel (z. B. aus relabel-packages). Ohne sie bekäme das Produkt nie einen
    Produkttyp, und sein Preis fehlte in den Basics.
    """
    found: dict[str, dict] = {}
    for offset in range(0, len(product_ids), 100):
        rows = (client.table("catalog_articles").select("product_id,package")
                .in_("product_id", product_ids[offset:offset + 100]).execute().data) or []
        for row in rows:
            if readable_package(row.get("package")) and row["product_id"] not in found:
                found[row["product_id"]] = row["package"]
    return found


TYPE_UNITS = {"g": "g", "ml": "ml", "each": "Stück", "roll": "Rollen", "wash": "Waschgänge"}


def reference_unit(kind) -> str:
    """Einheit der Bezugsmenge wie im Namen: Typen mit g und ml („Senf mittelscharf (je 250 ml)“) nehmen die
    Einheit aus dem Namen, sonst g; alle anderen ihre einzige Einheit."""
    units = sorted(kind.units)
    if set(units) == {"g", "ml"}:
        return "ml" if re.search(r"\d\s*ml\b", kind.name) else "g"
    return TYPE_UNITS.get(units[0], units[0])


def type_rows() -> list[dict]:
    """Produkttypen in Anzeigereihenfolge für die Tabelle product_types."""
    return [{"id": kind.id, "name": kind.name, "reference_amount": str(kind.reference),
             "reference_unit": reference_unit(kind), "position": position}
            for position, kind in enumerate(product_types())]


def recategorize(client, *, apply: bool = False, batch_size: int = BATCH_SIZE,
                 curated: dict[str, tuple[str, str]] | None = None) -> dict:
    if not 1 <= batch_size <= BATCH_SIZE:
        raise ValueError(f"batch_size must be between 1 and {BATCH_SIZE}")
    curated = curated_categories() if curated is None else curated
    if not has_column(client, "products", "subcategory"):
        raise RuntimeError("Spalte products.subcategory fehlt: Migration 20261208090000_korblo_categories_v2 einspielen.")
    scanned = changed = written = 0
    counts, moves, typed, extra_counts = Counter(), Counter(), Counter(), Counter()
    last_id = None
    with_types = has_column(client, "products", "basic_type")
    with_extras = has_column(client, "products", "extra_categories")
    type_ids = {kind.id for kind in product_types()}
    if apply:
        client.table("catalog_categories").upsert(category_rows()).execute()
        if with_types:
            client.table("product_types").upsert(type_rows()).execute()
    while True:
        columns = ("id,name,barcodes,category,subcategory,package_size" + (",basic_type" if with_types else "")
                   + (",extra_categories" if with_extras else ""))
        query = (client.table("products").select(columns)
                 .order("id").limit(batch_size))
        if last_id is not None:
            query = query.gt("id", last_id)
        rows = query.execute().data or []
        if not rows:
            break
        last_id = rows[-1]["id"]
        scanned += len(rows)
        gtins = sorted({gtin for row in rows for gtin in product_gtins(row)})
        off = {}
        for offset in range(0, len(gtins), BATCH_SIZE):
            records = (client.table("off_products").select("gtin,categories_tags")
                       .in_("gtin", gtins[offset:offset + BATCH_SIZE]).execute().data or [])
            off.update((record["gtin"], record.get("categories_tags") or []) for record in records)
        # kaufDA-Angebotsprodukte: Kategorie wie beim Import (Suchbegriff der Seite, Markenregel), nie
        # allein aus dem gekürzten Namen; ohne Angebotsartikel bleibt ihre Kategorie unverändert.
        offer_ids = [row["id"] for row in rows if row["id"].startswith("offer_") and row["id"] not in curated]
        offers = offer_categories(client, offer_ids) if offer_ids else {}
        unreadable = [row["id"] for row in rows if row["id"] not in offers and row["id"] not in offer_ids
                      and row["id"] not in curated and readable_package(row.get("package_size")) is None]
        packages = article_packages(client, unreadable) if unreadable else {}
        groups = defaultdict(list)
        for row in rows:
            if row["id"] in offers:
                result, source_name = offers[row["id"]]
                category, subcategory = result.category, result.subcategory
                extras = tuple(extra_categories(result, [], source_name))
                kind = match_type(row.get("name"), row.get("package_size"))
                basic_type = kind.id if kind else None
            elif row["id"] in offer_ids:
                category, subcategory = row.get("category"), row.get("subcategory")
                basic_type, extras = row.get("basic_type"), tuple(row.get("extra_categories") or ())
            elif row["id"] in curated:
                category, subcategory = curated[row["id"]]
                extras = ()
                basic_type = row["id"] if row["id"] in type_ids else None
            else:
                tags = next((off[gtin] for gtin in product_gtins(row) if off.get(gtin)), [])
                result = classify(tags, row.get("name") or "")
                category, subcategory = result.category, result.subcategory
                extras = tuple(extra_categories(result, tags, row.get("name") or ""))
                kind = match_type(row.get("name"), packages.get(row["id"], row.get("package_size")))
                basic_type = kind.id if kind else None
            counts[category] += 1
            extra_counts.update(extras)
            if basic_type:
                typed[basic_type] += 1
            if not with_types:
                basic_type = row.get("basic_type")
            if not with_extras:
                extras = ()
            old = (row.get("category"), row.get("subcategory"), row.get("basic_type"), tuple(row.get("extra_categories") or ()))
            if old != (category, subcategory, basic_type, extras):
                groups[(row.get("category"), category, subcategory, basic_type, extras)].append(row["id"])
                moves[f"{row.get('category')} → {category}"] += 1
                changed += 1
        if apply:
            for (old, category, subcategory, basic_type, extras), ids in groups.items():
                values = {"category": category, "subcategory": subcategory}
                if with_types:
                    values["basic_type"] = basic_type
                if with_extras:
                    values["extra_categories"] = list(extras)
                # Nur schreiben, wenn sich die alte Kategorie nicht zwischenzeitlich geändert hat.
                result = (client.table("products").update(values)
                          .eq("category", old).in_("id", ids).execute())
                written += len(result.data or [])
    return {"dry_run": not apply, "scanned": scanned, "would_change": changed, "written": written,
            "categories": dict(counts.most_common()), "extra_categories": dict(extra_counts.most_common()),
            "moves": dict(moves.most_common(30)),
            "product_types": dict(typed.most_common())}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Änderungen in Blöcken von höchstens 200 schreiben")
    args = parser.parse_args()
    load_dotenv()
    client = require_client()
    if client is None:
        parser.error("A service-role client is required even for the read-only preview; unset PRICEFUCHS_DRY_RUN.")
    print(json.dumps(recategorize(client, apply=args.apply), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
