"""Korblo-Kategorien (data/categories.json): Hauptkategorie und Unterkategorie eines Artikels.

Reine Funktion ohne Netzwerk. Reihenfolge: erst eindeutige Produktwörter im Namen ("override",
z. B. „Balea“, „Puddingpulver“), dann Open-Food-Facts-Tags (der spezifischste passende Tag gewinnt),
dann der Artikelname (ohne Zutaten nach "mit/in/aus", zuerst ganze Wörter, dann Wortendungen),
dann der volle Name, dann die OFF-Tags als Text, zuletzt allgemeine Fallback-Regeln.

`extra_categories` nennt weitere Gänge, in denen ein Artikel zusätzlich auftaucht
(vegane Käsealternative auch unter „Käse“, Nuss-Nougat-Creme auch unter „Süßes & Snacks“).
"""
from __future__ import annotations

import json
import re
import unicodedata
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
_FRESH = re.compile(r"\b(?:frisch(?!kaese)\w*|erntefrisch\w*|lose|topf|bund|klasse|kl|salatmix|salatmischung|mix-?salat"
                    r"|salat der saison|obstsalat|suppengruen|suppengemuese|kopfsalat|eisbergsalat|feldsalat|romana|salatherzen)\b")
# Kräuter gelten nur mit Trocken-Hinweis als Gewürz; „Rewe Bio Basilikum“ kann frisch sein.
_DRIED = re.compile(r"getrocknet|gerebelt|gemahlen|granuliert|geschnitten|gewuerz|provence|italienisch|picado")
# Saft ist nie Obst & Gemüse („Orangensaft“, „Apple Juice“), Dicksaft zählt nicht.
_JUICE = re.compile(r"\b(?:(?!\w*dicksaft|goldsaft)\w*saft|\w*saefte|\w*juice|\w*nektar|smoothie\w*|\w*schorle)\b")
# Tiefkühlware erkennt man auch am Namen.
_FROZEN_NAME = re.compile(r"\b(?:tiefgefroren\w*|tiefgekuehlt\w*|tiefkuehl\w*|tk|aus der tiefkuehlung|gefroren\w*|frosta|iglo)\b")
_FROZEN_PIZZA = re.compile(r"\b(?:\w*pizza\w*|flammkuchen|\w*baguette\w*|bistro|\w*schiffchen|quiche)\b")

# Wasser: still, mit Kohlensäure (medium, classic, spritzig, sprudel) oder mit Geschmack.
WATER_STILL, WATER_SPARKLING, WATER_FLAVOURED, WATER_UNSPECIFIED = (
    "getraenke/wasser-still", "getraenke/wasser-sprudel", "getraenke/wasser-geschmack", "getraenke/wasser-sorte-offen")
_WATER = frozenset({WATER_STILL, WATER_SPARKLING, WATER_FLAVOURED})
# Kein reines Wasser: Limonaden, Tees, Energydrinks und Saftschorlen mit „Quelle“ oder „Wasser“ im Namen.
_NOT_WATER_SOFT = re.compile(r"\b(?:\w*tee|eistee|ice ?tea|\w*cola|cola\w*|limo\w*|\w*limonade|energy\w*|mate|tonic"
                             r"|bitter|ginger\w*|brause|\w*brause|kombucha|\w*kefir|\w*sirup|bubble|spezi|ace|mix)\b")
_NOT_WATER_JUICE = re.compile(r"\b(?:\w*saft|\w*schorle|\w*nektar|kokos ?wasser|kokoswasser|coconut water)\b")
_WATER_FLAVOUR = re.compile(
    r"\b(?:\w*geschmack|aroma\w*|fruity|fruit|frucht\w*|vitamin\w*|wellness|\w*zitrone\w*|zitronen\w*|limette\w*|lime"
    r"|lemon\w*|\w*apfel\w*|apple|pfirsich\w*|peach|kirsch\w*|cherry|birne\w*|holunder\w*|\w*beere\w*|\w*beeren\w*|berry"
    r"|grapefruit\w*|mango\w*|melon\w*|maracuja|orange\w*|melisse|minze|mint|ingwer\w*|gurke|rhabarber|koffein|focus|boneau"
    r"|pro ?aqua|focuswater|h2o|aquintell|rote fruechte|cranberry|ananas|kiwi|granatapfel|waldmeister"
    r"|zitrus\w*|citrus|blutorange\w*|johannisbeer\w*|erdbeer\w*|himbeer\w*)\b")
_WATER_STILL = re.compile(r"\b(?:still\w*|naturell\w*|naturelle|natur|nature|ohne kohlensaeure|ohne co2|sans gaz"
                          r"|non gazeuse|volvic|evian|vittel|fiji)\b")
