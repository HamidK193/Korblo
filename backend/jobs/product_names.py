"""Einfache, verständliche Produktnamen für alle Apps (Betreiberwunsch 09.12.2026).

Regeln:
- Kein Prospekt-Müll im Namen: Grundpreise („1 kg = 2,98“), Aktionen („10er + 1 gratis“),
  Größen („1,5 l“, „6er-Pack“) – die Packungsgröße steht ohnehin neben dem Namen.
- Erst das Produkt, dann die Marke („Thunfischfilets ja!“, „Popcorn salzig Heimatgut“).
  Ausnahme: Markenprodukte, bei denen die Marke das Produkt ist („Coca-Cola“, „Duplo“,
  „Kinder Riegel“, „Haribo Goldbären“), und Namen ohne erkennbares Produktwort.
- Marken einheitlich geschrieben („ja!“, „K-Classic“, „Gut & Günstig“), ohne Firmenzusätze.
- Herkunftskürzel ohne Mehrwert fallen weg („Span. Zitronen“ → „Zitronen“), „Regional“
  wandert ans Ende („Speisezwiebeln gelb, regional“).

Der Originalname bleibt in catalog_articles.automatic_values.source_name erhalten; die Regeln
laufen immer auf dem Originalnamen, damit ein erneuter Lauf dasselbe Ergebnis liefert.
Einzelfälle: data/product_name_overrides.json (Originalname oder GTIN → Name).
"""
from __future__ import annotations

import html
import json
import re
import unicodedata
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / "data"

# Nur Marken, deren Produktnamen tatsächlich die Marke sind; Hersteller wie Knorr oder Barilla
# stehen trotzdem hinten, wenn ein Produktwort folgt (siehe product_first).
BRAND_IS_PRODUCT = {
    "coca-cola", "fanta", "sprite", "mezzo mix", "fuze tea", "fuze", "lift", "pepsi", "red bull", "capri-sun", "schweppes",
    "kinder", "duplo", "hanuta", "nutella", "raffaello", "giotto", "mon cheri", "yogurette", "toffifee",
    "milka", "ritter sport", "lindt", "haribo", "katjes", "maoam", "trolli", "nimm2", "knoppers", "merci",
    "twix", "snickers", "mars", "bounty", "kitkat", "kit kat", "magnum", "pringles", "oreo", "leibniz",
    "prinzen rolle", "balisto", "lion", "smarties", "m&m's", "werther's", "mentos", "tic tac", "ricola",
    "bifi", "milky way", "kinder bueno", "ferrero rocher", "miracoli", "nescafé", "senseo", "monster",
    "rockstar", "fritz-kola", "club-mate", "almdudler", "bionade", "punica", "hohes c", "actimel", "activia",
    "philadelphia", "babybel", "leerdammer", "jägermeister", "bacardi", "smirnoff", "absolut", "baileys",
}
# Unterkategorien, in denen Markenartikel üblicherweise mit Marke vorn genannt werden.
BRAND_FIRST_SUBCATEGORIES = {"Bier", "Spirituosen", "Wein & Sekt", "Limonade & Softdrinks"}
# Ferrero & Co.: Dachmarke fällt weg, wenn die Produktmarke folgt („Ferrero Duplo Riegel“ → „Duplo Riegel“).
UMBRELLA_BRANDS = {"ferrero", "mondelez", "nestle", "nestlé", "mars", "storck", "unilever"}

