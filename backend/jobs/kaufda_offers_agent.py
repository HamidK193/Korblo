"""Agent: aktuelle Prospektangebote von kaufDA (Basics-Typen und alle übrigen Angebote mit Packung).

Fragt pro Kette einmal je Suchbegriff ab (gebremst): die `query`-Begriffe aus data/product_types.json
plus die breiten Begriffe aus data/kaufda_queries.json. Liest die Angebote mit dem vorhandenen Parser
und berechnet die Packung aus dem Grundpreis.

- Erfüllt ein Angebot eine Produkttyp-Regel, hängt es wie bisher am Typ (`comparison_key` `type:<id>`).
- Alle anderen Angebote mit Packung werden Katalogartikel: Gibt es ein geprüftes GTIN-Produkt mit
  gleichem `family_key` und gleicher Größe (±2 %), hängt der Preis direkt an dessen Artikel (mit Bild;
  bei Barcode-Dubletten gewinnt der Artikel mit Bild). Sonst entsteht je Familie + Größe ein Produkt
  `offer_<hash>` mit einem Artikel, den sich alle Ketten teilen.
- Ohne Packung, mit „ab …“-Preis, unplausibler Menge oder ohne Lebensmittel-/Drogerie-Kategorie fällt
  ein Angebot weg; der Bericht zählt die Gründe.

Betreiberentscheidung vom 08.12.2026 (memory.md): kaufDA-Angebote werden in der
Testphase wie andere Quellen öffentlich angezeigt.

    python kaufda_offers_agent.py            # schreibt (Service-Rolle nötig)
    PRICEFUCHS_DRY_RUN=1 python kaufda_offers_agent.py   # nur zählen (ohne Katalogabgleich)
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import time
from collections import Counter, defaultdict
from datetime import UTC, datetime
from decimal import Decimal, InvalidOperation
from typing import Any
from urllib.parse import unquote, urlparse

from agent_common import (
    ROOT, Terminated, close_stale_runs, drop_missing_columns, finish_update_run, install_sigterm_handler,
    is_dry_run, load_dotenv, require_client, start_update_run,
)
from catalog_identity import package_key, parse_package, stable_id
from category_taxonomy import classify, extra_categories, normalize_text, taxonomy
from kaufda_check import KAUFDA_RETAILERS
from price_checks import correction_counts, sanitize_observation
from price_update_job import ProductSeed, fetch_kaufda_html, parse_kaufda_offers
from product_names import clean_product_name, family_key
from product_types import match_type, product_types

RUN_SOURCE = "kaufDA Angebote"
SOURCE = "kaufDA Angebot"
DELAY_SECONDS = float(os.getenv("KAUFDA_DELAY_SECONDS", "1.5"))
# Höchstens so viele Seiten je Lauf; geplant sind 9 Ketten × Suchbegriffe ≤ 90 % davon (Test).
MAX_REQUESTS = int(os.getenv("KAUFDA_MAX_REQUESTS", "950"))
OFFERS_PER_PAGE = 40
QUERIES_FILE = ROOT / "data" / "kaufda_queries.json"
UNIT_PRICE = re.compile(r"1\s*(kg|l|liter|st(?:ü|ue)ck|stk\.?)\s*=\s*(\d+(?:[.,]\d+)?)", re.I)
# Aldi Süd schreibt den Grundpreis als „kg-Preis 9.98“ bzw. „l-Preis 1.29“.
UNIT_PRICE_LABEL = re.compile(r"\b(kg|l|liter|st(?:ü|ue)ck|stk)-?preis:?\s*(\d+(?:[.,]\d+)?)", re.I)
EURO = re.compile(r"(\d+[.,]\d{2})\s*€")
# „ab 0,88 €“: Der Parser nimmt dann einen anderen Betrag (oft die UVP) als Preis.
PRICE_FROM = re.compile(r"^\s*ab\s+\d", re.I)
COMMON_SIZES = [50, 75, 80, 100, 125, 150, 175, 180, 185, 190, 195, 200, 225, 250, 300, 330, 350, 375, 400,
                450, 500, 600, 700, 750, 800, 900, 1000, 1250, 1500, 2000, 2500, 3000, 5000, 6000, 9000, 10000,
                12000]
# Grenzen für Angebote ohne Produkttyp (Grundpreis je kg/l bzw. Stück, Packungsinhalt).
UNIT_PRICE_RANGE = {"g": (Decimal("0.10"), Decimal("250")), "ml": (Decimal("0.10"), Decimal("250")),
                    "each": (Decimal("0.01"), Decimal("100"))}
TOTAL_RANGE = {"g": (Decimal(10), Decimal(30000)), "ml": (Decimal(10), Decimal(30000)),
               "each": (Decimal(1), Decimal(200)), "wash": (Decimal(1), Decimal(200)),
               "roll": (Decimal(1), Decimal(100)), "bag": (Decimal(1), Decimal(500))}
MULTIPACK_SINGLES = [Decimal(v) for v in (330, 355, 500, 250, 200, 1000, 750, 1500)]  # ml je Flasche/Dose
# Markenregel: Steht eine Marke im Katalog fast nur in einer Hauptkategorie, zählt die (Lindt → Süßes).
BRAND_PRIOR_MIN = 5
BRAND_PRIOR_SHARE = 0.8
SIZE_TOLERANCE = Decimal("0.02")  # gleiche Größe beim Katalogabgleich: ±2 %
NOT_GROCERY = "sonstiges"
INGREDIENTS = re.compile(r"\s+(?:mit|in|aus)\s+", re.I)


def matches_unit_price(total: Decimal, price: Decimal | None, per: Decimal | None) -> bool:
    """Ergibt diese Menge den angegebenen Grundpreis (auf Cent gerundet)? Ohne Preis: immer ja."""
    if price is None or per is None or total <= 0:
        return True
    return abs(price / total * 1000 - per) <= Decimal("0.0051")


def snap(amount: Decimal, unit: str = "g", price: Decimal | None = None, per: Decimal | None = None) -> Decimal:
    """Rundet eine aus dem Grundpreis berechnete Menge auf eine übliche Packungsgröße.

    Der Grundpreis ist auf Cent gerundet, die berechnete Menge darum etwas krumm: erst übliche Größen (±3 %),
    dann Kästen und Mehrfachpackungen (24 × 0,33 l, 6 × 0,355 l; ±1 %), dann runde Werte (±1,5 %:
    3993 g → 4 kg, 6497 g → 6,5 kg). Sonst ganze Gramm bzw. Milliliter.
    Mit Preis und Grundpreis zählen nur Größen, die genau diesen Grundpreis ergeben: 3,99 € bei 2,02 €/l
    sind 6 × 0,33 l (1,98 l), keine 2-l-Flasche (das wären 2,00 €/l).
    """
    def fits(size) -> bool:
        return matches_unit_price(Decimal(size), price, per)

    near = [size for size in COMMON_SIZES if abs(amount - size) <= Decimal(size) * Decimal("0.03") and fits(size)]
    if near:  # die nächste übliche Größe: 195 g bleibt 195 g und wird nicht 190 g
        return Decimal(min(near, key=lambda size: abs(amount - size)))
    if unit == "ml":
        for single in MULTIPACK_SINGLES:
            count = (amount / single).to_integral_value()
            if 2 <= count <= 24 and abs(amount - count * single) <= amount * Decimal("0.01") and fits(count * single):
                return count * single
    step = 50 if amount >= 1000 else 10 if amount >= 100 else 1
    rounded = (amount / step).to_integral_value() * step
    if abs(amount - rounded) <= amount * Decimal("0.015") and fits(rounded):
        return rounded
    return amount.quantize(Decimal("1"))


def display_size(amount: Decimal, unit: str) -> str:
    """Lesbare Packungsgröße: 1250 ml → „1,25 l“, 500 g → „500 g“, 10 Stück."""
    if unit == "each":
        return f"{amount.normalize():f} Stück"
    big, small = ("kg", "g") if unit == "g" else ("l", "ml")
    if amount >= 1000:
        value = (amount / 1000).normalize()
        return f"{value:f}".replace(".", ",") + f" {big}"
    return f"{amount.normalize():f} {small}"


# Packungstext für die Anzeige (Betreiberentscheidungen 10. und 11.12.2026, gilt für alle Produkte): Der Grundpreis
# liefert nur die Gesamtmenge. Mehrfachpackungen und Kästen stehen immer mit ihrer Aufteilung da („6 × 1 l“,
# „20 × 0,5 l“), nie als „12 l (Kasten)“ oder „2 l (Mehrfachpackung)“. Zuerst gilt, was der Name sagt („6 x 1,5 l“,
# „4er“), dann eine eindeutige Rechnung (7,92 l sind 24 × 0,33 l), sonst die übliche Kastenform im deutschen Handel
# (CASE_SPLITS: 6 l Limo → 6 × 1 l, 9 l Wasser → 6 × 1,5 l, 10 l Spezi → 20 × 0,5 l).
DRINK_CATEGORY = "getraenke"
CASE_FROM = Decimal(6000)
BEER = re.compile(r"bier|beer|pils|helles|\bhell\b|weizen|lager|märzen|maerzen|radler", re.I)
WINE = re.compile(r"wein(?!brand|essig|gummi|traube|blatt|schorle)|sekt\b|prosecco", re.I)
NOT_A_CASE = re.compile(r"fass|fässchen|kanister|bag.?in.?box|\bkeg\b", re.I)
NAME_SPLIT = re.compile(r"(\d{1,2})\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)\b", re.I)
NAME_COUNT = re.compile(r"\b(\d{1,2})(?:er\b|\s*-?\s*pack\b)", re.I)
SPLIT_TOLERANCE = Decimal("0.03")
PACK_COUNTS = {4, 6, 8, 10, 12, 20, 24}  # übliche Getränkepackungen; 7 × 0,25 l gibt es nicht
# Übliche Kästen und Mehrfachpackungen, wenn die Rechnung mehrere Aufteilungen zulässt: (Flasche in ml, Anzahlen),
# in dieser Reihenfolge versucht. Bier gibt es selten in Literflaschen, darum zuerst 0,5 l und 0,33 l.
CASE_SPLITS = [(1000, {6, 12}), (1500, {6}), (500, {4, 6, 8, 12, 20, 24}), (750, {6, 12}), (330, {4, 6, 24}),
               (250, {6, 12, 24})]
BEER_SPLITS = [(500, {4, 6, 8, 12, 20, 24}), (330, {4, 6, 20, 24}), (250, {6, 12, 24})]
# Krumme Gesamtmengen aus kleinen Flaschen und Dosen (6,93 l = 21 × 0,33 l): dann ist die Rechnung eindeutig.
ODD_SINGLES = [Decimal(330), Decimal(355)]


def litres(amount_ml: Decimal) -> str:
    """Flaschengröße wie auf dem Etikett: 330 ml → „0,33 l“."""
    return f"{(amount_ml / 1000).normalize():f}".replace(".", ",") + " l"


def split_label(count: Decimal, single: Decimal, unit: str, drink: bool) -> str:
    size = litres(single) if drink and unit == "ml" else display_size(single, unit)
    return f"{count.normalize():f} × {size}"


def name_split(name: str, total: Decimal, unit: str, drink: bool) -> str | None:
    """Aufteilung aus dem Namen („Wasser 6 x 1,5 l“, „Joghurt 4er“), wenn sie zur Gesamtmenge passt."""
    match = NAME_SPLIT.search(name)
    if match:
        package = parse_package(f"{match[1]} x {match[2]} {match[3]}")
        if package and package["unit"] == unit:
            count, single = Decimal(package["count"]), Decimal(package["amount"])
            if count >= 2 and abs(count * single - total) <= total * SPLIT_TOLERANCE:
                return split_label(count, single, unit, drink)
    match = NAME_COUNT.search(name)
    if match and 2 <= int(match[1]) <= 48:
        count = Decimal(match[1])
        single = total / count
        sizes = [Decimal(size) for size in COMMON_SIZES] + MULTIPACK_SINGLES
        nice = min(sizes, key=lambda size: abs(size - single))
        if abs(nice - single) <= nice * SPLIT_TOLERANCE:
            return split_label(count, nice, unit, drink)
    return None


def common_split(total: Decimal, splits) -> tuple[Decimal, Decimal] | None:
    """Erste übliche Aufteilung, die genau aufgeht: (Anzahl, Flasche in ml)."""
    for single, counts in splits:
        count = total / single
        if count == count.to_integral_value() and int(count) in counts:
            return count, Decimal(single)
    return None


def pack_label(package: dict, name: str, drink: bool) -> str:
    """Angezeigte Packung: „6 × 1,5 l“ bei Mehrfachpackungen und Kästen, sonst die Menge („500 g“, „2 l“).

    Menge, Stückzahl und Quellbezüge bleiben unverändert; es ändert sich nur der Text. Krumme Mengen aus älteren
    Läufen („7,931 l“) werden wie neue auf die übliche Größe gerundet. Gesamtmengen, die es als einzelne Flasche
    gibt (1,5 l, 2 l Cola), bleiben stehen; Bier gibt es nicht in 2-l-Flaschen. Ein Kasten steht nie als „12 l“
    da, sondern als „12 × 1 l“.
    """
    original = package.get("original") or ""
    unit = package.get("unit")
    if unit not in {"g", "ml"} or int(package.get("count") or 1) != 1:
        return original
    try:
        raw = Decimal(str(package["total"]))
    except (InvalidOperation, KeyError, TypeError):
        return original
    if raw <= 0:
        return original
    # Genau aufgehende Mehrfachpackungen (1,98 l = 6 × 0,33 l) hat der Import schon am Grundpreis geprüft;
    # nur krumme Altwerte („7,931 l“) werden gerundet.
    exact = unit == "ml" and any(raw % single == 0 and 2 <= raw / single <= 24 for single in MULTIPACK_SINGLES)
    total = raw if exact else snap(raw, unit)
    plain = display_size(total, unit) if total != raw or "(" in original else original
    split = name_split(name, total, unit, drink)
    if split:
        return split
    if not drink or unit != "ml" or NOT_A_CASE.search(name):
        return plain
    pairs = [(single, total / single) for single in MULTIPACK_SINGLES
             if total % single == 0 and total / single in PACK_COUNTS]
    if len(pairs) == 1 and total not in COMMON_SIZES:
        return split_label(pairs[0][1], pairs[0][0], unit, drink)
    if WINE.search(name) and total >= 4500 and total % 750 == 0 and total / 750 <= 24:
        return split_label(total / 750, Decimal(750), unit, drink)
    beer = BEER.search(name) is not None
    if total >= CASE_FROM or (beer and 1000 < total != 5000):
        found = common_split(total, BEER_SPLITS if beer else CASE_SPLITS)
        if found:
            return split_label(found[0], found[1], unit, drink)
    if total not in COMMON_SIZES:
        for single in ODD_SINGLES:
            count = total / single
            if count == count.to_integral_value() and 2 <= count <= 24:
                return split_label(count, single, unit, drink)
    return plain


def package_from_offer(texts: list[str], price: Decimal) -> tuple[dict | None, Decimal | None, str | None]:
    """Packung, Grundpreis und Grundpreis-Einheit aus den Angebotstexten."""
    for text in texts:
        match = UNIT_PRICE.search(text) or UNIT_PRICE_LABEL.search(text)
        if not match:
            continue
        try:
            per = Decimal(match[2].replace(",", "."))
        except InvalidOperation:
            continue
        if per <= 0:
            continue
        kind = match[1].lower()
        if kind in {"kg", "l", "liter"}:
            unit, label = ("g", "kg") if kind == "kg" else ("ml", "l")
            amount = snap(price / per * 1000, unit, price, per)
        else:
            unit, label = "each", "Stück"
            amount = (price / per).quantize(Decimal("1"))
        if amount <= 0:
            continue
        original = f"{amount} {'Stück' if unit == 'each' else unit}"
        package = parse_package(original)
        if package:
            package["original"] = display_size(amount, unit)
            return package, per, label
    for text in texts:
        package = parse_package(text)
        if package:
            return package, None, None
    return None, None, None


def regular_price(texts: list[str], price: Decimal) -> Decimal | None:
    """Zweiter Eurobetrag (UVP oder alter Preis), wenn er über dem Angebotspreis liegt."""
    values = []
    for text in texts:
        if "1 kg" in text or "1 l" in text.lower():
            continue
        for match in EURO.finditer(text):
            values.append(Decimal(match[1].replace(",", ".")))
    higher = [value for value in values[1:] if value > price]
    return higher[0] if higher else None


def clean_name(name: str) -> str:
    """kaufDA setzt Marke und Titel zusammen; „Coca-Cola Coca-Cola“ wird zu „Coca-Cola“."""
    words = name.split()
    half = len(words) // 2
    if len(words) % 2 == 0 and half and words[:half] == words[half:]:
        return " ".join(words[:half])
    return " ".join(words)


def seed(kind) -> ProductSeed:
    return ProductSeed(id=kind.id, name=kind.name, category="", package_size="", search_terms=[kind.query],
                       barcodes=[])


def query_seed(query: str) -> ProductSeed:
    """Suchbegriff ohne Produkttyp (data/kaufda_queries.json); der Parser braucht nur Name und ID."""
    return ProductSeed(id="kaufda_query", name=query, category="", package_size="", search_terms=[query],
                       barcodes=[])


def extra_queries(path=QUERIES_FILE) -> list[str]:
    """Breite Suchbegriffe zusätzlich zu den Produkttypen (data/kaufda_queries.json)."""
    payload = json.loads(path.read_text(encoding="utf-8"))
    if payload.get("version") != 1:
        raise ValueError("Unsupported kaufDA query file version")
    return [query.strip() for query in payload["queries"] if isinstance(query, str) and query.strip()]


def planned_queries() -> dict[str, list]:
    """Suchbegriff → Produkttypen; die Zusatzbegriffe ohne Typ hängen hinten an (ohne Dubletten)."""
    queries: dict[str, list] = {}
    for kind in product_types():
        queries.setdefault(kind.query, []).append(kind)
    known = {query.casefold() for query in queries}
    for query in extra_queries():
        if query.casefold() not in known:
            known.add(query.casefold())
            queries[query] = []
    return queries


def size_key(package: dict) -> str:
    """Größe wie in den Apps (web/src/families.ts sizeKey): Gesamtmenge + Einheit, z. B. „250 g“."""
    total = Decimal(str(package["total"])).quantize(Decimal("0.001")).normalize()
    return f"{total:f} {package['unit']}"


def same_size(left: dict | None, right: dict | None) -> bool:
    """Gleiche Einheit und Gesamtmenge bis auf ±2 % (aus dem Grundpreis berechnete Mengen sind gerundet)."""
    if not left or not right or left.get("unit") != right.get("unit"):
        return False
    try:
        a, b = Decimal(str(left["total"])), Decimal(str(right["total"]))
    except (InvalidOperation, KeyError, TypeError):
        return False
    return a > 0 and b > 0 and abs(a - b) <= max(a, b) * SIZE_TOLERANCE


def offer_product_id(family: str, size: str) -> str:
    """Stabile Produkt-ID je Familie + Größe: dasselbe Angebot bei mehreren Ketten teilt ein Produkt."""
    return "offer_" + hashlib.sha256(f"{family}|{size}".encode()).hexdigest()[:16]


def plausible(package: dict, per: Decimal | None) -> bool:
    """Grenzen für Angebote ohne Produkttyp: keine 2-g-Packungen, keine 900-€-Kilopreise."""
    unit = package.get("unit")
    if unit not in TOTAL_RANGE:
        return False
    total = Decimal(str(package["total"]))
    low, high = TOTAL_RANGE[unit]
    if not low <= total <= high:
        return False
    if per is not None and unit in UNIT_PRICE_RANGE:
        low, high = UNIT_PRICE_RANGE[unit]
        return low <= per <= high
    return True


def grocery_category(name: str, query: str | None):
    """Kategorie aus dem Namen; reine Markennamen („Pepsi“, „Jacobs Krönung“) mit dem Suchbegriff der Seite.

    Zuerst zählt der Name vor „mit/in/aus“, dann dieser Teil mit dem Suchbegriff, zuletzt der ganze Name:
    „Pommersche mit Schnittlauch“ auf der Seite „Wurst“ ist Wurst, kein Kraut. Was auch dann „Sonstiges“
    bleibt (Akkuschrauber, Socken), ist kein Supermarktartikel: None.
    """
    main = INGREDIENTS.split(name, maxsplit=1)[0]
    for text in (main, f"{main} {query}" if query else None, name):
        if text:
            result = classify([], text)
            if result.category_id != NOT_GROCERY:
                return result
    return None


def observation_row(row: dict, *, observation_id: str, offer_ref: str, product_id: str, article_id: str,
                    shown, price: Decimal, per: Decimal | None, unit: str | None, regular: Decimal | None,
                    retailer_id: str, retailer_name: str, texts: list[str]) -> dict[str, Any]:
    return {
        "id": observation_id,
        "product_id": product_id, "article_id": article_id, "retailer_id": retailer_id, "store_id": None,
        "product_name": shown.name, "brand_name": shown.brand,
        "brand_type": row.get("brand_type") or "unknown", "retailer_name": retailer_name,
        "price": str(price), "currency": "EUR",
        "unit_price": str(per) if per is not None else None, "unit": unit,
        "observed_at": row["observed_at"], "valid_from": row.get("valid_from"),
        "valid_until": row.get("valid_until"),
        "offer_type": "app_discount" if row.get("requires_app") else "sale",
        "requires_app": bool(row.get("requires_app")), "app_name": row.get("app_name"),
        "coupon_activation_required": bool(row.get("coupon_activation_required")),
        "is_personalized": bool(row.get("is_personalized")),
        "regular_price": str(regular) if regular else None,
        "source": SOURCE, "source_url": row["source_url"], "source_license": "unknown",
        "source_ref": offer_ref, "price_basis": "pack", "country_code": "DE",
        "region": None, "location_label": None, "location_source_ref": None,
        "confidence": 0.7, "is_public": True, "review_reasons": [],
        "raw_payload": {"texts": texts[:20], "kaufda_query": row.get("_query")},
    }


def is_drink(name: str, query: str | None) -> bool:
    category = grocery_category(name.replace("\xad", ""), query)
    return category is not None and category.category_id == DRINK_CATEGORY


def untyped_record(row: dict, name: str, package: dict, per: Decimal | None, unit: str | None,
                   price: Decimal, texts: list[str], article_ref: str, offer_ref: str,
                   retailer_id: str, retailer_name: str) -> dict[str, Any] | str:
    """Angebot ohne Produkttyp → Produkt + Artikel je Familie und Größe, oder ein Grund zum Verwerfen."""
    if any(PRICE_FROM.match(text) for text in texts):
        return "price_from"
    if not plausible(package, per):
        return "implausible_package"
    # Weiche Trennstriche („Pommer\xadsche“) nur für Anzeige und Einordnung entfernen; die Quell-IDs
    # bleiben am Rohnamen.
    display = name.replace("\xad", "")
    category = grocery_category(display, row.get("_query"))
    if category is None:
        return "not_grocery"
    package = {**package, "original": pack_label(package, display, category.category_id == DRINK_CATEGORY)}
    shown = clean_product_name(display, row.get("brand_name"), subcategory=category.subcategory,
                               brand_type=row.get("brand_type"))
    family = family_key(shown.name, shown.brand)
    if not family:
        return "no_family"
    size = size_key(package)
    product_id = offer_product_id(family, size)
    family_ref = f"family:{family}|{size}"
    article_id = stable_id("kaufda-family-article", family_ref)
    product = {
        "id": product_id, "name": shown.name[:240], "category": category.category,
        "subcategory": category.subcategory, "extra_categories": extra_categories(category, [], display),
        "basic_type": None, "package_size": package["original"][:60],
        "search_terms": sorted({term for term in (display[:240], shown.name[:240]) if term}), "barcodes": [],
    }
    # Ein Artikel je Familie + Größe für alle Ketten: Katalog und Apps zeigen ihn einmal mit allen Preisen.
    # comparison_key bleibt leer: Der gemeinsame Artikel fasst die Preise schon zusammen, und die Apps lesen
    # aus comparison_key nur „gtin:“ (Barcode) bzw. „type:“ (Basics).
    article = {
        "id": article_id, "product_id": product_id, "product_type": category.category, "source": SOURCE,
        "source_product_ref": family_ref, "gtin": None, "name": shown.name[:240],
        "brand_name": shown.brand, "family_key": family, "brand_type": row.get("brand_type") or "unknown",
        "package": package, "comparison_key": None, "review_status": "verified",
        "review_reasons": [], "evidence_url": row["source_url"],
        "automatic_values": {"verified_by": "kaufda_offers_agent", "origin": "kaufda_offer_family",
                             "category": category.category, "source_name": display[:240],
                             "source_brand": row.get("brand_name"), "source_ref": article_ref,
                             "package_from_unit_price": per is not None},
    }
    observation = observation_row(
        row, observation_id=stable_id("kaufda-offer", offer_ref), offer_ref=offer_ref, product_id=product_id,
        article_id=article_id, shown=shown, price=price, per=per, unit=unit, regular=regular_price(texts, price),
        retailer_id=retailer_id, retailer_name=retailer_name, texts=texts)
    corrections = sanitize_observation(observation, package, quantity_reliable=False)
    return {"kind": "untyped", "type": None, "family_key": family, "package": package, "product": product,
            "article": article, "observation": observation, "corrections": corrections}


def offer_records(rows: list[dict], retailer_id: str, retailer_name: str,
                  dropped: dict[str, set] | None = None) -> list[dict[str, Any]]:
    """Wandelt geparste Angebote in Artikel und Preisbeobachtungen (Produkttyp oder Katalogartikel).

    `dropped` sammelt je Grund die verworfenen Angebote (Kette, Name, Preis, Enddatum), damit dasselbe
    Angebot auf mehreren Suchseiten nur einmal zählt.
    """
    records = []
    for row in rows:
        texts = row["raw_payload"]["texts"]
        price = Decimal(str(row["price"]))
        package, per, unit = package_from_offer(texts, price)
        kind = match_type(row["product_name"], package)
        name = clean_name(row["product_name"])
        offer_key = (retailer_id, name, str(price), row.get("valid_until"))
        if package is None:
            if dropped is not None:
                dropped.setdefault("no_package", set()).add(offer_key)
            continue
        # Gleiche Namen gibt es in mehreren Größen (Cola 0,33 l / 1,25 l) und jede Woche neu:
        # Packung, Preis und Gültigkeit gehören deshalb in die eindeutigen Quellbezüge.
        article_ref = f"{retailer_id}:{normalize_text(name)}:{package_key(package)}"
        offer_ref = f"{article_ref}:{price}:{row.get('valid_until')}"
        if kind is not None:
            drink = package.get("unit") == "ml" and is_drink(name, row.get("_query"))
            package = {**package, "original": pack_label(package, name, drink)}
        if kind is None:
            record = untyped_record(row, name, package, per, unit, price, texts, article_ref, offer_ref,
                                    retailer_id, retailer_name)
            if isinstance(record, str):
                if dropped is not None:
                    dropped.setdefault(record, set()).add(offer_key)
                continue
            records.append({**record, "offer_key": offer_key})
            continue
        article_id = stable_id("kaufda-article", article_ref)
        regular = regular_price(texts, price)
        # Die Quellbezüge oben bleiben am Rohnamen hängen; angezeigt wird der bereinigte Name.
        shown = clean_product_name(name, row.get("brand_name"), brand_type=row.get("brand_type"))
        article = {
            "id": article_id, "product_id": kind.id, "product_type": kind.id, "source": SOURCE,
            "source_product_ref": article_ref, "gtin": None, "name": shown.name,
            "brand_name": shown.brand, "family_key": family_key(shown.name, shown.brand), "brand_type": row.get("brand_type") or "unknown",
            "package": package, "comparison_key": f"type:{kind.id}", "review_status": "verified",
            "review_reasons": [], "evidence_url": row["source_url"],
            "automatic_values": {"verified_by": "kaufda_offers_agent", "product_type": kind.id, "source_name": name[:240],
                                 "source_brand": row.get("brand_name"),
                                 "package_from_unit_price": per is not None},
        }
        observation = observation_row(
            row, observation_id=stable_id("kaufda-offer", offer_ref), offer_ref=offer_ref, product_id=kind.id,
            article_id=article_id, shown=shown, price=price, per=per, unit=unit, regular=regular,
            retailer_id=retailer_id, retailer_name=retailer_name, texts=texts)
        # Die Packung ist aus dem Grundpreis berechnet, also keine unabhängig gelesene Menge: passt der
        # Grundpreis nicht zu Preis ÷ Packung (z. B. gerundete Stückzahl), fällt er weg.
        corrections = sanitize_observation(observation, package, quantity_reliable=False)
        records.append({"kind": "typed", "type": kind.id, "product": None, "article": article,
                        "observation": observation, "corrections": corrections, "offer_key": offer_key})
    return records


def collect(fetch=fetch_kaufda_html, sleep=time.sleep) -> tuple[list[dict], dict]:
    """Alle Ketten × Suchbegriffe; jede Seite einmal laden, für alle passenden Typen auswerten."""
    queries = planned_queries()
    records, errors, requests_made, not_found = {}, [], 0, 0
    incomplete: set[str] = set()
    per_type: dict[str, int] = {}
    dropped: dict[str, set] = {}
    only = {item.strip() for item in os.getenv("KAUFDA_ONLY", "").split(",") if item.strip()}
    for retailer_id, (retailer_name, slug) in KAUFDA_RETAILERS.items():
        if only and retailer_id not in only:
            continue
        for query, kinds in queries.items():
            if requests_made >= MAX_REQUESTS:
                incomplete.add(retailer_id)
                break
            try:
                url, html = fetch(slug, query)
            except Exception as error:  # noqa: BLE001 - einzelne Seiten dürfen fehlen
                status = getattr(getattr(error, "response", None), "status_code", None)
                if status == 404:
                    not_found += 1  # kaufDA kennt den Begriff für diese Kette nicht
                else:
                    errors.append({"retailer": retailer_id, "query": query, "error": type(error).__name__,
                                   "status": status})
                    incomplete.add(retailer_id)
                requests_made += 1
                sleep(DELAY_SECONDS)
                continue
            requests_made += 1
            rows = parse_kaufda_offers(product=seed(kinds[0]) if kinds else query_seed(query),
                                       retailer_id=retailer_id, retailer_name=retailer_name,
                                       source_url=url, html=html, limit=OFFERS_PER_PAGE)
            for row in rows:
                row["_query"] = query
            for record in offer_records(rows, retailer_id, retailer_name, dropped):
                records[record["observation"]["id"]] = record
            sleep(DELAY_SECONDS)
    for record in records.values():
        if record["kind"] == "typed":
            per_type[record["type"]] = per_type.get(record["type"], 0) + 1
    retailers = sorted({record["observation"]["retailer_id"] for record in records.values()})
    checks = correction_counts(Counter(c for record in records.values() for c in record["corrections"]))
    kinds = Counter(record["kind"] for record in records.values())
    # Ein Angebot, das auf einer anderen Suchseite übernommen wurde, zählt nicht als verworfen.
    kept = {record["offer_key"] for record in records.values()}
    summary = {"requests": requests_made, "planned_queries": len(queries), "offers": len(records),
               "typed": kinds.get("typed", 0), "untyped": kinds.get("untyped", 0),
               # Verschiedene Familien + Größen; ohne Katalogabgleich (Probelauf) wäre das je ein neues Produkt.
               "untyped_families": len({r["product"]["id"] for r in records.values() if r["kind"] == "untyped"}),
               "dropped": {reason: len(items - kept) for reason, items in sorted(dropped.items())},
               "not_found": not_found, "price_checks": checks,
               "errors": errors[:50], "error_count": len(errors),
               "complete_retailers": [retailer for retailer in retailers if retailer not in incomplete],
               "types_with_offers": len(per_type), "per_type": dict(sorted(per_type.items())), "retailers": retailers}
    return list(records.values()), summary


def catalog_candidates(client, families: list[str]) -> dict[str, list[dict]]:
    """Geprüfte GTIN-Artikel je family_key (ein `in`-Filter je 100 Schlüssel, Index idx_catalog_articles_family).

    Liest die Katalogansicht (nur geprüfte Artikel, mit Bild und „hat Preis“); kennt die Datenbank sie
    nicht, die Tabelle selbst (dann ohne Bildinfo).
    """
    found: dict[str, list[dict]] = defaultdict(list)
    for offset in range(0, len(families), 100):
        chunk = families[offset:offset + 100]
        try:
            rows = (client.table("public_catalog_articles")
                    .select("article_id,product_id,gtin,family_key,package,image_url,has_price")
                    .in_("family_key", chunk).execute().data) or []
            rows = [{**row, "id": row["article_id"]} for row in rows]
        except Exception:  # noqa: BLE001 - ältere Datenbank: Tabelle ohne Bildspalten
            rows = (client.table("catalog_articles").select("id,product_id,gtin,family_key,package")
                    .in_("family_key", chunk).eq("review_status", "verified").execute().data) or []
        for row in rows:
            # Nur Produkte mit Barcode; Basics-Typen und eigene offer_-Produkte sind kein Ziel.
            if str(row.get("product_id") or "").startswith("gtin_"):
                found[row["family_key"]].append(row)
    return found


def best_catalog_article(hits: list[dict]) -> dict:
    """Unter gleichen Familien- und Größentreffern: mit Bild, dann mit Preis, dann kleinste Produkt-ID."""
    return sorted(hits, key=lambda row: (not row.get("image_url"), not row.get("has_price"),
                                         str(row["product_id"]), str(row["id"])))[0]


def match_catalog(client, records: list[dict]) -> dict[str, int]:
    """Hängt Angebote ohne Typ an vorhandene GTIN-Produkte mit gleicher Familie und gleicher Größe.

    Der Preis kommt dann direkt an den vorhandenen Katalogartikel: So zeigen Katalog und Apps ihn mit
    Bild und vergleichen ihn mit Open-Prices-Preisen. Ein eigener kaufDA-Artikel ohne Barcode stünde
    sonst als bildlose Dublette daneben. Mehrere GTIN-Produkte mit gleicher Familie und Größe sind für
    die Apps dasselbe Produkt (andere Barcodes, families.ts): dann gewinnt das mit Bild.
    """
    untyped = [record for record in records if record["kind"] == "untyped"]
    candidates = catalog_candidates(client, sorted({record["family_key"] for record in untyped}))
    matched = duplicates = 0
    for record in untyped:
        hits = [row for row in candidates.get(record["family_key"], [])
                if same_size(row.get("package"), record["package"])]
        if not hits:
            continue
        if len({row["product_id"] for row in hits}) > 1:
            duplicates += 1
        hit = best_catalog_article(hits)
        observation = record["observation"]
        observation["product_id"], observation["article_id"] = hit["product_id"], hit["id"]
        observation["raw_payload"]["catalog_match"] = {"family_key": record["family_key"], "article_id": hit["id"],
                                                        "candidates": len(hits)}
        record.update(product=None, article=None, kind="matched")
        matched += 1
    new_products = {record["product"]["id"] for record in records if record["kind"] == "untyped"}
    return {"matched_catalog": matched, "matched_among_duplicates": duplicates, "new_products": len(new_products)}


def brand_categories(client, brands: list[str]) -> dict[str, Any]:
    """Häufigste Kategorie je Marke unter den Barcode-Artikeln des Katalogs (nur eindeutige Marken).

    Eine Marke zählt erst ab BRAND_PRIOR_MIN Artikeln, von denen mindestens BRAND_PRIOR_SHARE in derselben
    Hauptkategorie stehen; Handelsmarken mit gemischtem Sortiment (K-Classic, Dr. Oetker) bleiben außen vor.
    """
    names = {(category.category, category.subcategory): category for category in taxonomy()["names"].values()}
    counts: dict[str, Counter] = defaultdict(Counter)
    for offset in range(0, len(brands), 100):
        try:
            rows = (client.table("public_catalog_articles").select("product_id,brand_name,category,subcategory")
                    .in_("brand_name", brands[offset:offset + 100]).execute().data) or []
        except Exception:  # noqa: BLE001 - ohne Katalogansicht gibt es keine Markenregel
            return {}
        for row in rows:
            key = (row.get("category"), row.get("subcategory"))
            if str(row.get("product_id") or "").startswith("gtin_") and row.get("brand_name") and key in names:
                counts[row["brand_name"]][key] += 1
    priors = {}
    for brand, counter in counts.items():
        total = sum(counter.values())
        per_main = Counter()
        for (main, _), count in counter.items():
            per_main[main] += count
        main, count = per_main.most_common(1)[0]
        if total >= BRAND_PRIOR_MIN and count >= total * BRAND_PRIOR_SHARE:
            sub = max(((key, n) for key, n in counter.items() if key[0] == main), key=lambda item: item[1])[0]
            priors[brand] = names[sub]
    return priors


def apply_brand_categories(client, records: list[dict]) -> int:
    """Neue Angebotsprodukte einer eindeutigen Marke in deren Hauptkategorie („Lindt … Milch“ ist Schokolade).

    Bleibt die Hauptkategorie gleich (Milka-Kekse bei Süßes), bleibt auch die Unterkategorie aus dem Namen.
    """
    pending = [record for record in records if record["kind"] == "untyped" and record["article"].get("brand_name")]
    priors = brand_categories(client, sorted({record["article"]["brand_name"] for record in pending}))
    changed = 0
    for record in pending:
        prior = priors.get(record["article"]["brand_name"])
        product = record["product"]
        if prior is None or prior.category == product["category"]:
            continue
        name = record["article"]["automatic_values"]["source_name"]
        product.update(category=prior.category, subcategory=prior.subcategory,
                       extra_categories=extra_categories(prior, [], name))
        record["article"]["product_type"] = prior.category
        record["article"]["automatic_values"].update(category=prior.category, category_from="brand")
        changed += 1
    return changed


def query_from_url(url: str | None) -> str | None:
    """Suchbegriff einer kaufDA-Seite („…/Lidl/Sortiment/Katzenfutter“ → „Katzenfutter“)."""
    parts = urlparse(url or "").path.split("/")
    return unquote(parts[-1]) or None if len(parts) >= 3 and parts[-2] == "Sortiment" else None


def offer_categories(client, product_ids: list[str]) -> dict[str, tuple[Any, str]]:
    """Kategorie bestehender Angebotsprodukte wie beim Import: Quellname mit Suchbegriff, dann Markenregel.

    Für recategorize_products.py: Der Produktname allein („Whiskas mit Huhn“, „Lay's Classic“) reicht oft
    nicht. Ergebnis je Produkt-ID: (Kategorie, Quellname); Produkte ohne Angebotsartikel fehlen.
    """
    articles = []
    for offset in range(0, len(product_ids), 100):
        articles += (client.table("catalog_articles").select("product_id,brand_name,evidence_url,automatic_values")
                     .in_("product_id", product_ids[offset:offset + 100]).eq("source", SOURCE).execute().data) or []
    priors = brand_categories(client, sorted({row["brand_name"] for row in articles if row.get("brand_name")}))
    found = {}
    for row in articles:
        name = (row.get("automatic_values") or {}).get("source_name")
        category = grocery_category(name, query_from_url(row.get("evidence_url"))) if name else None
        if category is None:
            continue
        prior = priors.get(row.get("brand_name"))
        found[row["product_id"]] = (prior if prior and prior.category != category.category else category, name)
    return found


def store(client, records: list[dict]) -> None:
    products = list({r["product"]["id"]: r["product"] for r in records if r.get("product")}.values())
    typed = list({r["article"]["id"]: r["article"] for r in records if r["kind"] == "typed"}.values())
    family = list({r["article"]["id"]: r["article"] for r in records if r["kind"] == "untyped"}.values())
    observations = [record["observation"] for record in records]
    products = drop_missing_columns(client, "products", products, "subcategory", "basic_type", "extra_categories")
    # Produkte und gemeinsame Familienartikel werden einmal angelegt und danach nie überschrieben
    # (Kategorie-Läufe und Namensbereinigung pflegen sie weiter).
    for offset in range(0, len(products), 200):
        client.table("products").upsert(products[offset:offset + 200], on_conflict="id",
                                        ignore_duplicates=True).execute()
    for offset in range(0, len(family), 200):
        client.table("catalog_articles").upsert(family[offset:offset + 200], on_conflict="id",
                                                ignore_duplicates=True).execute()
    for offset in range(0, len(typed), 200):
        client.table("catalog_articles").upsert(typed[offset:offset + 200]).execute()
    for offset in range(0, len(observations), 200):
        client.table("price_observations").upsert(observations[offset:offset + 200]).execute()


def relabel_existing(client) -> int:
    """Setzt den Packungstext bestehender Angebots-Artikel nach den aktuellen Regeln (pack_label) neu.

    Familienartikel werden beim Import nie überschrieben; ohne diesen Schritt behielten ältere Angebote
    „7,931 l“ statt „24 × 0,33 l“. Nur der Text ändert sich, Mengen und IDs bleiben.
    """
    drink_label = taxonomy()["labels"][DRINK_CATEGORY]
    changed, offset = 0, 0
    while True:
        rows = (client.table("catalog_articles").select("id,name,package,product_id,automatic_values")
                .eq("source", SOURCE).order("id").range(offset, offset + 999).execute().data) or []
        for row in rows:
            package = row.get("package") or {}
            values = row.get("automatic_values") or {}
            name = values.get("source_name") or row.get("name") or ""
            if values.get("category"):
                drink = values["category"] == drink_label
            else:
                drink = package.get("unit") == "ml" and is_drink(name, None)
            label = pack_label(package, name, drink)
            if not label or label == package.get("original"):
                continue
            client.table("catalog_articles").update({"package": {**package, "original": label}}).eq(
                "id", row["id"]).execute()
            if str(row.get("product_id") or "").startswith("offer_"):
                client.table("products").update({"package_size": label[:60]}).eq("id", row["product_id"]).execute()
            changed += 1
        if len(rows) < 1000:
            return changed
        offset += 1000


def retire_missing(client, retailers: list[str], run_started: str) -> int:
    """Blendet kaufDA-Angebote aus, die ein vollständiger Lauf nicht mehr gefunden hat.

    Wieder gefundene Angebote bekommen beim Upsert ein neues observed_at; was davor liegt, ist
    abgelaufen, ersetzt (z. B. altes Enddatum) oder aus dem Prospekt verschwunden. Nur Ketten,
    deren Abfragen alle geklappt haben, damit ein Netzfehler keine gültigen Angebote versteckt.
    """
    hidden = 0
    for retailer_id in retailers:
        result = (client.table("price_observations")
                  .update({"is_public": False, "review_reasons": ["kaufda_not_listed"]})
                  .eq("source", SOURCE).eq("retailer_id", retailer_id).eq("is_public", True)
                  .lt("observed_at", run_started).execute())
        hidden += len(result.data or [])
    return hidden


def main() -> None:
    load_dotenv()
    install_sigterm_handler()
    dry_run = is_dry_run()
    client = None if dry_run else require_client()
    if client is None and not dry_run:
        raise SystemExit("Backend credentials missing. Set PRICEFUCHS_DRY_RUN=1 for a counting run.")
    run_id = None
    report: dict[str, Any] = {"status": "failed", "imported": 0, "dry_run": dry_run,
                              "started_at": datetime.now(UTC).isoformat()}
    try:
        if client:
            close_stale_runs(client, RUN_SOURCE)
            run_id = start_update_run(client, RUN_SOURCE)
        records, summary = collect()
        report.update(summary)
        if client and records:
            report.update(match_catalog(client, records))
            report["brand_category"] = apply_brand_categories(client, records)
            store(client, records)
            report["imported"] = len(records)
            report["relabelled"] = relabel_existing(client)
            report["retired"] = retire_missing(client, summary["complete_retailers"], report["started_at"])
        report["status"] = "succeeded" if records else "no_data"
        if summary["error_count"] and summary["error_count"] >= summary["requests"] / 2:
            report["status"] = "partial"
    except Terminated:
        report["status"] = "failed"
        report["error"] = "terminated"
    finally:
        report["finished_at"] = datetime.now(UTC).isoformat()
        if client and run_id:
            finish_update_run(client, run_id, status=report["status"], report=report)
        print(json.dumps(report, ensure_ascii=False, indent=2))
    if report["status"] == "failed":
        raise SystemExit(1)


if __name__ == "__main__":
    main()