_WATER_SPARKLING = re.compile(r"\b(?:medium|classic|klassik|klassisch|spritzig|sprudel\w*|gesprudelt\w*|mit kohlensaeure"
                              r"|kohlensaeurehaltig|sparkling|prickelnd\w*|petillante|gazeuse|perlend|mild|feinperlig)\b")
_WATER_TAGS = {WATER_FLAVOURED: {"flavored-waters", "flavoured-waters", "flavoured-mineral-waters"},
               WATER_STILL: {"still-waters", "still-mineral-waters", "non-carbonated-waters"},
               WATER_SPARKLING: {"sparkling-waters", "carbonated-waters", "sparkling-mineral-waters",
                                 "naturally-carbonated-waters"}}


class Category(NamedTuple):
    category_id: str
    category: str
    subcategory_id: str
    subcategory: str

    @property
    def path(self) -> str:
        return f"{self.category_id}/{self.subcategory_id}"


class Rule(NamedTuple):
    target: Category
    tags: tuple[str, ...]
    with_tags: tuple[str, ...]
    pattern: re.Pattern | None
    fallback: bool
    override: str  # "" | "main" (Namensteil vor mit/in/aus) | "full" (ganzer Name)
    yields: tuple[str, ...]


class ExtraRule(NamedTuple):
    source: str
    add: str
    tags: frozenset[str]
    pattern: re.Pattern | None
    frozen: bool
    vegan: bool


def normalize_text(value: str | None) -> str:
    return (value or "").casefold().translate(_TRANS)


def fold_text(value: str | None) -> str:
    """normalize_text plus ohne Akzente: „Crème fraîche“ → „creme fraiche“."""
    text = unicodedata.normalize("NFKD", normalize_text(value))
    return "".join(char for char in text if not unicodedata.combining(char))


def normalize_tag(tag: str) -> tuple[str, str]:
    """Liefert (Sprache, Segmenttext) eines OFF-Tags, z. B. ("en", "frozen-pizzas")."""
    text = normalize_text(tag).replace("_", "-").strip()
    lang, _, leaf = text.rpartition(":")
    return lang, leaf


def _override_scope(value) -> str:
    if value in (None, False):
        return ""
    if value is True or value == "main":
        return "main"
    if value == "full":
        return "full"
    raise ValueError(f"Unknown override scope: {value}")