# Handelsmarken und häufige Hersteller in fester Schreibweise (Schlüssel siehe brand_key).
BRAND_OVERRIDES = {
    "ja": "ja!", "kclassic": "K-Classic", "gutgunstig": "Gut & Günstig", "gutundgunstig": "Gut & Günstig",
    "rewebestewahl": "Rewe Beste Wahl", "rewebio": "Rewe Bio", "rewe": "Rewe", "rewefeinewelt": "Rewe Feine Welt",
    "reweregional": "Rewe Regional", "rewetogo": "Rewe to go", "edeka": "Edeka", "edekabio": "Edeka Bio",
    "edekaherzstucke": "Edeka Herzstücke", "meinenmetzgerei": "Meine Metzgerei", "lidl": "Lidl", "aldi": "Aldi", "penny": "Penny",
    "pennyready": "Penny Ready", "dmbio": "dmBio", "dm": "dm", "chefselect": "Chef Select",
    "enerbio": "enerBiO", "droetker": "Dr. Oetker", "nestle": "Nestlé", "cocacola": "Coca-Cola",
    "frosta": "Frosta", "kingscrown": "King's Crown", "riodoro": "Rio d'Oro", "rugenwaldermuhle": "Rügenwalder Mühle",
    "muller": "Müller", "burger": "Bürger", "movenpick": "Mövenpick", "gutesland": "Gutes Land",
    "biobio": "BioBio", "milsani": "Milsani", "milbona": "Milbona", "deluxe": "Deluxe", "dulano": "Dulano",
    "goldahren": "Goldähren", "kornmuhle": "Kornmühle", "naturgut": "NaturGut", "gutbio": "GutBio",
    "nurnurnatur": "Nur Nur Natur", "snackday": "Snack Day", "funnyfrisch": "funny-frisch",
    "biosonne": "Bio Sonne", "goldensun": "Golden Sun", "iglo": "iglo", "ktakeitveggie": "K-take it veggie",
    "kfavourites": "K-Favourites", "jedentag": "Jeden Tag", "mondoitaliano": "Mondo Italiano",
    "asiagreengarden": "Asia Green Garden", "gourmetfinestcuisine": "Gourmet Finest Cuisine",
    "grafschafter": "Grafschafter", "wilhelmbrandenburg": "Wilhelm Brandenburg", "gutdreieichen": "Gut Drei Eichen",
    "wonnemeyerfeinkost": "Wonnemeyer Feinkost", "genusswelt": "Genusswelt", "cucinanobile": "Cucina Nobile",
    "ritter sport": "Ritter Sport", "rittersport": "Ritter Sport", "hellmanns": "Hellmann's", "becks": "Beck's",
    "tchibo": "Tchibo", "president": "Président", "clarkys": "Clarkys", "alpro": "Alpro", "kolln": "Kölln",
    "bahlsen": "Bahlsen", "maggi": "Maggi", "haribo": "Haribo", "milram": "Milram", "crownfield": "Crownfield",
    "alnatura": "Alnatura", "eridanous": "Eridanous", "hofmaier": "Hofmaier", "babylove": "Babylove",
    "freeway": "Freeway", "kinder": "Kinder", "ferrero": "Ferrero", "volvic": "Volvic", "saskia": "Saskia",
    # Marken, die Open Food Facts oft als Firma mit Rechtsform führt („TEEKANNE GmbH & Co. KG“, W-F 13.12.2026).
    "teekanne": "Teekanne", "monster": "Monster", "weihenstephan": "Weihenstephan", "ardo": "Ardo",
    "bimmerle": "Bimmerle", "thuringerwaldquell": "Thüringer Waldquell",
    # Tippfehler und Produkt in der Marke aus Open Prices (Auftrag der Koordination 13.12.2026).
    "dudano": "Dulano", "edikabio": "Edeka Bio", "edika": "Edeka", "aldihahnchenministeaks": "Aldi",
}
# Kein Markenname, sondern Herkunft/Eigenschaft (kaufDA setzt oft das erste Wort als Marke).
NOT_A_BRAND = {"regional", "regionale", "span", "spanische", "dtsch", "deutsche", "ital", "italienische",
               "griech", "franz", "bio", "frische", "frisch", "neu", "bayerische", "holl", "niederl",
               "marok", "turk", "agypt", "chilen", "sudafr", "peru", "costa rica"}
_ORIGIN = r"(?:span|dtsch|ital|franz|griech|holl|niederl|marokk?|türk|ägypt|chilen|südafr|neuseel|israel|port|norweg|bayer|österr|poln)\."
# „Span.“, „Dtsch./span.“, „Port./marokk.“: Herkunftskürzel aus Prospekten, am Anfang oder mitten im Namen.
_ORIGIN_RUN = rf"{_ORIGIN}(?:\s*/\s*{_ORIGIN})*"
ORIGIN_ABBREVIATIONS = re.compile(rf"^{_ORIGIN_RUN}\s*", re.I)
ORIGIN_ANYWHERE = re.compile(rf"(?<![\w.]){_ORIGIN_RUN}(?=\s|$)", re.I)
LEADING_PREPOSITION = {"mit", "in", "im", "für", "aus", "ohne"}
ACRONYMS = {"DOP", "IGP", "PDO", "AOP", "BBQ", "XXL", "XL", "ACE", "UHT", "ESL", "TK", "DHA", "MSC", "ASC", "USA", "DE", "NRW",
            "IPA", "UHT", "H", "ABC", "BIG", "MAX", "OK", "XXXL", "TV", "DIY", "HD"}
