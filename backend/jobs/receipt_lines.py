"""Referenz der Kassenbon-Regeln (Kassenbon-Scan, docs/KASSENBON.md).

Der Server wertet Bon-Zeilen in SQL aus (public.receipt_preview in
supabase/migrations/20261209190000_receipts.sql). Diese Datei bildet dieselben Regeln in Python
nach, damit die regulären Ausdrücke gegen echte Bonzeilen von Lidl, Aldi, REWE und Edeka getestet
werden können (test_receipt_lines.py). Wer eine Regel ändert, ändert sie in beiden Dateien.

    parse_lines(lines, today) -> {"retailer_key", "purchased_on", "items": [...], "skipped": [...]}
    fold(text)                -> Vergleichsschlüssel (klein, ohne Umlaute, nur a-z0-9 und Leerzeichen)
    line_key(name)            -> (Suchschlüssel ohne Größe, Größe) für den Katalogabgleich

Nicht nachgebildet ist nur die Artikelsuche (pg_trgm), die es in Python nicht gibt.
"""
from __future__ import annotations

import re
from calendar import monthrange
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

# Bausteine. In SQL stehen dieselben Muster (\b dort als \m/\M bzw. \y).
PRICE = r"\d{1,4}[,.]\d{2}"
TAIL = r"(?:\s*(?:eur|€))?(?:\s*[a-d12])?(?:\s*\*)?\s*$"
ITEM_RE = re.compile(r"^(.*\S)\s+(-?)(" + PRICE + r")(-?)" + TAIL, re.I)
PRICE_ONLY_RE = re.compile(r"^(-?)(" + PRICE + r")(-?)" + TAIL, re.I)
QTY_RE = re.compile(
    r"^(\d{1,3})\s*(?:stk\.?|st\.?|stück)?\s*[x*×]\s*(" + PRICE + r")(?:\s*(?:eur|€))?"
    r"(?:\s+(" + PRICE + r")(?:\s*(?:eur|€))?(?:\s*[a-d12])?(?:\s*\*)?)?\s*$", re.I)
WEIGHT_RE = re.compile(
    r"^(\d{1,3}[,.]\d{1,3})\s*kg\s*[x*×]\s*(" + PRICE + r")\s*(?:eur|€)?\s*/\s*kg"
    r"(?:\s+(" + PRICE + r")(?:\s*[a-d12])?(?:\s*\*)?)?\s*$", re.I)
INLINE_QTY_RE = re.compile(
    r"^(.*\S)\s+(\d{1,3})\s*(?:stk\.?|st\.?|stück)?\s*[x*×]\s*(" + PRICE + r")(?:\s*(?:eur|€))?$", re.I)
INLINE_WEIGHT_RE = re.compile(
    r"^(.*\S)\s+(\d{1,3}[,.]\d{1,3})\s*kg\s*[x*×]\s*(" + PRICE + r")\s*(?:eur|€)?\s*/\s*kg$", re.I)
DATE_RE = re.compile(r"(?:^|[^0-9])(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})(?:[^0-9]|$)")
TAX_TABLE_RE = re.compile(r"^[a-d]\s*[=:]?\s*\d{1,2}(?:[,.]\d{1,2})?\s*%", re.I)

# Auf den gefalteten Text (fold) angewendet.
TOTAL_RE = re.compile(r"^(eur )?(zu zahlen|summe|gesamtsumme|gesamtbetrag|gesamt|endsumme|total)\b")
DEPOSIT_RE = re.compile(r"(pfand|leergut|leerg\b)")
STORNO_RE = re.compile(r"^storno\b")
DISCOUNT_RE = re.compile(
    r"\b(rabatt|preisvorteil|sofortrabatt|nachlass|coupon|aktionsrabatt|mengenrabatt|preisnachlass)\b")
META_RE = re.compile(
    r"^(zwischensumme|geg|gegeben|bar|ruckgeld|ruckgabe|wechselgeld|zuruck|ec|ec cash|girocard|maestro"
    r"|mastercard|visa|v pay|vpay|kreditkarte|karte|kartenzahlung|kartenzahlg|debit|apple pay|google pay"
    r"|kontaktlos|payback|punkte|steuer|mwst|ust|netto|brutto|nettobetrag|datum|uhrzeit|bon|beleg|kasse"
    r"|kassierer|bediener|terminal|trace|tse|signatur|seriennummer|transaktion|vielen dank|danke"
    r"|wir danken|ihr einkauf|offnungszeiten|tel|telefon|fax|www|http|https|uid|st nr|steuernr|steuer nr"
    r"|anzahl|artikel|posten|positionen|kundenbeleg|genehmigung|autorisierung|betrag|eur)\b"
    r"|\b(mwst|ust id|ust idnr|steuernummer|steuer nr|ust nr)\b")