@lru_cache(maxsize=1)
def taxonomy(path: Path = TAXONOMY_PATH) -> dict:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if payload.get("version") != 2:
        raise ValueError("Unsupported category taxonomy version")
    names, labels = {}, {}
    for category in payload["categories"]:
        labels[category["id"]] = category["name"]
        for sub in category["subcategories"]:
            names[f"{category['id']}/{sub['id']}"] = Category(category["id"], category["name"], sub["id"], sub["name"])
    rules = []
    for rule in payload["rules"]:
        if rule["target"] not in names:
            raise ValueError(f"Unknown rule target: {rule['target']}")
        for category_id in rule.get("yield", ()):
            if category_id not in labels:
                raise ValueError(f"Unknown yield category: {category_id}")
        pattern = re.compile(r"\b(?:" + rule["name"] + r")\b") if rule.get("name") else None
        rules.append(Rule(names[rule["target"]], tuple(rule.get("tags", ())), tuple(rule.get("with", ())), pattern,
                          bool(rule.get("fallback")), _override_scope(rule.get("override")),
                          tuple(rule.get("yield", ()))))
    for target in payload.get("alcohol_subcategories", []):
        if target not in names:
            raise ValueError(f"Unknown alcohol subcategory: {target}")
    frozen_subcategories = payload.get("frozen_subcategories", {})
    for source, target in frozen_subcategories.items():
        if source not in labels and source not in names or target not in names:
            raise ValueError(f"Unknown frozen subcategory mapping: {source} → {target}")
    extras = []
    for extra in payload.get("extra_rules", []):
        if extra["from"] not in labels and extra["from"] not in names or extra["add"] not in labels:
            raise ValueError(f"Unknown extra rule: {extra['from']} → {extra['add']}")
        extras.append(ExtraRule(extra["from"], extra["add"], frozenset(extra.get("tags", ())),
                                re.compile(r"\b(?:" + extra["name"] + r")\b") if extra.get("name") else None,
                                bool(extra.get("frozen")), bool(extra.get("vegan"))))
    return {"names": names, "labels": labels, "rules": rules, "extras": extras,
            "alcohol": frozenset(payload.get("alcohol_subcategories", [])),
            "frozen": frozenset(payload.get("frozen_markers", [])),
            "frozen_subcategories": frozen_subcategories,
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
        if result.category_id in {"kaese", "molkerei-eier"}:
            return names["vegan/vegane-alternativen"]
    return result


def _water(result: Category, text: str, leaves: frozenset[str]) -> Category:
    """Wasser genau einordnen; Limonaden, Schorlen und Kokoswasser sind kein Wasser."""
    if result.path not in _WATER:
        return result
    names = taxonomy()["names"]
    if _NOT_WATER_JUICE.search(text):
        return names["getraenke/saft"]
    if _NOT_WATER_SOFT.search(text):
        return names["getraenke/softdrinks"]
    if _WATER_FLAVOUR.search(text) or leaves & _WATER_TAGS[WATER_FLAVOURED]:
        return names[WATER_FLAVOURED]
    if _WATER_STILL.search(text):
        return names[WATER_STILL]
    if _WATER_SPARKLING.search(text):
        return names[WATER_SPARKLING]
    for path in (WATER_STILL, WATER_SPARKLING):
        if leaves & _WATER_TAGS[path]:
            return names[path]
    # Ohne Sortenangabe lässt sich aus einem Mineralwasser-Angebot kein Sprudelpreis ableiten.
    return names[WATER_UNSPECIFIED]


_CAT_FOOD_BRAND = re.compile(r"\b(?:whiskas|felix|sheba)\b")


def _finish(result: Category, text: str, leaves: frozenset[str]) -> Category:
    result = _water(result, text, leaves)
    if result.path == "tier/weitere" and _CAT_FOOD_BRAND.search(text):
        return taxonomy()["names"]["tier/katze"]
    if result.category_id == PRODUCE and _JUICE.search(_INGREDIENTS.split(text, maxsplit=1)[0]):
        result = taxonomy()["names"]["getraenke/saft"]
    return _vegan_guard(result, text)


def _name_match(texts: list[str], rules, category_id: str | None = None) -> Category | None:
    for text in texts:
        if not text:
            continue
        for rule in rules:
            if rule.pattern is None or rule.with_tags or (category_id and rule.target.category_id != category_id):
                continue
            if rule.pattern.search(text):
                return rule.target
    return None


def _compound_match(text: str, rules) -> Category | None:
    """Deutsche Komposita: das Grundwort steht hinten ("Blütenhonig" → "honig").

    Nur Endungen ab fünf Buchstaben, damit "Schwein" nicht als "Wein" gilt.
    """
    for token in re.findall(r"[a-z]+", text):
        for start in range(2, len(token) - 4):
            suffix = token[start:]
            for rule in rules:
                if rule.pattern is not None and not rule.with_tags and rule.pattern.fullmatch(suffix):
                    return rule.target
    return None


def _by_name(texts: list[str], rules) -> Category | None:
    """Hauptteil (ganze Wörter, dann Wortendung) vor dem vollen Namen und den Tag-Texten."""
    return _name_match(texts[:1], rules) or _compound_match(texts[0], rules) or _name_match(texts[1:], rules)


def _processed(texts: list[str], leaves: frozenset[str], positions: dict[str, int], rules,
               produce: Category) -> Category | None:
    """Gegenbeweis zu Obst & Gemüse: ein anderer Tag, ein anderes Namensmuster oder ein Getränke-Tag."""
    if _FRESH.search(texts[1]):
        return None
    if produce.subcategory_id == "salat-kraeuter" and not (
            _DRIED.search(texts[1]) or any("dried" in leaf or leaf == "spices" for leaf in leaves)):
        rules = [rule for rule in rules if rule.target.path != "vorrat/gewuerze"]
    best, best_rank = None, -1
    for rule in rules:
        if rule.target.category_id == PRODUCE or rule.fallback or not rule.tags or (
                rule.with_tags and not _has(leaves, rule.with_tags)):
            continue
        rank = _specificity(positions, rule.tags)
        if rank > best_rank:
            best, best_rank = rule.target, rank
    if best is not None:
        return best
    # Nur der Teil vor "mit/in/aus": „Soft-Tomaten mit Meersalz“ bleibt Gemüse.
    named = _name_match(texts[:1], [rule for rule in rules if rule.target.category_id != PRODUCE])
    if named is not None:
        return named
    for rule in rules:
        if rule.fallback and _has(leaves, rule.tags) and (not rule.with_tags or _has(leaves, rule.with_tags)):
            return rule.target
    return None


def _frozen_subcategory(texts: list[str], rules) -> Category:
    """Tiefkühlware ohne passenden Tiefkühl-Tag: Unterkategorie aus dem Namen ableiten."""
    data = taxonomy()
    names = data["names"]
    named = _name_match(texts, rules, "tiefkuehl")
    if named is not None and named.path != "tiefkuehl/weitere":
        return named
    if _FROZEN_PIZZA.search(texts[0]):
        return names["tiefkuehl/pizza"]
    natural = _by_name(texts, [rule for rule in rules if rule.target.category_id != "tiefkuehl"])
    if natural is not None:
        mapping = data["frozen_subcategories"]
        target = mapping.get(natural.path) or mapping.get(natural.category_id)
        if target:
            return names[target]
    return names["tiefkuehl/weitere"]


def _parse(tags: list[str] | None, name: str | None):
    full = fold_text(name)
    parsed = [normalize_tag(tag) for tag in tags or [] if isinstance(tag, str)]
    positions = {leaf: index for index, (_, leaf) in enumerate(parsed) if leaf}
    leaves = frozenset(positions)
    frozen = bool(leaves & taxonomy()["frozen"]) or bool(_FROZEN_NAME.search(full))
    return full, parsed, positions, leaves, frozen


def classify(tags: list[str] | None, name: str | None = "") -> Category:
    """Hauptkategorie und Unterkategorie aus OFF-Kategorie-Tags und Artikelname."""
    data = taxonomy()
    rules = data["rules"]
    full, parsed, positions, leaves, frozen = _parse(tags, name)
    if frozen:
        # Ein Tiefkühl-Hinweis im Namen zählt wie der OFF-Tag "frozen-foods" (für "with"-Regeln).
        leaves = leaves | {"frozen-foods"}
    main = _INGREDIENTS.split(full, maxsplit=1)[0]
    # Auch Tags mit englischem Präfix tragen bei OFF oft deutschen Text ("en:Konserven").
    texts = [main, full, *(leaf.replace("-", " ") for _, leaf in parsed if leaf)]

    # Eindeutige Produktwörter („Balea“, „Puddingpulver“, „Rinderfond“) schlagen falsche OFF-Tags.
    if not frozen:
        for rule in rules:
            if rule.override and rule.pattern.search(full if rule.override == "full" else main):
                return _finish(rule.target, full, leaves)

    best, best_rank = None, -1
    for rule in rules:
        if rule.fallback or not rule.tags or (rule.with_tags and not _has(leaves, rule.with_tags)):
            continue
        if frozen and rule.target.category_id != "tiefkuehl":
            continue
        rank = _specificity(positions, rule.tags)
        if rank > best_rank:
            best, best_rank = rule, rank
    if best is not None:
        result = best.target
        if result.category_id == PRODUCE:
            result = _processed(texts, leaves, positions, rules, result) or result
        elif best.yields:
            # Sammel-Tags wie "dairies": ein klarer Name aus verwandten Gängen gewinnt („Gouda“ → Käse).
            yielded = _name_match(texts[:1], [rule for rule in rules if rule.target.category_id in best.yields])
            if yielded is not None:
                return _finish(yielded, full, leaves)
        # Verfeinern nur mit dem Namensteil vor "mit/in/aus" und den Tag-Texten, nicht mit Zutaten.
        refined = _name_match([texts[0], *texts[2:]], rules, result.category_id)
        result = refined or result
        if frozen and result.path == "tiefkuehl/weitere":
            result = _frozen_subcategory(texts, rules)
        return _finish(result, full, leaves)
    if frozen:
        return _finish(_frozen_subcategory(texts, rules), full, leaves)

    named = _by_name(texts, rules)
    if named is not None and named.category_id == PRODUCE:
        named = _processed(texts, leaves, positions, rules, named) or named
    if named is not None:
        return _finish(named, full, leaves)
    for rule in rules:
        if rule.fallback and _has(leaves, rule.tags) and (not rule.with_tags or _has(leaves, rule.with_tags)):
            return _finish(rule.target, full, leaves)
    return data["names"]["sonstiges/sonstiges"]


def extra_categories(result: Category, tags: list[str] | None = None, name: str | None = "") -> list[str]:
    """Weitere Gänge (Kategorienamen wie products.category) für einen schon eingeordneten Artikel.

    Regeln in data/categories.json ("extra_rules"): "from" ist eine Kategorie oder Unterkategorie,
    "add" der zusätzliche Gang. Mit "tags"/"name" muss ein Tag oder der Name passen, mit "frozen"
    muss der Artikel tiefgekühlt sein, mit "vegan" muss der Name vegan/vegetarisch sagen.
    """
    data = taxonomy()
    full, _, _, leaves, frozen = _parse(tags, name)
    added = set()
    for extra in data["extras"]:
        if extra.source not in {result.category_id, result.path} or extra.add == result.category_id:
            continue
        if extra.frozen and not frozen:
            continue
        if extra.vegan and not _VEGAN.search(full):
            continue
        if (extra.tags or extra.pattern) and not (
                leaves & extra.tags or (extra.pattern is not None and extra.pattern.search(full))):
            continue
        added.add(extra.add)
    return [data["labels"][category_id] for category_id in data["order"] if category_id in added]


def is_alcoholic(result: Category) -> bool:
    return result.path in taxonomy()["alcohol"]