RETAILERS = ("aldi", "lidl", "rewe", "edeka", "netto", "penny", "kaufland", "norma", "globus", "real", "dm", "rossmann")
LONG_NAME = 45  # längere Produktteile werden am ersten Zusatz („ mit …“, „, …“) gekürzt
COMPANY_SUFFIX = re.compile(
    r"[\s,]+(?:gmbh(?:\s*&\s*co\.?\s*kg)?|ag|eg|kg|se|e\.\s?k\.|ohg|ug|mbh|& co\.? kg)\.?$", re.I)

# Herstellerfirma statt Marke (Open Food Facts „brands“, z. B. „Monster Beverage Corporation“, „Fude + Serahn
# Milchprodukte GmbH & Co. KG“): Regel „Produktnamen einfach“ – Marke plus kurzer Produktname, ohne Rechtsform
# und ohne Herstellerfirma.
# KG, AG, UG nur großgeschrieben (sonst trifft „kg = 4.30“ im Aldi-Text); siehe LEGAL_FORM_CAPS.
LEGAL_FORM = (r"(?:gmbh|mbh|kgaa|ohg|e\.\s?k\.|e\.\s?g\.|corporation|corp\.|inc\.?|ltd\.?|llc|plc"
              r"|s\.\s?p\.\s?a\.?|s\.\s?a\.|s\.\s?r\.\s?l\.?|b\.\s?v\.|n\.\s?v\.|a/s)")
# „& Co.“ nur mit Punkt oder mit KG/OHG/AS; „Würz & Co“ ist eine Marke.
CO_SUFFIX = r"(?:\s*(?:&|und|\+)\s*co(?:\.|\s*(?:kg|ohg|as|a/s)\b))"
LEGAL_FORM_CAPS = r"(?-i:KG|AG|UG|Kg)"
LEGAL_FORM = rf"(?:{LEGAL_FORM}|{LEGAL_FORM_CAPS})"
IS_COMPANY = re.compile(rf"(?<![\wäöüß])(?:{LEGAL_FORM}(?![\wäöüß])|gmbh)|{CO_SUFFIX}", re.I)
# Wörter einer Firmenbezeichnung, die nicht zur Marke gehören („Monster Beverage Corporation“ → „Monster“).
COMPANY_WORDS = {
    "beverage", "beverages", "company", "corporation", "milchprodukte", "mineralbrunnen", "mineralquellen",
    "heil", "heil-", "markengetränke", "getränke", "nutrition", "teigwaren", "handels", "handelsgesellschaft",
    "zentrale", "foods", "group", "gruppe", "holding", "international", "vertrieb", "vertriebs", "werke",
    "alimentare", "molkerei", "brauerei", "feinkost", "produkte", "und", "trading", "europe",
    "services", "global",
}
# Firma mitten im Namen: ein Wort vor der Rechtsform („Behr AG“, „Krüger GmbH und co“, „Zentrale AG & Co. KG“).
COMPANY_IN_TEXT = re.compile(
    rf"(?<![\wäöüß])[A-ZÄÖÜa-zäöüß][\w'.-]*\s+(?:{LEGAL_FORM}|gmbh)(?![\wäöüß]){CO_SUFFIX}?(?:\s*kg\b)?\.?", re.I)

