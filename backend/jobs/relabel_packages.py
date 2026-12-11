"""Schreibt den angezeigten Packungstext aller Produkte nach den aktuellen Regeln (pack_labels.display_package) neu.

Betreiberentscheidung 11.12.2026: Kästen und Mehrfachpackungen stehen bei jedem Produkt mit Aufteilung da
(„9l“ Wasser → „6 × 1,5 l“, „340 g (4 x 85 g)“ → „4 × 85 g“, „6 l (Kasten)“ → „6 × 1 l“). Neue Importe machen das
schon selbst; dieser Lauf zieht den Bestand nach: products.package_size (das zeigt der Katalog für Barcode-Artikel)
und package.original der Artikel ohne Barcode (das zeigen Katalog und Basics für sie). Mengen, IDs und Preise
bleiben. Ein zweiter Lauf ändert nichts mehr.

    python relabel_packages.py           # Vorschau
    python relabel_packages.py --apply   # schreiben (Service-Rolle nötig)
"""
from __future__ import annotations

import argparse
import json
from collections import Counter

from agent_common import load_dotenv, require_client
from category_taxonomy import taxonomy
from pack_labels import display_package

PAGE = 1000


def planned_label(product: dict, drink_label: str) -> str | None:
    """Neuer Packungstext oder None, wenn er bleibt."""
    current = product.get("package_size") or ""
    label = display_package(current, product.get("name") or "", product.get("category") == drink_label)[:60]
    return label if label and label != current else None


def planned_article_label(article: dict, drink: bool) -> str | None:
    """Neuer Packungstext eines Artikels ohne Barcode oder None."""
    current = (article.get("package") or {}).get("original") or ""
    if not current:
        return None
    label = display_package(current, article.get("name") or "", drink)
    return label if label and label != current else None


def pages(client, table: str, columns: str, **filters):
    offset = 0
    while True:
        query = client.table(table).select(columns)
        for column, value in filters.items():
            query = query.is_(column, value)
        rows = query.order("id").range(offset, offset + PAGE - 1).execute().data or []
        yield from rows
        if len(rows) < PAGE:
            return
        offset += PAGE


def relabel(client, *, apply: bool = False) -> dict:
    drink_label = taxonomy()["labels"]["getraenke"]
    scanned, changes, categories = 0, [], {}
    for row in pages(client, "products", "id,name,category,package_size"):
        scanned += 1
        categories[row["id"]] = row.get("category")
        label = planned_label(row, drink_label)
        if label:
            changes.append((row, label))
    article_changes = []
    for row in pages(client, "catalog_articles", "id,name,product_id,package,automatic_values", gtin="null"):
        category = (row.get("automatic_values") or {}).get("category") or categories.get(row.get("product_id"))
        label = planned_article_label(row, category == drink_label)
        if label:
            article_changes.append((row, label))
    if apply:
        for row, label in changes:
            client.table("products").update({"package_size": label}).eq("id", row["id"]).execute()
        for row, label in article_changes:
            client.table("catalog_articles").update({"package": {**row["package"], "original": label}}).eq(
                "id", row["id"]).execute()
    kinds = Counter("Getränk" if row.get("category") == drink_label else "anderes" for row, _ in changes)
    return {"scanned": scanned, "changed": len(changes), "articles_changed": len(article_changes),
            "written": len(changes) + len(article_changes) if apply else 0, "by_kind": dict(kinds),
            "examples": [f"{row.get('package_size')} → {label} | {row.get('name')}" for row, label in changes[:30]],
            "article_examples": [f"{row['package'].get('original')} → {label} | {row.get('name')}"
                                 for row, label in article_changes[:30]]}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--apply", action="store_true", help="Änderungen schreiben (sonst nur Vorschau)")
    args = parser.parse_args()
    load_dotenv()
    print(json.dumps(relabel(require_client(), apply=args.apply), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
