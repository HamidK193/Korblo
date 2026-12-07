"""Ordnet alle Produkte den Korblo-Kategorien zu (data/categories.json); nur Vorschau, außer mit --apply.

Nutzt gespeicherte OFF-Tags (off_products) und Namen, keine externen Anfragen.
Geändert werden nur products.category und products.subcategory. Kuratierte
Standardprodukte bekommen ihre festen Werte aus data/standard_products.json.
Mit --apply wird außerdem die Kategorienliste (catalog_categories) aktualisiert.
"""
from __future__ import annotations

import argparse
import json
from collections import Counter, defaultdict
from pathlib import Path

from agent_common import has_column, load_dotenv, require_client
from category_taxonomy import TAXONOMY_PATH, classify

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


def recategorize(client, *, apply: bool = False, batch_size: int = BATCH_SIZE,
                 curated: dict[str, tuple[str, str]] | None = None) -> dict:
    if not 1 <= batch_size <= BATCH_SIZE:
        raise ValueError(f"batch_size must be between 1 and {BATCH_SIZE}")
    curated = curated_categories() if curated is None else curated
    if not has_column(client, "products", "subcategory"):
        raise RuntimeError("Spalte products.subcategory fehlt: Migration 20261208090000_korblo_categories_v2 einspielen.")
    scanned = changed = written = 0
    counts, moves = Counter(), Counter()
    last_id = None
    if apply:
        client.table("catalog_categories").upsert(category_rows()).execute()
    while True:
        query = (client.table("products").select("id,name,barcodes,category,subcategory")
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
        groups = defaultdict(list)
        for row in rows:
            if row["id"] in curated:
                category, subcategory = curated[row["id"]]
            else:
                tags = next((off[gtin] for gtin in product_gtins(row) if off.get(gtin)), [])
                result = classify(tags, row.get("name") or "")
                category, subcategory = result.category, result.subcategory
            counts[category] += 1
            if (row.get("category"), row.get("subcategory")) != (category, subcategory):
                groups[(row.get("category"), category, subcategory)].append(row["id"])
                moves[f"{row.get('category')} → {category}"] += 1
                changed += 1
        if apply:
            for (old, category, subcategory), ids in groups.items():
                # Nur schreiben, wenn sich die alte Kategorie nicht zwischenzeitlich geändert hat.
                result = (client.table("products").update({"category": category, "subcategory": subcategory})
                          .eq("category", old).in_("id", ids).execute())
                written += len(result.data or [])
    return {"dry_run": not apply, "scanned": scanned, "would_change": changed, "written": written,
            "categories": dict(counts.most_common()), "moves": dict(moves.most_common(30))}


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