UNIT = r"(?:kg|g|gr|mg|l|ltr|liter|ml|cl|stk|stück|st)\.?"
NUMBER = r"\d+(?:[.,]\d+)?"
JUNK_PATTERNS = [
    # Grundpreise und Preise: „1 kg = 2,98“, „1l = 0,75“, „kg-Preis 9.96“, „2,19 €“
    rf"\b1\s*{UNIT}\s*=\s*{NUMBER}\s*(?:€|eur)?",
    rf"\b(?:kg|l|liter)-?preis\s*:?\s*{NUMBER}",
    rf"(?:€\s*{NUMBER}|{NUMBER}\s*(?:€|eur(?:o)?\b))",
    # Aktionen: „10er + 1 gratis“, „+1 gratis“, „1+1 gratis“, „gratis“
    r"\b\d+\s*er\s*\+\s*\d+\s*(?:gratis|frei)\b",
    r"\+\s*\d+\s*(?:gratis|frei)\b", r"\b\d+\s*\+\s*\d+\b", r"\bgratis\b",
    r"\b(?:vorteils|spar|aktions|familien|groß|gross)packung\b", r"\b(?:vorteils|spar|aktions)pack\b",
    r"\bversch(?:\.|iedene)\s+sorten\b", r"\bje\s+packung\b",
    # Größen und Mehrfachpackungen: „1,5 l“, „6erPack“, „10er-Pack“, „4 x 125 g“, „500g“
    rf"\b\d+\s*[x×]\s*{NUMBER}\s*{UNIT}(?![a-zäöüß])",
    rf"\b{NUMBER}\s*{UNIT}(?![a-zäöüß])",
    r"\b\d+\s*er[\s-]*(?:pack(?:ung)?|packs|karton|kiste|tray)?\b",
    r"\b\d+\s*(?:stück|stk\.?|st\.)(?![a-zäöüß])",
    # Handelsklassen und Standardangaben ohne Mehrwert
    r"\bklasse\s*(?:i|1|ii|2)\b", r"\bkl\.\s*(?:i|1|ii|2)\b", r"\bin eigenem saft(?: und aufguss)?\b",
    r"\bnatürliches\s+(?=mineralwasser)",
    r"\([^)]*\)", r"\|[^|]*\|", r"\b\d{8,14}\b",
    # Pfand- und Gebindetext: „zzgl. Pfand“, „0,33 Einwegflasche“, „Pet X1“, „Big Pack“
    r"\b(?:zzgl\.?|zuzügl\.?|inkl\.?|plus)\s*pfand\b", r"\bpfand\b",
    rf"\b{NUMBER}\s*(?=(?:einweg|mehrweg|pet|glas|dose|flasche))",
    r"\b(?:einweg|mehrweg)(?:flasche|glas|pfand)?\b", r"\bpet\b(?:\s*x\s*\d+)?", r"\bx\s?\d+\b",
    r"\b\d+\s*\+?\s*big\s*pack\b", r"\bbig\s*pack\b", r"\b\d+\+(?=\s|$)",
    # Netto-Werbetext: „Marken-Discount“, „mit dem Scottie“ (Maskottchen).
    r"\bmarken-?discount\b", r"\bmit\s+dem\s+scottie\b",
]
# Tippfehler aus den Quellen, die öfter vorkommen.
SPELLING = [
    (re.compile(r"\bfiletstrücke\b", re.I), "Filetstücke"),
    (re.compile(r"\bfrühlings[\s-]+rollen\b", re.I), "Frühlingsrollen"),
]
# Emojis und Bildzeichen („Milch 🍀“, „Gebinde🤠“).
EMOJI = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u200D]")
JUNK = re.compile("|".join(f"(?:{pattern})" for pattern in JUNK_PATTERNS), re.I)


@dataclass(frozen=True)
class CleanName:
    name: str
    brand: str | None


def brand_key(value: str) -> str:
    text = unicodedata.normalize("NFKD", value.lower())
    text = "".join(char for char in text if not unicodedata.combining(char))
    return re.sub(r"[^a-z0-9]", "", text)


@lru_cache(maxsize=1)
def brand_aliases() -> dict[str, str]:
    path = DATA / "brand_aliases.json"
    aliases = json.loads(path.read_text(encoding="utf-8"))["aliases"] if path.exists() else {}
    return {**aliases, **{key: value for key, value in BRAND_OVERRIDES.items() if " " not in key}}


@lru_cache(maxsize=1)
def generic_words() -> frozenset[str]:
    path = DATA / "product_name_words.json"
    return frozenset(json.loads(path.read_text(encoding="utf-8"))["generic_first_words"]) if path.exists() else frozenset()


@lru_cache(maxsize=1)
def overrides() -> dict[str, str]:
    path = DATA / "product_name_overrides.json"
    return json.loads(path.read_text(encoding="utf-8"))["overrides"] if path.exists() else {}


def unescape_html(text: str) -> str:
    """HTML-Zeichen aus Quelldaten auflösen, auch doppelt maskierte („&amp;quot;the Simpsons&amp;quot;“ → „"the Simpsons"“)."""
    for _ in range(3):
        decoded = html.unescape(text)
        if decoded == text:
            break
        text = decoded
    return text


def balance_quotes(text: str) -> str:
    """Anführungszeichen ohne Gegenstück weg, Leerraum innen weg („"Puntarelle“ → „Puntarelle“, „" Gronie"“ → „"Gronie"“)."""
    if text.count('"') % 2:
        text = text.replace('"', " ")
    return re.sub(r'"\s*([^"]*?)\s*"', lambda m: f'"{m.group(1)}"' if m.group(1) else " ", text)


