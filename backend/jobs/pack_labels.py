"""Packungstexte für die Anzeige, gemeinsam für alle Importe (kaufDA, Open Food Facts, Open Prices, Partnerfeeds).

Betreiberentscheidung 11.12.2026 (ersetzt die vom 10.12.): Kästen und Mehrfachpackungen stehen bei jedem Produkt
mit ihrer Aufteilung da („6 × 1 l“, „4 × 85 g“), nie als „6 l (Kasten)“, „2 l (Mehrfachpackung)“ oder
„340 g (4 x 85 g)“. Menge, Stückzahl und IDs bleiben; es ändert sich nur der angezeigte Text.
"""
from __future__ import annotations

import re
from decimal import Decimal, InvalidOperation

from catalog_identity import parse_package

COMMON_SIZES = [50, 75, 80, 100, 125, 150, 175, 180, 185, 190, 195, 200, 225, 250, 300, 330, 350, 375, 400,
                450, 500, 600, 700, 750, 800, 900, 1000, 1250, 1500, 2000, 2500, 3000, 5000, 6000, 9000, 10000,
                12000]
MULTIPACK_SINGLES = [Decimal(v) for v in (330, 355, 500, 250, 200, 1000, 750, 1250, 1500)]  # ml je Flasche/Dose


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
    return f"{amount.normalize():f}".replace(".", ",") + f" {small}"


# Packungstext für die Anzeige (Betreiberentscheidungen 10. und 11.12.2026, gilt für alle Produkte): Der Grundpreis
# liefert nur die Gesamtmenge. Mehrfachpackungen und Kästen stehen immer mit ihrer Aufteilung da („6 × 1 l“,
# „20 × 0,5 l“), nie als „12 l (Kasten)“ oder „2 l (Mehrfachpackung)“. Zuerst gilt, was der Name sagt („6 x 1,5 l“,
# „4er“), dann eine eindeutige Rechnung (7,92 l sind 24 × 0,33 l), sonst die übliche Kastenform im deutschen Handel
# (CASE_SPLITS: 6 l Limo → 6 × 1 l, 9 l Wasser → 6 × 1,5 l, 10 l Spezi → 20 × 0,5 l).
CASE_FROM = Decimal(6000)
# „beer“ nur als ganzes Wort: Erdbeere, Himbeere, Brombeere sind kein Bier.
BEER = re.compile(r"bier|\bbeer\b|pils|helles|\bhell\b|weizen|lager|märzen|maerzen|radler", re.I)
WINE = re.compile(r"wein(?!brand|essig|gummi|traube|blatt|schorle)|sekt\b|prosecco", re.I)
NOT_A_CASE = re.compile(r"fass|fässchen|kanister|bag.?in.?box|\bkeg\b", re.I)
NAME_SPLIT = re.compile(r"(\d{1,2})\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)\b", re.I)
NAME_COUNT = re.compile(r"\b(\d{1,2})(?:er\b|\s*-?\s*pack\b)", re.I)
SPLIT_TOLERANCE = Decimal("0.03")
PACK_COUNTS = {4, 6, 8, 10, 12, 20, 24}  # übliche Getränkepackungen; 7 × 0,25 l gibt es nicht
# Übliche Kästen und Mehrfachpackungen, wenn die Rechnung mehrere Aufteilungen zulässt: (Flasche in ml, Anzahlen),
# in dieser Reihenfolge versucht. Bier gibt es selten in Literflaschen, darum zuerst 0,5 l und 0,33 l.
CASE_SPLITS = [(1000, {6, 12}), (1500, {6}), (1250, {6, 12}), (500, {4, 6, 8, 12, 20, 24}), (750, {6, 12}), (330, {4, 6, 24}),
               (250, {6, 12, 24})]
BEER_SPLITS = [(500, {4, 6, 8, 12, 20, 24}), (330, {4, 6, 20, 24}), (250, {6, 12, 24})]
# Krumme Gesamtmengen aus kleinen Flaschen und Dosen (6,93 l = 21 × 0,33 l): dann ist die Rechnung eindeutig.
ODD_SINGLES = [Decimal(330), Decimal(355)]


def litres(amount_ml: Decimal) -> str:
    """Flaschengröße wie auf dem Etikett: 330 ml → „0,33 l“."""
    return f"{(amount_ml / 1000).normalize():f}".replace(".", ",") + " l"


def split_label(count: Decimal, single: Decimal, unit: str, drink: bool) -> str:
    # Flaschen und Dosen wie auf dem Etikett („0,33 l“); kleine Shots bleiben in ml („4 × 20 ml“).
    size = litres(single) if drink and unit == "ml" and single >= 100 else display_size(single, unit)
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


