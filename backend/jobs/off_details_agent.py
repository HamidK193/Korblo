"""Produktbeschreibungen aus dem Open-Food-Facts-Gesamtexport für alle Barcode-Produkte im Katalog.

Liest aus der Parquet-Datei (Hugging Face, openfoodfacts/product-database, ODbL 1.0) für jede GTIN aus
`off_products`: Zutaten auf Deutsch, Bezeichnung („Vollmilchschokolade“), Nährwerte je 100 g/ml, Allergene und
Spuren. Geschrieben wird über die RPC apply_off_details (Migration 20261211180000_off_product_details.sql); Namen,
Bilder und Preise bleiben unberührt. Die Einzelabfrage-API erlaubt nur 100 Produkte je Minute, die Sammelsuche
verlangt seit 2026 ein Konto; der Export braucht beides nicht.

    python off_details_agent.py --parquet food.parquet           # Vorschau (zählt nur)
    python off_details_agent.py --parquet food.parquet --apply   # schreiben (Service-Rolle nötig)
"""
from __future__ import annotations

import argparse
import json
import re
from collections import Counter
from typing import Any, Iterable

from agent_common import is_valid_gtin, load_dotenv, require_client

PAGE = 1000
BATCH = 500
# Nährwerte wie im Wochenagenten (off_products_agent.NUTRIMENT_KEYS), dazu Ballaststoffe.
NUTRIENTS = ["energy-kcal", "fat", "saturated-fat", "carbohydrates", "sugars", "fiber", "proteins", "salt"]
QUERY = """
select p.code, p.lang, p.ingredients_text, p.generic_name, p.nutriments, p.allergens_tags, p.traces_tags
from read_parquet(?) p
semi join wanted w on p.code = w.gtin
"""


def localized(values: Any, product_lang: str | None) -> str | None:
    """Deutscher Text aus einer Liste {lang, text}; „main“ nur, wenn das Produkt selbst deutsch ist."""
    texts = {item.get("lang"): (item.get("text") or "").strip() for item in values or [] if isinstance(item, dict)}
    if texts.get("de"):
        return texts["de"]
    if product_lang == "de" and texts.get("main"):
        return texts["main"]
    return None


def clean_ingredients(text: str | None) -> str | None:
    """„_Milch_“ markiert in Open Food Facts Allergene; ohne Unterstriche lesbar, Leerraum zusammengefasst."""
    if not text:
        return None
    text = re.sub(r"\s+", " ", text.replace("_", "")).strip(" ,;")
    return text or None


def nutriments(values: Any) -> dict[str, float]:
    result = {}
    for item in values or []:
        if not isinstance(item, dict) or item.get("name") not in NUTRIENTS:
            continue
        value = item.get("100g")
        if isinstance(value, (int, float)) and 0 <= value < 10000:
            result[f"{item['name']}_100g"] = round(float(value), 2)
    return result


def tags(values: Any) -> list[str]:
    return sorted({str(tag) for tag in values or [] if isinstance(tag, str) and tag})[:40]


def detail_row(record: dict[str, Any]) -> dict[str, Any] | None:
    """Zeile für apply_off_details oder None, wenn der Export nichts Brauchbares hat."""
    lang = record.get("lang")
    row = {
        "gtin": record["code"],
        "ingredients_text": clean_ingredients(localized(record.get("ingredients_text"), lang)),
        "generic_name": localized(record.get("generic_name"), lang),
        "nutriments": nutriments(record.get("nutriments")),
        "allergens_tags": tags(record.get("allergens_tags")),
        "traces_tags": tags(record.get("traces_tags")),
    }
    useful = row["ingredients_text"] or row["generic_name"] or row["nutriments"] or row["allergens_tags"]
    return row if useful else None


def catalog_gtins(client) -> list[str]:
    gtins, offset = [], 0
    while True:
        rows = (client.table("off_products").select("gtin").order("gtin")
                .range(offset, offset + PAGE - 1).execute().data) or []
        gtins += [row["gtin"] for row in rows if is_valid_gtin(row.get("gtin") or "")]
        if len(rows) < PAGE:
            return gtins
        offset += PAGE


def export_records(parquet: str, gtins: Iterable[str]) -> Iterable[dict[str, Any]]:
    import duckdb  # nur im Workflow installiert

    con = duckdb.connect()
    con.execute("create table wanted (gtin varchar primary key)")
    con.executemany("insert into wanted values (?)", [(gtin,) for gtin in sorted(set(gtins))])
    cursor = con.execute(QUERY, [parquet])
    columns = [column[0] for column in cursor.description]
    while batch := cursor.fetchmany(2000):
        for values in batch:
            yield dict(zip(columns, values))


def chunks(items: list, size: int) -> Iterable[list]:
    for start in range(0, len(items), size):
        yield items[start:start + size]


def run(client, parquet: str, *, apply: bool) -> dict:
    gtins = catalog_gtins(client)
    rows = [row for record in export_records(parquet, gtins) if (row := detail_row(record))]
    written = 0
    if apply:
        for part in chunks(rows, BATCH):
            written += client.rpc("apply_off_details", {"payload": part}).execute().data or 0
    filled = Counter()
    for row in rows:
        for key in ("ingredients_text", "generic_name", "nutriments", "allergens_tags", "traces_tags"):
            filled[key] += bool(row[key])
    return {"gtins": len(gtins), "found_with_details": len(rows), "written": written, "filled": dict(filled),
            "examples": [{key: (value[:120] if isinstance(value, str) else value) for key, value in row.items()}
                         for row in rows[:5]]}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--parquet", required=True, help="Pfad oder URL der Open-Food-Facts-Parquet-Datei")
    parser.add_argument("--apply", action="store_true", help="Änderungen schreiben (sonst nur Vorschau)")
    args = parser.parse_args()
    load_dotenv()
    print(json.dumps(run(require_client(), args.parquet, apply=args.apply), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