def tidy(text: str) -> str:
    text = unescape_html(text).replace(" ", " ").replace("’", "'").replace("´", "'")
    text = EMOJI.sub(" ", text)
    text = re.sub(r"\s+([,.;:!])", r"\1", text)
    text = re.sub(r"([;:])(?=\S)", r"\1 ", text)
    text = re.sub(r"(?<!\d),(?=\S)|,(?=[^\s\d])", ", ", text)
    text = re.sub(r"\s{2,}", " ", text)
    text = re.sub(r"^[\s,;:|/&+\-–—_]+|[\s,;:|/&+\-–—_]+$", "", text)
    text = re.sub(r"(?:,\s*){2,}", ", ", text)
    return text.strip()


def canonical_brand(brand: str | None) -> str | None:
    """Einheitliche Markenschreibweise; None, wenn es keine Marke ist."""
    if not brand or len(brand) > 40 or re.search(r"\d[.,]?\d*\s*€|\d+\s*(?:g|kg|ml|l)\b", brand):
        return None  # Preis- oder Packungstext statt Marke (kaputte Aldi-Einträge)
    value = re.sub(r"(\d)\s*,\s*(\d)", r"\1,\2", re.sub(r"\([^)]*\)", "", brand))  # „5, 0 Original“ → „5,0 Original“
    value = tidy(COMPANY_SUFFIX.sub("", re.sub(r"[^\w\s&!'.+,-]|,(?!\d)", "", value)))
    key = brand_key(value)
    if not key or key in NOT_A_BRAND or ORIGIN_ABBREVIATIONS.match(value + " "):
        return None
    if key in brand_aliases():
        return tidy(brand_aliases()[key].replace("’", "'"))
    return fix_caps(value)


def is_company(brand: str | None) -> bool:
    """Herstellerfirma mit Rechtsform statt Marke („… GmbH & Co. KG“, „… Corporation“, „… S.p.A.“)."""
    return bool(brand and IS_COMPANY.search(brand))


def company_core(brand: str) -> str:
    """Kern einer Firmenbezeichnung ohne Rechtsform und Firmenwörter („Monster Beverage Corporation“ → „Monster“)."""
    value = re.sub(r"\([^)]*\)", " ", brand)
    value = IS_COMPANY.sub(" ", value)
    value = re.sub(rf"(?<![\wäöüß]){LEGAL_FORM}(?![\wäöüß])", " ", value, flags=re.I)
    words = [word for word in re.split(r"\s+", value.replace(",", " ")) if word and word not in {"&", "+", "-"}]
    while words and words[-1].lower().strip(".-") in COMPANY_WORDS:
        words.pop()
    core = []
    for word in words:
        if word.lower().strip(".-") in COMPANY_WORDS:
            break
        core.append(word)
    return tidy(" ".join(core))


def strip_company(text: str, raw_brand: str) -> str:
    """Entfernt die ganze Firmenbezeichnung aus dem Namen und Firmen mit Rechtsform mitten im Namen."""
    if raw_brand:
        text = strip_brand(text, None, [raw_brand, tidy(re.sub(r"\([^)]*\)", " ", raw_brand))])
    text = COMPANY_IN_TEXT.sub(" ", text)
    text = re.sub(rf"(?<![\wäöüß]){CO_SUFFIX}", " ", text, flags=re.I)
    return tidy(text)


def fix_caps(text: str) -> str:
    """„MILBONA Joghurt“ → „Milbona Joghurt“; Abkürzungen wie BBQ bleiben."""
    def word(match: re.Match) -> str:
        value = match.group(0)
        if value in ACRONYMS or len(value) <= 2:
            return value
        return value[0] + value[1:].lower()
    return re.sub(r"\b[A-ZÄÖÜ][A-ZÄÖÜß']{2,}\b", word, text)  # „LAY'S“ → „Lay's“


def strip_brand(name: str, brand: str | None, aliases: list[str]) -> str:
    """Entfernt Marke und ihre Schreibvarianten, wo sie im Namen stehen („Wasser Volvic naturelle“)."""
    candidates = sorted({value for value in [brand, *aliases] if value}, key=len, reverse=True)
    result = name
    for value in candidates:
        pattern = re.escape(value).replace(r"\ ", r"[\s-]*").replace(r"\-", r"[\s-]*")
        result = re.sub(rf"(?<![\wäöüß]){pattern}(?![\wäöüß])[\s,:]*", " ", result, flags=re.I)
        key = brand_key(value)
        if len(key) >= 4 and key.isascii():
            # Auch ohne/mit Leerzeichen geschrieben: „8Panda“ ↔ „8 Panda“, „Coca Cola“ ↔ „CocaCola“.
            loose = r"[\s.-]?".join(re.escape(char) for char in key)
            result = re.sub(rf"(?<![\wäöüß]){loose}(?![\wäöüß])[\s,:]*", " ", result, flags=re.I)
    return tidy(result)


