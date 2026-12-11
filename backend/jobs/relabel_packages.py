"""Schreibt den angezeigten Packungstext aller Produkte nach den aktuellen Regeln (pack_labels.display_package) neu.

Betreiberentscheidung 11.12.2026: Kästen und Mehrfachpackungen stehen bei jedem Produkt mit Aufteilung da
(„9l“ Wasser → „6 × 1,5 l“, „340 g (4 x 85 g)“ → „4 × 85 g“, „6 l (Kasten)“ → „6 × 1 l“). Neue Importe machen das
schon selbst; dieser Lauf zieht den Bestand nach. Nur products.package_size ändert sich (das zeigt der Katalog für
Barcode-Artikel); Mengen, IDs und Preise bleiben. Ein zweiter Lauf ändert nichts mehr.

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


def relabel(client, *, apply: bool = False) -> dict:
    drink_label = taxonomy()["labels"]["getraenke"]
    scanned, changes, offset = 0, [], 0
    while True:
        rows = (client.table("products").select("id,name,category,package_size").order("id")
                .range(offset, offset + PAGE - 1).execute().data) or []
        scanned += len(rows)
        for row in rows:
            label = planned_label(row, drink_label)
            if label:
                changes.append((row, label))
        if len(rows) < PAGE:
            break
        offset += PAGE
    if apply:
        for row, label in changes:
            client.table("products").update({"package_size": label}).eq("id", row["id"]).execute()
    kinds = Counter("Getränk" if row.get("category") == drink_label else "anderes" for row, _ in changes)
    return {"scanned": scanned, "changed": len(changes), "written": len(changes) if apply else 0,
            "by_kind": dict(kinds),
            "examples": [f"{row.get('package_size')} → {label} | {row.get('name')}" for row, label in changes[:40]]}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--apply", action="store_true", help="Änderungen schreiben (sonst nur Vorschau)")
    args = parser.parse_args()
    load_dotenv()
    print(json.dumps(relabel(require_client(), apply=args.apply), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