ADDRESS_RE = re.compile(r"^\d{5} [a-z]|(str|strasse|weg|platz|allee|gasse|ring|damm) \d+")

# Kette aus Kopf- oder Fußzeile; spezielle Muster vor allgemeinen.
RETAILERS = (
    ("aldi_sued", re.compile(r"\baldi sud\b")),
    ("aldi_nord", re.compile(r"\baldi nord\b")),
    ("netto_md", re.compile(r"\bnetto (marken|md)\b")),
    ("netto_dansk", re.compile(r"\bnetto (aps|stavenhagen)\b")),
    ("lidl", re.compile(r"\blidl\b")),
    ("rewe", re.compile(r"\brewe\b")),
    ("edeka", re.compile(r"\bedeka\b")),
    ("kaufland", re.compile(r"\bkaufland\b")),
    ("penny", re.compile(r"\bpenny\b")),
    ("norma", re.compile(r"\bnorma\b")),
    ("rossmann", re.compile(r"\brossmann\b")),
    ("dm", re.compile(r"\bdm drogerie\b|^dm\b")),
    ("globus", re.compile(r"\bglobus\b")),
    ("marktkauf", re.compile(r"\bmarktkauf\b")),
    ("tegut", re.compile(r"\btegut\b")),
    ("famila", re.compile(r"\bfamila\b")),
    ("nahkauf", re.compile(r"\bnahkauf\b")),
    ("aldi", re.compile(r"\baldi\b")),
)

# Häufige Bon-Kürzel (gefaltet). Leerer Wert = Wort weglassen.
ABBREVIATIONS = {
    "mineralw": "mineralwasser", "minw": "mineralwasser", "vollm": "vollmilch", "frischm": "frischmilch",
    "jog": "joghurt", "jogh": "joghurt", "joghu": "joghurt", "frischk": "frischkase",
    "schlags": "schlagsahne", "schlagsa": "schlagsahne", "mozz": "mozzarella", "mozzar": "mozzarella",
    "tom": "tomaten", "tomat": "tomaten", "kart": "kartoffeln", "kartof": "kartoffeln",
    "kartoff": "kartoffeln", "zwieb": "zwiebeln", "ban": "bananen", "gurk": "gurke", "paprik": "paprika",
    "orangens": "orangensaft", "apfels": "apfelsaft", "multivit": "multivitamin", "hahnch": "hahnchen",
    "hahnchenbr": "hahnchenbrust", "hahnchbr": "hahnchenbrust", "putenbr": "putenbrust",
    "hackfl": "hackfleisch", "gem": "gemischt", "schw": "schwein", "schweinef": "schweinefleisch",
    "spag": "spaghetti", "spaghet": "spaghetti", "nud": "nudeln", "zuck": "zucker", "weizenm": "weizenmehl",
    "vollk": "vollkorn", "toastbr": "toastbrot", "schok": "schokolade", "schoko": "schokolade",
    "nat": "natur", "scheib": "scheiben", "schb": "scheiben", "ger": "gerieben", "geschn": "geschnitten",
    "stk": "", "stck": "", "st": "", "gr": "", "mw": "", "ew": "", "fl": "", "pck": "", "pkg": "",
    "btl": "", "bt": "", "ds": "", "x": "",
}

SIZE_RE = re.compile(
    r"(?:(\d{1,3})\s*[x×]\s*)?(\d{1,4}(?:[.,]\d{1,3})?)\s*(kg|gr|g|mg|ltr|l|ml|cl|stk|st|er)\b", re.I)
SIZE_UNITS = {"kg": ("g", 1000), "g": ("g", 1), "gr": ("g", 1), "mg": ("g", Decimal("0.001")),
              "l": ("ml", 1000), "ltr": ("ml", 1000), "ml": ("ml", 1), "cl": ("ml", 10),
              "stk": ("each", 1), "st": ("each", 1), "er": ("each", 1)}

CENT = Decimal("0.01")


