"""Bereinigt die Namen aller Katalogartikel (Produkt zuerst, dann Marke, ohne Grundpreis- und Aktionstext)
und setzt den Familienschlüssel für gleiche Produkte (family_key).

Nur Vorschau, außer mit --apply. Geschrieben wird über die RPC apply_article_names
(Migration 20261209120000_apply_article_names.sql), die auch die Preisbeobachtungen
und Barcode-Produkte nachzieht. Der Originalname bleibt in automatic_values.source_name,
deshalb liefert ein zweiter Lauf dasselbe Ergebnis.
"""
from __future__ import annotations

import argparse
import json
from collections import Counter

from agent_common import load_dotenv, require_client
from product_names import IS_COMPANY, clean_product_name, family_key

BATCH_SIZE = 500
SOURCES = ("kaufDA Angebot", "Open Prices", "Open Food Facts", "Open Food Facts Katalog", "REWE Angebote (rewe.de)")


def planned_change(article: dict, subcategory: str | None, off_brand: str | None = None) -> dict | None:
    """Neuer Name, Marke und Familienschlüssel für einen Artikel, oder None, wenn alles bleibt.

    Ausgangspunkt sind immer Originalname und -marke (automatic_values), damit jeder Lauf dasselbe liefert.
    Fehlt die Originalmarke (erster Lauf vom 09.12.2026), gilt die Marke aus Open Food Facts."""
    saved = article.get("automatic_values") or {}
    source_name = saved.get("source_name") or article["name"]
    source_brand = saved.get("source_brand") or off_brand or article.get("brand_name")
    shown = clean_product_name(source_name, source_brand, subcategory=subcategory,
                               brand_type=article.get("brand_type"), gtin=article.get("gtin"))
    key = family_key(shown.name, shown.brand)
    if (shown.name, shown.brand, key) == (article["name"], article.get("brand_name"), article.get("family_key")):
        return None
    return {"id": article["id"], "name": shown.name, "brand": shown.brand, "source_name": source_name,
            "source_brand": source_brand, "family_key": key}


def involves_company(change: dict) -> bool:
    """Änderung betrifft eine Herstellerfirma mit Rechtsform in Name oder Marke (Auftrag W-F)."""
    return bool(IS_COMPANY.search(change.get("source_brand") or "") or IS_COMPANY.search(change.get("source_name") or ""))


def clean_names(client, *, apply: bool = False, companies_only: bool = False) -> dict:
    scanned = written = 0
    changes, samples, by_source = [], [], Counter()
    last_id = None
    while True:
        query = (client.table("catalog_articles")
                 .select("id,product_id,source,gtin,name,brand_name,brand_type,family_key,automatic_values")
                 .in_("source", list(SOURCES)).order("id").limit(1000))
        if last_id is not None:
            query = query.gt("id", last_id)
        rows = query.execute().data or []
        if not rows:
            break
        last_id = rows[-1]["id"]
        scanned += len(rows)
        product_ids = sorted({row["product_id"] for row in rows})
        subcategories = {}
        for offset in range(0, len(product_ids), 200):
            found = (client.table("products").select("id,subcategory")
                     .in_("id", product_ids[offset:offset + 200]).execute().data or [])
            subcategories.update((item["id"], item.get("subcategory")) for item in found)
        gtins = sorted({row["gtin"] for row in rows if row.get("gtin")
                        and not (row.get("automatic_values") or {}).get("source_brand")})
        off_brands = {}
        for offset in range(0, len(gtins), 200):
            found = (client.table("off_products").select("gtin,brand")
                     .in_("gtin", gtins[offset:offset + 200]).execute().data or [])
            off_brands.update((item["gtin"], item.get("brand")) for item in found if item.get("brand"))
        for row in rows:
            change = planned_change(row, subcategories.get(row["product_id"]), off_brands.get(row.get("gtin") or ""))
            if change and companies_only and not involves_company(change):
                change = None
            if change:
                changes.append(change)
                by_source[row["source"]] += 1
                if len(samples) < (400 if companies_only else 60):
                    samples.append(f"{change['source_name']} → {change['name']}")
    if apply:
        for offset in range(0, len(changes), BATCH_SIZE):
            result = client.rpc("apply_article_names", {"payload": changes[offset:offset + BATCH_SIZE]}).execute()
            written += int(result.data or 0)
    return {"dry_run": not apply, "companies_only": companies_only, "scanned": scanned, "would_change": len(changes), "written": written,
            "by_source": dict(by_source.most_common()), "samples": samples}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Änderungen in Blöcken von höchstens 500 schreiben")
    parser.add_argument("--companies", action="store_true",
                        help="nur Artikel mit Herstellerfirma (Rechtsform) in Name oder Marke ändern")
    args = parser.parse_args()
    load_dotenv()
    client = require_client()
    if client is None:
        parser.error("Auch die Vorschau braucht den Service-Zugang; PRICEFUCHS_DRY_RUN nicht setzen.")
    print(json.dumps(clean_names(client, apply=args.apply, companies_only=args.companies), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