def pack_label(package: dict, name: str, drink: bool, exact: bool = False) -> str:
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
    exact_split = unit == "ml" and any(raw % single == 0 and 2 <= raw / single <= 24 for single in MULTIPACK_SINGLES)
    total = raw if exact or exact_split else snap(raw, unit)
    # Einheitlich „Zahl Leerzeichen Einheit“, Komma, kleine Einheit („1,25L“ → „1,25 l“, „1000 g“ → „1 kg“).
    # Getränke unter 1 l wie auf dem Etikett („0,33 l“, „0,7 l“).
    plain = litres(total) if drink and unit == "ml" and 100 <= total < 1000 else display_size(total, unit)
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


# „340 g (4 x 85 g)“ aus Open Food Facts: Gesamtmenge vorn, Aufteilung in Klammern.
PAREN_SPLIT = re.compile(
    r"^\s*(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)\s*\(\s*(\d+)\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)\s*\)\s*$", re.I)
CASE_SUFFIX = re.compile(r"\s*\((?:kasten|mehrfachpackung)\)\s*$", re.I)
# Schreibweisen der Quellen vor dem Lesen angleichen: „℮“ (Füllmengenzeichen), „1000 g e“, „1 Ltr“, „250 Gr“, „75 cl“.
ESTIMATED_SIGN = re.compile(r"\s*(?:℮|(?<=[a-z])\s+e)\s*$", re.I)
UNIT_WORDS = [(re.compile(r"(?<=\d)\s*(?:ltr\.?|liter)(?![a-z])", re.I), " l"),
              (re.compile(r"(?<=\d)\s*(?:gr\.?|gramm)(?![a-z])", re.I), " g")]
CENTILITRES = re.compile(r"^(\d+(?:[.,]\d+)?)\s*cl$", re.I)


def tidy_package_text(text: str) -> str:
    """„1000 g ℮“ → „1000 g“, „1 Ltr“ → „1 l“, „250 Gr“ → „250 g“, „75 cl“ → „750 ml“; sonst unverändert."""
    tidy = ESTIMATED_SIGN.sub("", text.replace("\u212e", "℮")).strip()
    for pattern, unit in UNIT_WORDS:
        tidy = pattern.sub(unit, tidy)
    match = CENTILITRES.match(tidy)
    if match:
        tidy = f"{(Decimal(match[1].replace(',', '.')) * 10).normalize():f} ml"
    return tidy


def display_package(text: str | None, name: str, drink: bool) -> str:
    """Angezeigter Packungstext für einen Rohtext aus einer Quelle („9l“, „340 g (4 x 85 g)“, „6 l (Kasten)“).

    Mit Aufteilung, wo es eine gibt (Klammer, Name, übliche Kastenform bei Getränken), und immer in derselben
    Schreibweise: Zahl, Leerzeichen, kleine Einheit, Komma, kein ℮ (Auftrag der Koordination 13.12.2026). Texte, die
    sich nicht lesen lassen („400 g (Abtropfgewicht 240 g)“), bleiben bis auf ℮ und Einheitenwörter, wie sie sind.
    """
    original = (text or "").strip()
    if not original:
        return text or ""
    match = PAREN_SPLIT.match(original)
    if match:
        outer = parse_package(f"{match[1]} {match[2]}")
        inner = parse_package(f"{match[3]} x {match[4]} {match[5]}")
        if (outer and inner and outer["unit"] == inner["unit"] and inner["count"] >= 2
                and abs(Decimal(inner["total"]) - Decimal(outer["total"])) <= Decimal(outer["total"]) * SPLIT_TOLERANCE):
            return split_label(Decimal(inner["count"]), Decimal(inner["amount"]), inner["unit"], drink)
        return original
    stripped = tidy_package_text(CASE_SUFFIX.sub("", original))
    package = parse_package(stripped)
    if not package:
        return stripped or original
    if int(package["count"]) != 1:
        if package["unit"] not in {"g", "ml"} or int(package["count"]) > 48:
            return stripped
        return split_label(Decimal(package["count"]), Decimal(package["amount"]), package["unit"], drink)
    if package["unit"] == "each":
        return display_size(Decimal(package["total"]), "each")
    # Angegebene Mengen bleiben genau („454 g“ bleibt 454 g); gerundet wird nur, wenn daraus eine Aufteilung
    # wird (krumme Altwerte wie „7,931 l“ → „24 × 0,33 l“).
    single = {**package, "original": stripped}
    exact = pack_label(single, name, drink, exact=True)
    if "×" in exact:
        return exact
    rounded = pack_label(single, name, drink)
    return rounded if "×" in rounded else exact