def product_first(rest: str, brand: str, subcategory: str | None, brand_type: str | None) -> bool:
    key = brand.lower()
    if key in BRAND_IS_PRODUCT or brand_key(brand) in {brand_key(value) for value in BRAND_IS_PRODUCT}:
        return False
    if not rest or not rest[0].isalpha() or rest.split()[0].lower() in LEADING_PREPOSITION:
        return False  # „Whiskas mit Huhn“, nicht „Mit Huhn Whiskas“
    if brand_type == "private_label":
        return True
    if subcategory in BRAND_FIRST_SUBCATEGORIES:
        return False
    words = [word.lower().strip(".") for word in re.split(r"[\s,]+", rest)[:2]]
    return any(is_product_word(word) for word in words)


def is_product_word(word: str) -> bool:
    """Bekanntes Produktwort, auch als Teil eines zusammengesetzten Wortes („Tomatenpolpa“, „Naturjoghurt“)."""
    generic = generic_words()
    if word in generic or word.split("-")[-1] in generic:
        return True
    return any(len(part) >= 5 and (word.startswith(part) or word.endswith(part)) for part in long_generic_words())


@lru_cache(maxsize=1)
def long_generic_words() -> tuple[str, ...]:
    return tuple(word for word in generic_words() if len(word) >= 5)


def listed_brand(brand: str | None) -> bool:
    """Handelsmarke (data/handelsmarken.json) oder Herstellermarke (data/herstellermarken.json): nie ein Produktwort.

    „Bauerngut“, „Feine Welt“, „Gourmet Meat“ fangen mit einem Produktwort an und fielen sonst weg (14.12.2026).
    """
    from store_brands import brand_key as store_key, is_store_brand, maker_brand_keys

    return is_store_brand(brand) or store_key(brand) in maker_brand_keys()


