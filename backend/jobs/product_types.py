"""Produkttypen (Basics) aus data/product_types.json: Welcher Typ passt zu Name und Packung?

Reine Funktionen ohne Netzwerk. Ein Typ wie „Butter · 250 g“ fasst Eigenmarken und
Markenartikel verschiedener Ketten zusammen, damit der Korbvergleich in jedem Markt
den günstigsten passenden Artikel nehmen kann.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
from functools import lru_cache
from pathlib import Path

from catalog_identity import parse_package
from category_taxonomy import normalize_text

TYPES_PATH = Path(__file__).resolve().parents[2] / "data" / "product_types.json"
# g und ml gelten als vergleichbar, wenn ein Typ beide Einheiten erlaubt (Sahne, Ketchup).
_UNIT_GROUPS = {"g": "mass", "ml": "mass"}


@dataclass(frozen=True)
class ProductType:
    id: str
    name: str
    all: tuple[re.Pattern, ...]
    none: re.Pattern | None
    units: frozenset[str]
    min: Decimal
    max: Decimal
    reference: Decimal
    query: str = ""
    # Erlaubte Fortsetzungen, wenn das Basics-Wort (erstes Muster) ein längeres Wort beginnt,
    # z. B. „brot“ für Vollkorn|brot; ohne Angabe darf es kein Wort beginnen (Butter|spekulatius).
    compound: re.Pattern | None = None

    def comparable_price(self, price: Decimal | str | float, package: dict) -> Decimal:
        """Preis umgerechnet auf die Referenzmenge des Typs (z. B. je 500 g)."""
        total = Decimal(str(package["total"]))
        value = Decimal(str(price)) / total * self.reference
        return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


@lru_cache(maxsize=1)
def product_types(path: Path = TYPES_PATH) -> tuple[ProductType, ...]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if payload.get("version") != 1:
        raise ValueError("Unsupported product type version")
    types, seen = [], set()
    for entry in payload["types"]:
        if entry["id"] in seen or not entry["all"]:
            raise ValueError(f"Invalid or duplicate product type: {entry['id']}")
        seen.add(entry["id"])
        types.append(ProductType(
            id=entry["id"], name=entry["name"],
            all=tuple(re.compile(pattern) for pattern in entry["all"]),
            none=re.compile(entry["none"]) if entry.get("none") else None,
            units=frozenset(entry["units"]),
            min=Decimal(str(entry["min"])), max=Decimal(str(entry["max"])),
            reference=Decimal(str(entry["reference"])),
            query=entry.get("query", ""),
            compound=re.compile(rf"(?:{entry['compound']}){_SUFFIX}(?![a-z])") if entry.get("compound") else None,
        ))
    return tuple(types)


def readable_package(value: dict | str | None) -> dict | None:
    """Packung als dict (unit, total), aus dem Artikel-dict oder dem Packungstext; sonst None."""
    if isinstance(value, dict) and value.get("unit") and value.get("total"):
        return value
    if isinstance(value, str):
        return parse_package(value.replace("℮", "").strip())
    return None


def _unit_ok(kind: ProductType, unit: str) -> bool:
    if unit in kind.units:
        return True
    group = _UNIT_GROUPS.get(unit)
    return bool(group) and any(_UNIT_GROUPS.get(allowed) == group for allowed in kind.units) and len(kind.units) > 1


# Beugungsendungen, die ein Wort nicht zu einem anderen Produkt machen (Tomate|n, Ei|er, Birne|n).
_SUFFIX = r"(?:e|n|en|s|es|er|ern|nen)?"
_WORD_END = re.compile(rf"{_SUFFIX}(?![a-z])")


def _head_fits(kind: ProductType, raw: str, main: str) -> bool:
    """Das Basics-Wort steht für sich oder am Ende eines Worts, nicht am Anfang eines anderen Produkts.

    „Markenbutter“, „Vollmilch“ und „Rispentomaten“ passen; „Butterspekulatius“, „Milchreis“,
    „Zitronen-Dessert“ und „Apfel-Rotkohl“ nicht, außer die Fortsetzung steht in `compound`
    (Thunfisch|filets, Vollkorn|brot). `raw` ist der Text mit Bindestrichen, `main` derselbe mit Leerzeichen.
    """
    for match in kind.all[0].finditer(main):
        end = match.end()
        word_end = _WORD_END.match(main, end)
        if word_end and raw[word_end.end():word_end.end() + 1] != "-":
            return True
        if kind.compound is None:
            continue
        # Fortsetzung direkt („filets“) oder nach Beugung oder Bindestrich („hunde-trockenfutter“).
        starts = {end}
        suffix = re.compile(_SUFFIX).match(main, end)
        if suffix:
            starts.add(suffix.end())
        for start in list(starts):
            if raw[start:start + 1] == "-":
                starts.add(start + 1)
        if any(kind.compound.match(main, start) for start in starts):
            return True
    return False


# „All in 1“, „2 in 1“ und „in Scheiben“ beschreiben das Produkt, keine Zutat (Tabs, Duschgel, Gouda).
_INGREDIENTS = re.compile(r"\s+(?:mit|in(?!\s+(?:\d|one\b|eins\b|scheiben\b))|aus|und)\s+")


def match_type(name: str | None, package: dict | str | None) -> ProductType | None:
    """Erster Produkttyp, dessen Namensmuster und Packungsbereich passen; sonst None.

    Die Pflichtmuster gelten nur für den Teil vor "mit/in/aus/und", damit
    „Nudelsuppe mit Rinderhackfleisch“ kein Hackfleisch ist; Ausschlüsse gelten für den ganzen Namen.
    """
    raw = normalize_text(name)
    text = raw.replace("-", " ")
    main = _INGREDIENTS.split(text, maxsplit=1)[0]
    parsed = readable_package(package)
    if not text or parsed is None:
        return None
    unit, total = parsed["unit"], Decimal(str(parsed["total"]))
    for kind in product_types():
        if not _unit_ok(kind, unit) or not kind.min <= total <= kind.max:
            continue
        if (all(pattern.search(main) for pattern in kind.all) and not (kind.none and kind.none.search(text))
                and _head_fits(kind, raw, main)):
            return kind
    return None
