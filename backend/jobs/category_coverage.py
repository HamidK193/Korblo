"""Measure category coverage offline for a JSON array of {name, tags} products."""
from __future__ import annotations

import argparse
from collections import Counter
import json
from pathlib import Path

from open_prices_de_agent import category_for


def coverage(rows: list[dict], total_products: int) -> dict:
    if total_products < len(rows) or total_products <= 0:
        raise ValueError("total_products must be positive and include all sample products")
    counts = Counter(category_for(row.get("tags", row.get("categories_tags")) or [], row.get("name") or "")
                     for row in rows)
    remaining = counts["Sonstiges"]
    return {"sample_products": len(rows), "total_products": total_products,
            "sonstiges_before": len(rows), "sonstiges_after": remaining,
            "before_percent_total": round(100 * len(rows) / total_products, 3),
            "after_percent_total": round(100 * remaining / total_products, 3),
            "after_percent_sample": round(100 * remaining / len(rows), 3) if rows else 0,
            "target_met": remaining <= 1400 and remaining / total_products < 0.05,
            "categories": dict(sorted(counts.items()))}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("json_file", type=Path)
    parser.add_argument("--total-products", type=int, default=28427)
    args = parser.parse_args()
    rows = json.loads(args.json_file.read_text(encoding="utf-8-sig"))
    print(json.dumps(coverage(rows, args.total_products), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