def clean_product_name(name: str, brand: str | None = None, *, subcategory: str | None = None,
                       brand_type: str | None = None, gtin: str | None = None) -> CleanName:
    """Einfacher Anzeigename (Produkt zuerst, dann Marke) und einheitliche Marke."""
    original = tidy(re.sub(r"^[\s_]+", "", name or ""))
    override = overrides().get(gtin or "") or overrides().get(original)
    raw_brand = tidy(brand or "")
    clean_brand = canonical_brand(raw_brand)
    if override:
        return CleanName(override, clean_brand)

    text = original
    # Hinter einer eingefügten GTIN folgt bei OFF oft die ganze Zutaten-/Produktbeschreibung.
    text = re.split(r"[,\s]\d{8,14}\b", text, maxsplit=1)[0]
    # Lange Zusätze nach „ - “ weglassen, kurze Sorten behalten („Hummus - Paprika“ → „Hummus Paprika“).
    head, _, tail = text.partition(" - ")
    text = head if tail and len(text) > 45 else text.replace(" - ", " ")
    regional = bool(re.match(r"^regional(?:e|es|er)?\b", text, re.I)) or brand_key(raw_brand) == "regional"
    text = re.sub(r"^regional(?:e|es|er)?[\s-]+", "", text, flags=re.I)
    text = ORIGIN_ANYWHERE.sub(" ", text)
    text = JUNK.sub(" ", text)
    for wrong, right in SPELLING:
        text = wrong.sub(right, text)
    text = tidy(text)
    # Herstellerfirma statt Marke: Firma aus dem Namen, Marke nur, wenn ihr Kern vorn im Namen steht
    # („Monster Beverage Corporation“ + „Monster Energy Original“ → Marke „Monster“, Name „Monster Energy Original“).
    brand_leads = False
    if is_company(raw_brand) or COMPANY_IN_TEXT.search(text):
        company = raw_brand if is_company(raw_brand) else ""
        text = strip_company(text, company) or text
        if company:
            core = company_core(company)
            core_key = brand_key(core)
            brand_leads = bool(core_key) and brand_key(text).startswith(core_key)
            # Sonst bleibt der Kern nur, wenn er eine bekannte Marke ist („TEEKANNE GmbH & Co. KG“ → „Teekanne“);
            # eine reine Herstellerfirma („Food Fox GmbH“, „Johann Wasner GmbH“) fällt weg.
            keep = brand_leads or core_key in brand_aliases()
            clean_brand = canonical_brand(core) if keep else None
            raw_brand = core if keep else ""
    # kaufDA setzt bei Obst und Gemüse oft den Namen als „Marke“ („Spitzpaprika, rot“).
    if clean_brand and not brand_leads and brand_key(clean_brand) not in brand_aliases() and not listed_brand(clean_brand):
        brand_words = re.split(r"[\s,]+", clean_brand.lower())
        first = re.split(r"[\s,-]+", clean_brand.lower())[0]
        # „Mais-Hähnchen“, „Hähnchenstreifen“: ein Produktwort vorn im Namen ist keine Marke.
        # Nur Produktwort am Wortanfang („Hähnchen|streifen“); „Schwarzwald|milch“ bleibt eine Marke.
        product_word = brand_words[0] in generic_words() or first in generic_words() or (
            " " not in clean_brand.strip() and any(first.startswith(part) for part in long_generic_words()))
        if brand_key(raw_brand) == brand_key(text) or (product_word and brand_key(text).startswith(brand_key(raw_brand))):
            clean_brand = None
    # Siegel wandern hinter das Produkt („Demeter Tomatenpolpa“ → „Tomatenpolpa Demeter“).
    label = re.match(r"^(demeter|bioland|naturland|fairtrade)\s+", text, re.I)
    if label:
        text = f"{text[label.end():]} {label.group(1).capitalize()}"

    # „Coca-Cola Company/Services …“ ist die Dachmarke von Coca-Cola, Fanta, Sprite, Fuze Tea.
    umbrella = (brand_key(raw_brand) in {brand_key(value) for value in UMBRELLA_BRANDS}
                or (brand_key(raw_brand).startswith("cocacola") and brand_key(raw_brand) != "cocacola"))
    # „REWE Feine Welt“: kaufDA nimmt den Kettennamen aus dem Namen, „Feine Welt …“ bleibt vorn stehen.
    chainless = re.sub(r"^(?:rewe|edeka|aldi(?: nord| süd| sued)?|lidl|penny|netto|kaufland)\s+", "",
                       clean_brand or "", flags=re.I)
    leading = [chainless] if (chainless and chainless != clean_brand and brand_key(chainless) not in {"bio", ""}
                              and re.match(rf"{re.escape(chainless)}\b", text, re.I)) else []
    rest = strip_brand(text, clean_brand, [raw_brand, *leading]) if clean_brand else text
    if umbrella and rest:
        # „Ferrero Duplo Riegel“: Dachmarke weg, die Produktmarke übernimmt.
        sub = rest.split()[0]
        if sub.lower() in BRAND_IS_PRODUCT or brand_key(sub) in {brand_key(value) for value in BRAND_IS_PRODUCT}:
            clean_brand = canonical_brand(sub) or sub
            rest = rest.strip()
    if clean_brand and brand_key(clean_brand).startswith("cocacola"):
        clean_brand = "Coca-Cola"
        rest = strip_brand(rest, clean_brand, ["Coca Cola", "CocaCola"])
        rest = re.sub(r"^(?:company|services(?:\s+sa\w*)?)\b\s*", "", rest.strip(), flags=re.I)
    if clean_brand and "bio" in clean_brand.lower():
        rest = re.sub(r"(?<![\wäöüß-])bio(?![\wäöüß-])", " ", rest, flags=re.I)  # „Bio … Kaufland Bio“
    if brand_key(clean_brand or "") not in RETAILERS:
        rest = re.sub(rf"^(?:{'|'.join(RETAILERS)})\s+", "", rest, flags=re.I)  # „netto Gutes Land Hirtenkäse“
    rest = re.sub(r"\b\d{1,2}\s+(?=(?:frische|deutsche|bio|braune|weiße)?\s*(?:\w+\s+)?eier\b)", "", rest, flags=re.I)
    # Geschmack hinter das Produkt: „salzige Popcorn“ → „Popcorn salzig“.
    rest = re.sub(r"^([Ss]alzig|[Ss]üß|[Ss]üss|[Ss]charf|[Pp]ikant|[Ww]ürzig|[Mm]ild)(?:e|es|er|en)\s+([A-ZÄÖÜ]\S*)(?=\s|$)",
                  lambda m: f"{m.group(2)} {m.group(1).lower()}", rest.strip())
    rest = fix_caps(tidy(rest))
    # Verbindungswörter mitten im Namen klein („Frühlingsrollen Mit Hähnchenfleisch“).
    rest = re.sub(r"(?<=\S) (Mit|Aus|Ohne|Und|Nach) (?=\S)", lambda m: f" {m.group(1).lower()} ", rest)
    # „Clementinen Clementinen“ (kaufDA: Name als Marke und als Titel); kurze Doppelwörter wie „Mahi Mahi“ bleiben.
    rest = re.sub(r"\b([\wäöüÄÖÜß-]{5,})(?:\s+\1\b)+", r"\1", rest, flags=re.I)
    if len(rest) > LONG_NAME:
        cut = re.search(r",\s|\s(?:mit|aus|in|im|ohne|nach)\s", rest[12:])
        if cut:
            rest = rest[:12 + cut.start()].strip()
    rest = re.sub(r"\bgtin\b", " ", rest, flags=re.I).strip()
    if len(rest) > 60:
        rest = rest[:60].rsplit(" ", 1)[0]
    # Nach Marke-Entfernen und Kürzen: keine einzelnen oder leeren Anführungszeichen.
    rest = tidy(balance_quotes(rest))
    if rest:
        rest = rest[0].upper() + rest[1:]

    if not clean_brand:
        result = rest or fix_caps(text)
    elif brand_leads:
        result = f"{clean_brand} {rest}" if rest else clean_brand
    elif not rest:
        result = clean_brand
    elif rest.lower().startswith(clean_brand.lower()):
        result = rest
    elif len(clean_brand.split()) > 1 and len(clean_brand.split()[0]) >= 5 \
            and rest.split()[0].lower() == clean_brand.split()[0].lower():
        result = rest  # „Andechser Heumilch“ + Marke „Andechser Natur“: die Marke steht schon vorn
    elif product_first(rest, clean_brand, subcategory, brand_type):
        result = f"{rest.replace(', ', ' ')} {clean_brand}"
    elif rest.split()[0].lower() in LEADING_PREPOSITION:
        result = f"{clean_brand} {rest[0].lower()}{rest[1:]}"
    else:
        result = f"{clean_brand} {rest}"
    if regional and "regional" not in result.lower():
        result = f"{result.replace(', ', ' ')}, regional"
    result = tidy(result)
    return CleanName(result[:240] or original[:240], clean_brand)


