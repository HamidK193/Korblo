"""Baut data/brand_aliases.json und data/product_name_words.json aus einem Katalogabzug.

    python build_name_data.py catalog.json

catalog.json: Liste mit name und brand_name (z. B. aus public_catalog_articles).
- brand_aliases: Schreibvarianten einer Marke („Rewe-Beste-Wahl“, „REWE beste Wahl“) → eine Schreibweise.
  Bevorzugt: Umlaute, keine Großbuchstaben-Schreibweise, Leerzeichen statt Bindestrich-Kürzel.
- generic_first_words: Wörter, mit denen Namen nach der Marke bei mindestens drei Marken beginnen
  („Butter“, „Mineralwasser“) – daran erkennt product_names, dass das Produkt vorn stehen soll.
"""
from __future__ import annotations

import json
import math
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

from product_names import DATA, brand_key

STOP_WORDS = {"der", "die", "das", "le", "la", "les", "il", "the", "de", "du", "von", "mit", "und", "für",
              "aldi", "lidl", "rewe", "edeka", "penny", "netto", "kaufland", "dm", "rossmann", "high", "big",
              "american", "new", "neu", "mein", "meine", "unser", "unsere", "best", "original", "classic"}


def variant_score(variant: str, count: int, spaced_exists: bool) -> float:
    score = math.log(count + 1)
    if re.search(r"[äöüÄÖÜßéèô]", variant):
        score += 3
    if variant.isupper() and len(variant) > 3:
        score -= 3
    if spaced_exists and "-" in variant and " " not in variant:
        score -= 2  # OFF-Kürzel wie „Rewe-Beste-Wahl“
    if variant[:1].islower() and not variant.startswith(("dm", "ja", "enerBiO")):
        score -= 1
    return score


def build(rows: list[dict]) -> tuple[dict, list[str]]:
    variants: dict[str, Counter] = defaultdict(Counter)
    starts: dict[str, set[str]] = defaultdict(set)
    for row in rows:
        brand = (row.get("brand_name") or "").strip()
        name = (row.get("name") or "").strip()
        if brand:
            variants[brand_key(brand)][brand] += 1
        rest = name[len(brand):].strip(" ,-") if brand and name.lower().startswith(brand.lower()) else name
        words = re.split(r"[\s,]+", rest)
        first = words[0].strip(".-").lower() if words and words[0] else ""
        if first.isalpha() and len(first) > 2 and first not in STOP_WORDS:
            starts[first].add(brand_key(brand))
    aliases = {}
    for key, counter in variants.items():
        if len(counter) < 2 or not key:
            continue
        spaced = any(" " in value for value in counter)
        best = max(counter, key=lambda value: variant_score(value, counter[value], spaced))
        aliases[key] = best
    generic = sorted(word for word, brands in starts.items() if len(brands) >= 3)
    return dict(sorted(aliases.items())), generic


def main(path: str) -> None:
    rows = json.loads(Path(path).read_text(encoding="utf-8"))
    aliases, generic = build(rows)
    (DATA / "brand_aliases.json").write_text(json.dumps(
        {"note": "Erzeugt von backend/jobs/build_name_data.py; feste Schreibweisen in product_names.BRAND_OVERRIDES.",
         "aliases": aliases}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    (DATA / "product_name_words.json").write_text(json.dumps(
        {"note": "Erzeugt von backend/jobs/build_name_data.py: Produktwörter, die bei mindestens drei Marken "
                 "am Namensanfang stehen.", "generic_first_words": generic}, ensure_ascii=False, indent=1) + "\n",
        encoding="utf-8")
    print(f"{len(aliases)} Markenvarianten, {len(generic)} Produktwörter")


if __name__ == "__main__":
    main(sys.argv[1])
