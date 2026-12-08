"""Korblo-Kategorien (data/categories.json): Hauptkategorie und Unterkategorie eines Artikels.

Reine Funktion ohne Netzwerk. Reihenfolge: erst Open-Food-Facts-Tags (der spezifischste
passende Tag gewinnt), dann der Artikelname (ohne Zutaten nach "mit/in/aus"), dann der
volle Name, dann die OFF-Tags als Text, zuletzt allgemeine Fallback-Regeln.
"""
from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import NamedTuple

TAXONOMY_PATH = Path(__file__).resolve().parents[2] / "data" / "categories.json"
_TRANS = str.maketrans({"ä": "ae", "ö": "oe", "ü": "ue", "ß": "ss"})
_VEGAN = re.compile(r"\b(?:vegan\w*|vegetarisch\w*|veggie\w*|plant[- ]based)\b")
_INGREDIENTS = re.compile(r"\s+(?:mit|in|aus)\s+")
# Frisches Obst und Gemüse ist die letzte Wahl: Obstnamen stecken in Säften, Joghurts, Konserven
# und Tees. Ein Frische-Hinweis im Namen hält den Artikel trotzdem bei Obst & Gemüse.
PRODUCE = "obst-gemuese"
_FRESH = re.compile(r"\b(?:frisch\w*|erntefrisch\w*|lose|topf|bund|klasse|kl|salatmix|salatmischung|mix-?salat"
                    r"|salat der saison|obstsalat|suppengruen|suppengemuese|kopfsalat|eisbergsalat|feldsalat|romana|salatherzen)\b")
# Kräuter gelten nur mit Trocken-Hinweis als Gewürz; „Rewe Bio Basilikum“ kann frisch sein.
_DRIED = re.compile(r"getrocknet|gerebelt|gemahlen|granuliert|geschnitten|gewuerz|provence|italienisch|picado")


class Category(NamedTuple):
    category_id: str
    category: str
    subcategory_id: str
    subcategory: str

    @property
    def path(self) -> str:
        return f"{self.category_id}/{self.subcategory_id}"


def normalize_text(value: str | None) -> str:
    return (value or "").casefold().translate(_TRANS)


def normalize_tag(tag: str) -> tuple[str, str]:
    """Liefert (Sprache, Segmenttext) eines OFF-Tags, z. B. ("en", "frozen-pizzas")."""
    text = normalize_text(tag).replace("_", "-").strip()
    lang, _, leaf = text.rpartition(":")
    return lang, leaf


@lru_cache(maxsize=1)
def taxonomy(path: Path = TAXONOMY_PATH) -> dict:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if payload.get("version") != 2:
        raise ValueError("Unsupported category taxonomy version")
    names = {}
    for category in payload["categories"]:
        for sub in category["subcategories"]:
            names[f"{category['id']}/{sub['id']}"] = Category(category["id"], category["name"], sub["id"], sub["name"])
    rules = []
    for rule in payload["rules"]:
        if rule["target"] not in names:
            raise ValueError(f"Unknown rule target: {rule['target']}")
        pattern = re.compile(r"\b(?:" + rule["name"] + r")\b") if rule.get("name") else None
        rules.append((names[rule["target"]], tuple(rule.get("tags", ())), tuple(rule.get("with", ())), pattern,
                      bool(rule.get("fallback"))))
    for target in payload.get("alcohol_subcategories", []):
        if target not in names:
            raise ValueError(f"Unknown alcohol subcategory: {target}")
    return {"names": names, "rules": rules, "alcohol": frozenset(payload.get("alcohol_subcategories", [])),
            "frozen": frozenset(payload.get("frozen_markers", [])),
            "order": [c["id"] for c in payload["categories"]]}


def _has(leaves: frozenset[str], keys: tuple[str, ...]) -> bool:
    # Exakter Vergleich: OFF-Sammel-Tags wie "plant-based-foods-and-beverages" dürfen nicht als "beverages" zählen.
    return any(key in leaves for key in keys)


def _specificity(positions: dict[str, int], keys: tuple[str, ...]) -> int:
    return max((positions[key] for key in keys if key in positions), default=-1)


def _vegan_guard(result: Category, text: str) -> Category:
    names = taxonomy()["names"]
    if _VEGAN.search(text):
        if result.category_id == "fleisch-fisch":
            return names["vegan/fleischersatz"]
        if result.category_id in {"kaese", "molkerei-eier"} and result.subcategory_id not in {"eier"}:
            return names["vegan/vegane-alternativen"]
    return result