def fold(text: str | None) -> str:
    """Wie private.receipt_fold: klein, ß→ss, Akzente weg, ä/ae→a, ö/oe→o, ü/ue→u, 3,5→35."""
    value = (text or "").lower().replace("ß", "ss")
    value = value.translate(str.maketrans("äöüàáâãåçèéêëìíîïñòóôõùúûýÿ", "aouaaaaaceeeeiiiinoooouuuyy"))
    value = value.replace("ae", "a").replace("oe", "o").replace("ue", "u")
    value = re.sub(r"(\d)[,.](\d)", r"\1\2", value)
    return re.sub(r"[^a-z0-9]+", " ", value).strip()


def money(value: str) -> Decimal:
    return Decimal(value.replace(",", "."))


def size_of(name: str) -> tuple[dict | None, str]:
    """Letzte Größenangabe im Namen und der Name ohne Größen (wie private.receipt_line_key)."""
    lowered = name.lower()
    matches = list(SIZE_RE.finditer(lowered))
    if not matches:
        return None, name
    match = matches[-1]
    unit, factor = SIZE_UNITS[match[3].lower()]
    count = int(match[1] or 1)
    amount = money(match[2]) * factor
    size = {"text": match[0].strip(), "unit": unit, "total": (amount * count).normalize()}
    # Alle Größenangaben fallen aus dem Suchschlüssel, die letzte gilt.
    return size, SIZE_RE.sub(" ", lowered)


def line_key(name: str) -> tuple[str, dict | None]:
    size, rest = size_of(name)
    words = []
    for word in fold(rest).split():
        word = ABBREVIATIONS.get(word, word)
        if word:
            words.append(word)
    return " ".join(words), size


def detect_retailer(folded: str) -> str | None:
    for key, pattern in RETAILERS:
        if pattern.search(folded):
            return key
    return None


def detect_date(text: str, today: date) -> date | None:
    for match in DATE_RE.finditer(text):
        day, month, year = int(match[1]), int(match[2]), int(match[3])
        if year < 100:
            year += 2000
        if 2000 <= year and 1 <= month <= 12 and 1 <= day <= monthrange(year, month)[1]:
            value = date(year, month, day)
            if value <= today:
                return value
    return None


def round_cent(value: Decimal) -> Decimal:
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def near(a: Decimal, b: Decimal) -> bool:
    return abs(a - b) <= CENT