# --- Gleiche Produkte erkennen ---------------------------------------------------------------
# Familienschlüssel: Marke + Produktwörter ohne Größe, Reihenfolge und Füllwörter. Artikel mit gleichem
# Schlüssel sind dasselbe Produkt (gleiche Größe = Dublette mit anderem Barcode, andere Größe = Variante).
FAMILY_SYNONYMS = [
    (r"\bmineral\s*wasser\b|\bmineralwasser\b|\btafelwasser\b|\bquellwasser\b", "wasser"),
    (r"\bzero\s+sugar\b|\bnull\s+zucker\b|\bohne\s+zucker\b|\bzuckerfrei\b|\bzero\b", "zero"),
    (r"\bnaturell\b|\bohne\s+kohlensaeure\b", "still"),
]
FAMILY_STOP = {
    "original", "classic", "klassik", "klassisch", "taste", "gout", "coke", "the", "und", "mit", "in", "der",
    "die", "das", "null", "diverse", "sorten", "neu", "new", "flasche", "dose", "pet", "glas",
}


def _fold(value: str) -> str:
    value = value.lower().replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss")
    return re.sub(r"[^a-z0-9 ]+", " ", unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode())


def family_key(name: str, brand: str | None = None) -> str | None:
    """Gleicher Schlüssel = gleiches Produkt, unabhängig von Größe und Schreibweise. None ohne Namen."""
    brand_part = brand_key(re.split(r"\bquelle\b", (brand or "").lower())[0])
    if brand_part.startswith("cocacola"):
        brand_part = "cocacola"
    text = _fold(name or "")
    text = re.sub(r"\bquelle\s+\w+(?:\s+(?:am|an|im|in)\s+(?:der\s+)?\w+)?", " ", text)  # Quellort
    for pattern, replacement in FAMILY_SYNONYMS:
        text = re.sub(pattern, replacement, text)
    brand_words = set(_fold(brand or "").split()) | {brand_part}
    words = {word for word in text.split()
             if word not in FAMILY_STOP and word not in brand_words and not word.isdigit() and len(word) > 1}
    if not words and not brand_part:
        return None
    return f"{brand_part}:{' '.join(sorted(words))}"
