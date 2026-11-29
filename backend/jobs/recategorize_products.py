"""Reclassify Sonstiges products using stored OFF tags and names; read-only unless --apply.

Requires the service-role client from agent_common. No external OFF requests.
Only products.category changes; imports and price observations remain untouched.
"""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import json

from agent_common import load_dotenv, require_client
from open_prices_de_agent import category_for

BATCH_SIZE = 200


def product_gtins(row: dict) -> list[str]:
    gtins = list(row.get("barcodes") or [])
    if row["id"].startswith("gtin_"):
        gtins.insert(0, row["id"][5:])
    return list(dict.fromkeys(gtins))


def recategorize(client, *, apply: bool = False, batch_size: int = BATCH_SIZE) -> dict:
    if not 1 <= batch_size <= BATCH_SIZE:
        raise ValueError(f"batch_size must be between 1 and {BATCH_SIZE}")
    scanned = changed = written = 0
    counts = Counter()
    last_id = None
    while True:
        query = (client.table("products").select("id,name,barcodes").eq("category", "Sonstiges")
                 .order("id").limit(batch_size))
        if last_id is not None:
            query = query.gt("id", last_id)
        rows = query.execute().data or []
        if not rows:
            break
        # Keyset pagination remains stable while --apply removes rows from Sonstiges.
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
            tags = next((off[gtin] for gtin in product_gtins(row) if off.get(gtin)), [])
            category = category_for(tags, row.get("name") or "")
            if category != "Sonstiges":
                groups[category].append(row["id"])
                counts[category] += 1
                changed += 1
        if apply:
            for category, ids in groups.items():
                # Recheck the old category so a concurrent manual correction wins.
                result = (client.table("products").update({"category": category})
                          .eq("category", "Sonstiges").in_("id", ids).execute())
                written += len(result.data or [])
    return {"dry_run": not apply, "scanned": scanned, "would_change": changed,
            "written": written, "remaining": scanned - changed, "categories": dict(sorted(counts.items()))}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Write category changes in blocks of at most 200")
    args = parser.parse_args()
    load_dotenv()
    client = require_client()
    if client is None:
        parser.error("A service-role client is required even for the read-only preview; unset PRICEFUCHS_DRY_RUN.")
    print(json.dumps(recategorize(client, apply=args.apply), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