def parse_lines(lines: list[str], today: date) -> dict:
    """Bon-Zeilen → Positionen. Gleiche Reihenfolge der Regeln wie in SQL (private.receipt_parse)."""
    items: list[dict] = []
    skipped: list[dict] = []
    retailer = None
    purchased_on = None
    after_total = False
    pending: dict | None = None      # {"kind": "name"|"qty"|"weight", ...}, nur für die nächste Zeile
    last_item_line = -1              # Zeilennummer der letzten Position (für Nachzeilen)
    line_no = 0

    def skip(text: str, reason: str) -> None:
        skipped.append({"line_text": text, "reason": reason})

    def consume() -> None:
        # Die gemerkte Zeile steht immer als letzte in skipped; sie gehört jetzt zur Position.
        skipped.pop()

    def add_item(text: str, name: str, total: Decimal, quantity=Decimal(1), unit_price=None, weighed=False):
        nonlocal last_item_line
        items.append({
            "position": len(items) + 1, "line_text": text[:200], "name": name[:200],
            "quantity": quantity, "unit_price": unit_price if unit_price is not None else total,
            "is_weighed": weighed, "total": total, "discount": Decimal(0), "discount_text": None,
        })
        last_item_line = line_no

    for raw in lines:
        text = re.sub(r"\s+", " ", raw or "").strip()
        if not text:
            continue
        line_no += 1
        folded = fold(text)
        previous, pending = pending, None

        found = detect_retailer(folded)
        if found and (retailer is None or (retailer == "aldi" and found in ("aldi_sued", "aldi_nord"))):
            retailer = found
        if purchased_on is None:
            purchased_on = detect_date(text, today)

        if after_total:
            skip(text, "after_total")
            continue
        if TOTAL_RE.search(folded):
            after_total = True
            skip(text, "total")
            continue
        if DEPOSIT_RE.search(folded):
            skip(text, "deposit")
            continue
        if META_RE.search(folded) or TAX_TABLE_RE.search(text):
            skip(text, "meta")
            continue
        if DATE_RE.search(text):
            skip(text, "date")
            continue

        last = items[-1] if items and last_item_line == line_no - 1 else None

        match = WEIGHT_RE.match(text)
        if match:
            kg, per_kg = money(match[1]), money(match[2])
            total = money(match[3]) if match[3] else round_cent(kg * per_kg)
            if (last and not last["is_weighed"] and last["quantity"] == 1
                    and near(last["total"], round_cent(kg * per_kg))):
                last.update(quantity=kg, unit_price=per_kg, is_weighed=True)
                last_item_line = line_no
            elif previous and previous["kind"] == "name" and kg > 0 and Decimal(0) < per_kg < Decimal(200):
                consume()
                add_item(previous["text"] + " " + text, previous["text"], total, kg, per_kg, True)
            else:
                pending = {"kind": "weight", "kg": kg, "per_kg": per_kg}
                skip(text, "weight")
            continue

        match = QTY_RE.match(text)
        if match:
            count, unit = Decimal(match[1]), money(match[2])
            expected = round_cent(count * unit)
            if match[3] and previous and previous["kind"] == "name" and count > 0 \
                    and Decimal(0) < unit < Decimal(200):
                consume()
                add_item(previous["text"] + " " + text, previous["text"], expected, count, unit)
            elif last and not last["is_weighed"] and last["quantity"] == 1 and count > 0 \
                    and near(last["total"], expected):
                last.update(quantity=count, unit_price=unit)
                last_item_line = line_no
            else:
                pending = {"kind": "qty", "count": count, "unit": unit}
                skip(text, "quantity")
            continue

        match = PRICE_ONLY_RE.match(text)
        if match:
            price = money(match[2])
            if previous and previous["kind"] == "name" and not (match[1] or match[3]) \
                    and Decimal(0) < price < Decimal(200):
                consume()
                add_item(previous["text"] + " " + text, previous["text"], price)
            else:
                skip(text, "price_only")
            continue

        match = ITEM_RE.match(text)
        if match:
            name, price = match[1].strip(), money(match[3])
            negative = bool(match[2] or match[4])
            name_folded = fold(name)
            if STORNO_RE.search(name_folded):
                if items and near(items[-1]["total"], price):
                    items.pop()
                    skip(text, "storno")
                else:
                    skip(text, "storno_unmatched")
                continue
            if negative or DISCOUNT_RE.search(name_folded):
                target = items[-1] if items else None
                if target and target["discount"] + price < target["total"]:
                    target["discount"] += price
                    target["discount_text"] = name[:200]
                    skip(text, "discount")
                else:
                    skip(text, "discount_unmatched")
                continue
            quantity, unit_price, weighed = Decimal(1), None, False
            inline = INLINE_WEIGHT_RE.match(name)
            if inline:
                name = inline[1].strip()
                if near(round_cent(money(inline[2]) * money(inline[3])), price):
                    quantity, unit_price, weighed = money(inline[2]), money(inline[3]), True
            else:
                inline = INLINE_QTY_RE.match(name)
                if inline:
                    name = inline[1].strip()
                    if near(round_cent(Decimal(inline[2]) * money(inline[3])), price):
                        quantity, unit_price = Decimal(inline[2]), money(inline[3])
            if not re.search(r"[a-z]{2}", fold(name)):
                skip(text, "no_name")
                continue
            if not (Decimal(0) < price < Decimal(200)):
                skip(text, "price_out_of_range")
                continue
            if quantity == 1 and not weighed and previous:
                if previous["kind"] == "qty" and near(round_cent(previous["count"] * previous["unit"]), price):
                    consume()
                    quantity, unit_price = previous["count"], previous["unit"]
                elif previous["kind"] == "weight" and near(round_cent(previous["kg"] * previous["per_kg"]), price):
                    consume()
                    quantity, unit_price, weighed = previous["kg"], previous["per_kg"], True
            if quantity <= 0 or (unit_price is not None and not (Decimal(0) < unit_price < Decimal(200))):
                quantity, unit_price, weighed = Decimal(1), None, False
            add_item(text, name, price, quantity, unit_price, weighed)
            continue

        if ADDRESS_RE.search(folded):
            skip(text, "address")
        elif found:
            skip(text, "header")
        elif re.search(r"[a-z]{3}", folded):
            pending = {"kind": "name", "text": text}
            skip(text, "text")
        else:
            skip(text, "text")

    return {"retailer_key": retailer, "purchased_on": purchased_on, "items": items, "skipped": skipped}