def _name_match(texts: list[str], rules, category_id: str | None = None) -> Category | None:
    for text in texts:
        if not text:
            continue
        for target, _, with_keys, pattern, _ in rules:
            if pattern is None or with_keys or (category_id and target.category_id != category_id):
                continue
            if pattern.search(text):
                return target
    return None


def _compound_match(text: str, rules) -> Category | None:
    """Deutsche Komposita: das Grundwort steht hinten ("Blütenhonig" → "honig").

    Nur Endungen ab fünf Buchstaben, damit "Schwein" nicht als "Wein" gilt.
    """
    for token in re.findall(r"[a-z]+", text):
        for start in range(2, len(token) - 4):
            suffix = token[start:]
            for target, _, with_keys, pattern, _ in rules:
                if pattern is not None and not with_keys and pattern.fullmatch(suffix):
                    return target
    return None


def _processed(texts: list[str], leaves: frozenset[str], positions: dict[str, int], rules,
               produce: Category) -> Category | None:
    """Gegenbeweis zu Obst & Gemüse: ein anderer Tag, ein anderes Namensmuster oder ein Getränke-Tag."""
    if _FRESH.search(texts[1]):
        return None
    if produce.subcategory_id == "salat-kraeuter" and not (
            _DRIED.search(texts[1]) or any("dried" in leaf or leaf == "spices" for leaf in leaves)):
        rules = [rule for rule in rules if rule[0].path != "vorrat/gewuerze"]
    best, best_rank = None, -1
    for target, keys, with_keys, _, fallback in rules:
        if target.category_id == PRODUCE or fallback or not keys or (with_keys and not _has(leaves, with_keys)):
            continue
        rank = _specificity(positions, keys)
        if rank > best_rank:
            best, best_rank = target, rank
    if best is not None:
        return best
    # Nur der Teil vor "mit/in/aus": „Soft-Tomaten mit Meersalz“ bleibt Gemüse.
    named = _name_match(texts[:1], [rule for rule in rules if rule[0].category_id != PRODUCE])
    if named is not None:
        return named
    for target, keys, with_keys, _, fallback in rules:
        if fallback and _has(leaves, keys) and (not with_keys or _has(leaves, with_keys)):
            return target
    return None


def classify(tags: list[str] | None, name: str | None = "") -> Category:
    """Hauptkategorie und Unterkategorie aus OFF-Kategorie-Tags und Artikelname."""
    data = taxonomy()
    rules = data["rules"]
    full = normalize_text(name)
    parsed = [normalize_tag(tag) for tag in tags or [] if isinstance(tag, str)]
    positions = {leaf: index for index, (_, leaf) in enumerate(parsed) if leaf}
    leaves = frozenset(positions)
    main = _INGREDIENTS.split(full, maxsplit=1)[0]
    # Auch Tags mit englischem Präfix tragen bei OFF oft deutschen Text ("en:Konserven").
    texts = [main, full, *(leaf.replace("-", " ") for _, leaf in parsed if leaf)]

    frozen = bool(leaves & data["frozen"])
    best, best_rank = None, -1
    for target, keys, with_keys, _, fallback in rules:
        if fallback or not keys or (with_keys and not _has(leaves, with_keys)):
            continue
        if frozen and target.category_id != "tiefkuehl":
            continue
        rank = _specificity(positions, keys)
        if rank > best_rank:
            best, best_rank = target, rank
    if best is not None:
        if best.category_id == PRODUCE:
            best = _processed(texts, leaves, positions, rules, best) or best
        refined = _name_match(texts, rules, best.category_id)
        return _vegan_guard(refined or best, full)
    if frozen:
        return _name_match(texts, rules, "tiefkuehl") or data["names"]["tiefkuehl/weitere"]

    named = _name_match(texts, rules) or _compound_match(main, rules)
    if named is not None and named.category_id == PRODUCE:
        named = _processed(texts, leaves, positions, rules, named) or named
    if named is not None:
        return _vegan_guard(named, full)
    for target, keys, with_keys, _, fallback in rules:
        if fallback and _has(leaves, keys) and (not with_keys or _has(leaves, with_keys)):
            return target
    return data["names"]["sonstiges/sonstiges"]


def is_alcoholic(result: Category) -> bool:
    return result.path in taxonomy()["alcohol"]
