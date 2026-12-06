"""Daily agent: all new German price observations from Open Prices (ODbL).

Open Prices offers no server-side country filter, so the agent pages through
all prices newest-first, stops at the cursor of the previous run and keeps
observations from shops in Germany. Each GTIN becomes its own product.

Automatic verification (decided 2026-10-07): an observation is published
when the product is known to Open Food Facts with a name, the quantity parses
unambiguously, the unit price is plausible, and the internal kaufDA last
check does not report a strong deviation. Everything else stays internal with
review_reasons. kaufDA data is never published.
"""
from __future__ import annotations

import json
import os
import re
import time
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from typing import Any

import requests

from agent_common import (
    USER_AGENT, Terminated, close_stale_runs, finish_update_run, install_sigterm_handler, is_dry_run,
    is_valid_gtin, load_dotenv, require_client, start_update_run,
)
from catalog_identity import parse_package, stable_id
from kaufda_check import KaufdaChecker
from osm_stores_agent import RETAILERS, detect_retailer

SOURCE = "Open Prices"
RUN_SOURCE = "Open Prices DE"
OPEN_PRICES_URL = os.getenv("OPEN_PRICES_BASE_URL", "https://prices.openfoodfacts.org").rstrip("/") + "/api/v1/prices"
FIRST_RUN_DAYS = int(os.getenv("OPEN_PRICES_FIRST_RUN_DAYS", "60"))
PAGE_LIMIT = int(os.getenv("OPEN_PRICES_PAGE_LIMIT", "400"))
# > 0: ignore the cursor once and load all German prices of the last N days (already known ones are skipped).
BACKFILL_DAYS = min(int(os.getenv("OPEN_PRICES_BACKFILL_DAYS", "0") or 0), 90)
KAUFDA_CHECK_DAYS = 14
OBSERVATION_ONLY_REASONS = {"too_old", "kaufda_price_mismatch"}
MAX_AGE_DAYS = 90  # Older observations stay internal; the app marks >30 days as possibly outdated.

# Ordered most specific first; matched against OFF category tags (specific tags come last).
CATEGORY_RULES = [
    ("Drogerie", ("supplements", "vitamins", "open-beauty-facts", "hygiene", "personal-care", "health-beauty",
                  "hair", "shampoos", "deodorants", "soaps", "shower", "suncare", "sunscreen", "sun-protections",
                  "toothpastes", "household", "detergents", "home-garden", "kitchen", "face", "body",
                  "nahrungsergaenzung", "koerperpflege", "zahnpasta", "spuelmittel", "putzmittel", "duschbad")),
    ("Baby", ("baby-food", "baby-milk", "infant")),
    ("Tierbedarf", ("pet-food", "dog-food", "cat-food")),
    ("Tiefkühl", ("frozen", "tiefkuehl", "sorbets", "ice-creams")),
    ("Trockenware", ("nut-butters", "peanut-butters", "almond-butters", "cashew-butters",
                     "coconut-milks", "coconut-creams", "coconut-milk",
                     "spices", "seasonings", "mustards", "ketchups", "pestos", "vinegars", "pickles", "preserves",
                     "broths", "bouillon", "cooking-helpers", "dried-products", "bread-coverings", "honey",
                     "jams", "marmalades", "syrups", "plant-based-spreads", "tofu", "tempeh", "seitan",
                     "konserven", "gewuerz", "brotaufstrich", "pflanzenoele", "pflanzenfette")),
    ("Backen", ("sugar-substitutes", "puddingpulver", "backzutaten", "backmischungen", "fertigteig",
                "dessert-mixes", "mixes-for-jelly-desserts")),
    ("Frische", ("meat-alternatives", "meat-analogues", "fish-analogues", "meat-cuts-substitutes",
                 "cutlets-substitutes", "ham-substitutes", "vegetarian",
                 "vegan-patties", "plant-based-breaded", "sandwiches", "wraps", "burritos", "hamburgers",
                 "cheeseburgers", "falafels", "desserts", "puddings", "mousses", "purees")),
    ("Getränke", ("beverages", "drinks", "waters", "juices", "sodas", "coffees", "teas", "beers", "wines",
                  "spirits", "liqueurs", "ciders", "oat-milks", "soy-milks", "almond-milks", "rice-milks",
                  "getraenke")),
    ("Molkerei", ("dairies", "cheeses", "yogurts", "milks", "butters", "creams", "quark", "milchprodukte")),
    ("Fleisch", ("meats", "sausages", "hams", "poultry", "fishes", "seafood")),
    ("Backwaren", ("breads", "pastries", "viennoiseries", "toasts")),
    ("Süßigkeiten", ("chocolates", "candies", "confectioneries", "biscuits", "cakes", "sweet-snacks",
                     "salty-snacks", "chips", "gummies", "snacks", "protein-bars", "popcorn", "sweet-pies")),
    ("Backen", ("flours", "sugars", "baking", "sweeteners", "food-additives", "yeast", "pastry-helpers",
                "cocoa", "food-decorations", "sprinkles", "bicarbonates", "gelatin", "thickeners")),
    ("Obst", ("fruits",)),
    ("Gemüse", ("vegetables", "potatoes", "salads")),
    ("Trockenware", ("pastas", "rices", "cereals", "breakfast", "canned", "sauces", "spreads", "oils",
                     "condiments", "legumes", "nuts", "soups")),
    ("Frische", ("eggs", "meals", "fresh")),
]
# Names are only a fallback. Explicit compounds precede generic milk/butter/bread words.
# Household goods share the existing Drogerie category; alternatives use Frische/Trockenware.
NAME_CATEGORY_RULES = [
    ("Tierbedarf", r"hunde\w*|katzen\w*|tierfutter|katzenstreu|vogelfutter"),
    ("Baby", r"babynahrung|babykost|babybrei|saeuglings\w*|folgemilch|anfangsmilch|windeln"),
    ("Drogerie", r"shampoo\w*|dusch\w*|spuelmittel|spuelmaschinentabs|geschirr\w*|waschmittel|weichspueler|"
                 r"reiniger|allzweckreiniger|glasreiniger|wc[- ]?reiniger|putzmittel|zahnpasta|zahncreme|zahnseide|"
                 r"zahnbuerste\w*|mundspuelung|deo|deospray|deoroller|deodorant\w*|antitranspirant|seife|cremeseife|"
                 r"fluessigseife|handcreme|bodylotion|koerper\w*|gesichts\w*|rasier\w*|rasur\w*|haarspray|haarkur|"
                 r"haarspuelung|spuelung|conditioner|sonnencreme|sonnenschutz|sonnenmilch|lippenpflege|lippenstift|nagellack|"
                 r"make[- ]?up|watte\w*|binden|tampons|slipeinlagen|kondome|toilettenpapier|kuechenrolle\w*|"
                 r"taschentuecher|feuchttuecher|muellbeutel|alufolie|frischhaltefolie|backpapier|batterien|"
                 r"nahrungsergaenzung\w*|vitamine?|multivitamine?|vitamintabletten|vitaminkapseln|magnesium|zink|tabletten|kapseln|"
                 r"proteinpulver|whey|kreatin|creatin"),
    ("Tiefkühl", r"sorbet\w*|tiefkuehl\w*|tiefgefroren\w*|speiseeis|eiscreme|eisstaebchen|eiswuerfel"),
    ("Getränke", r"(?:hafer|soja|mandel|reis|kokos)[ -]?drink|(?:hafer|soja|mandel|reis)[ -]?milch|pflanzendrink"),
    ("Trockenware", r"erdnussbutter|nussbutter|mandelmus|erdnussmus|cashewmus|kokosmilch|kokoscreme|kokosfett|"
                    r"margarine|pesto\w*|senf|ketchup|mayonnaise|remoulade|sauce\w*|sosse\w*|sojasauce|"
                    r"gewuerz\w*|pfeffer|salz|meersalz|zimt|kuemmel|kurkuma|koriander|oregano|basilikum|"
                    r"muskat\w*|curry\w*|bruehe|gemuesebruehe|rinderbruehe|huehnerbruehe|bouillon|fond|"
                    r"essig|balsamico|oel|olivenoel|rapsoel|sonnenblumenoel|kokosoel|"
                    r"konserve\w*|tomatenmark|passierte tomaten|geschaelte tomaten|gewuerzgurken|"
                    r"brotaufstrich|fruchtaufstrich|aufstrich|marmelade|konfituere|honig|sirup|ahornsirup|agavendicksaft|"
                    r"nudeln|pasta|spaghetti|penne|fusilli|reis|basmatireis|jasminreis|couscous|bulgur|quinoa|"
                    r"haferflocken|muesli|cornflakes|granola|linsen|bohnen|kichererbsen|tofu|tempeh|seitan|"
                    r"nuesse|erdnuesse|walnuesse|haselnuesse|cashew\w*|pistazien|mandeln|rosinen|"
                    r"suppe\w*|eintopf\w*|instantnudeln"),
    ("Getränke", r"mineralwasser|sprudelwasser|trinkwasser|wasser|saft|apfelsaft|orangensaft|multivitaminsaft|"
                 r"nektar|schorle|limonade|cola|limo|eistee|smoothie\w*|drink\w*|kaffee|espresso|cappuccino|"
                 r"tee|kraeutertee|fruechtetee|schwarztee|gruen\w* tee|bier|pils|weizenbier|radler|wein|"
                 r"rotwein|weisswein|sekt|prosecco|vodka|wodka|whisky|whiskey|rum|gin|likoer"),
    ("Frische", r"fleischalternative\w*|falafel|"
                r"fertiggericht\w*|pizza\w*|lasagne|ravioli|tortellini|gnocchi|maultaschen|"
                r"sandwich\w*|wraps?|burritos?|burger|hamburger|cheeseburger|"
                r"pudding|milchreis|dessert\w*|mousse|goetterspeise|eier|ei"),
    ("Fleisch", r"fleisch|hackfleisch|hack|rind\w*|schwein\w*|haehnchen\w*|huehner\w*|puten\w*|"
               r"gefluegel\w*|chicken|beef|steak\w*|schnitzel|nuggets|gyros|salami|schinken|mortadella|"
               r"wurst|bratwurst|bockwurst|leberwurst|wuerstchen|aufschnitt|speck|bacon|lachs|thunfisch|"
               r"hering|forelle|fisch|fischstaebchen|garnelen|shrimp\w*"),
    ("Molkerei", r"milch|vollmilch|buttermilch|butter|joghurt|yoghurt|jogurt|quark|skyr|kefir|sahne|rahm|"
                r"saure sahne|schmand|creme fraiche|kaese|frischkaese|gouda|emmentaler|mozzarella|feta|"
                r"camembert|parmesan|butterkaese|hirtenkaese|huettenkaese"),
    ("Backen", r"backpulver|backmischung\w*|backhefe|hefe|mehl|weizenmehl|dinkelmehl|zucker|puderzucker|"
              r"vanillezucker|gelatine|puddingpulver|sahnesteif|speisestaerke|natron|kuvertuere|kakaopulver|"
              r"backkakao|kakao|suessstoff\w*|suessungsmittel|erythrit|stevia|vanilleextrakt|tortenguss|fertigteig"),
    ("Backwaren", r"brot|vollkornbrot|toast\w*|broetchen|baguette\w*|croissant\w*|brezel\w*|laugen\w*|"
                 r"knaeckebrot|pumpernickel|stuten|fladenbrot"),
    ("Süßigkeiten", r"schokolade\w*|schoko\w*|praline\w*|bonbon\w*|fruchtgummi\w*|gummibaerchen|"
                   r"keks\w*|cookies?|biscuit\w*|waffel\w*|kuchen|muffin\w*|snacks?|riegel|proteinriegel|"
                   r"chips|popcorn|flips|cracker\w*|salzstangen|marzipan|nougat|lakritz|adventskalender"),
    ("Obst", r"aepfel|apfel|bananen?|birnen?|orangen?|mandarinen?|clementinen?|zitronen?|limetten?|"
             r"erdbeeren|himbeeren|heidelbeeren|weintrauben|trauben|ananas|mango|melone\w*|kiwi|pfirsich\w*|"
             r"nektarinen|pflaumen|zwetschgen|kirschen|sauerkirschen|datteln|feigen"),
    ("Gemüse", r"gemuese|kartoffeln|tomaten|gurken|paprika|zucchini|auberginen|karotten|moehren|"
               r"zwiebeln|knoblauch|brokkoli|blumenkohl|spinat|erbsen|champignons|pilze|salat|oliven|mais|"
               r"sauerkraut|rotkohl|rote bete|spargel|ingwer|kuerbis"),
]
NAME_CATEGORY_PATTERNS = [(category, re.compile(r"\b(?:" + words + r")\b"))
                          for category, words in NAME_CATEGORY_RULES]
UNIT_PRICE_BOUNDS = {"g": (Decimal("0.05"), Decimal("150")), "ml": (Decimal("0.05"), Decimal("150")),
                     "each": (Decimal("0.01"), Decimal("50"))}


def _category_text(value: str) -> str:
    return value.casefold().translate(str.maketrans({"ä": "ae", "ö": "oe", "ü": "ue"}))


def category_for(tags: list[str] | None, name: str = "") -> str:
    leaves = {_category_text(tag).split(":", 1)[-1] for tag in tags or []}
    if "frozen-foods" not in leaves:
        if leaves & {"oat-based-drinks", "soy-based-drinks", "almond-based-drinks",
                     "rice-based-drinks", "coconut-based-drinks"}:
            return "Getränke"
        if "coconut-milks" in leaves or (
            "coconut-milks-and-creams" in leaves and "kokosmilch" in _category_text(name).replace("-", "").replace(" ", "")
        ):
            return "Trockenware"
    for tag in reversed(tags or []):
        tag = _category_text(tag)
        for category, keys in CATEGORY_RULES:
            if any(key in tag for key in keys):
                return category
        # Some OFF tags contain untranslated German labels, even with an en: prefix.
        for category, pattern in NAME_CATEGORY_PATTERNS:
            if pattern.search(tag.split(":", 1)[-1].replace("-", " ")):
                return category
    name = _category_text(name or "")
    # Ingredients after these separators must not outrank the actual product:
    # e.g. Mortadella mit Pistazien, Thunfisch in eigenem Saft.
    name = re.split(r"\s+(?:mit|in|aus)\s+", name, maxsplit=1)[0]
    for category, pattern in NAME_CATEGORY_PATTERNS:
        if pattern.search(name):
            if category in {"Molkerei", "Fleisch"} and re.search(
                    r"\b(?:vegan\w*|vegetarisch\w*|veggie|pflanzlich\w*)\b", name):
                return "Frische"
            return category
    return "Sonstiges"


def package_for(product: dict[str, Any]) -> dict | None:
    """Parses the quantity label, tidying common spellings; drained weights stay ambiguous."""
    text = (product.get("quantity") or "").replace("℮", "").strip()
    if "=" in text:
        text = text.split("=")[-1]
    text = re.sub(r"\s*\(.*\)\s*$", "", text)
    text = re.sub(r"(?i)\b(liter|litre)\b", "l", re.sub(r"(?i)\bgramm?\b", "g", text)).replace("*", "x")
    package = parse_package(text)
    if package or text:
        return package
    amount, unit = product.get("product_quantity"), product.get("product_quantity_unit")
    if isinstance(amount, (int, float)) and amount > 0 and unit in {"g", "ml"}:
        return parse_package(f"{Decimal(str(amount)).normalize():f} {unit}")
    return None


def unit_price_plausible(price: Decimal, package: dict) -> tuple[bool, Decimal | None, str | None]:
    """Price per kg / l / piece and whether it lies within broad grocery bounds."""
    bounds = UNIT_PRICE_BOUNDS.get(package["unit"])
    if not bounds:
        return False, None, None
    total = Decimal(package["total"])
    if package["unit"] == "each":
        per, unit = price / total, "Stück"
    else:
        per, unit = price / total * 1000, "kg" if package["unit"] == "g" else "l"
    return bounds[0] <= per <= bounds[1], per.quantize(Decimal("0.01")), unit


def build_records(item: dict[str, Any], stores: dict[str, dict], checker: KaufdaChecker | None,
                  today: date) -> dict[str, Any] | None:
    """Turns one Open Prices item into product, article and observation rows, or None if out of scope."""
    location = item.get("location") or {}
    product = item.get("product") or {}
    gtin = item.get("product_code") or ""
    # Only real shops: relations are regions such as a federal state, not a place to buy.
    if (location.get("osm_address_country_code") != "DE" or item.get("type") != "PRODUCT"
            or (item.get("location_osm_type") or "").upper() not in {"NODE", "WAY"}
            or location.get("osm_tag_key") not in {None, "shop"}
            or item.get("currency") != "EUR" or item.get("duplicate_of") or item.get("price_per")
            or not is_valid_gtin(gtin) or not item.get("price") or float(item["price"]) <= 0):
        return None

    price = Decimal(str(item["price"])).quantize(Decimal("0.01"))
    name = (product.get("product_name") or item.get("product_name") or "").strip()
    brand = (product.get("brands") or "").split(",")[0].strip() or None
    display_name = name if not brand or brand.lower() in name.lower() else f"{brand} {name}"
    category = category_for(product.get("categories_tags") or [], name)
    package = package_for(product)
    reasons = []
    if product.get("source") != "off" or not name:
        reasons.append("not_in_open_food_facts")
    if not package:
        reasons.append("quantity_ambiguous")
    unit_price = unit = None
    if package:
        plausible, unit_price, unit = unit_price_plausible(price, package)
        if not plausible:
            reasons.append("unit_price_implausible")

    osm_type, osm_id = (item.get("location_osm_type") or "").lower(), item.get("location_osm_id")
    location_ref = f"{osm_type}/{osm_id}" if osm_type and osm_id else None
    store = stores.get(location_ref or "")
    retailer_id = store["retailer_id"] if store else detect_retailer(
        {"brand": location.get("osm_brand") or "", "name": location.get("osm_name") or ""})
    retailer_name = RETAILERS[retailer_id][0] if retailer_id else (location.get("osm_brand") or location.get("osm_name") or "Markt")
    observed = date.fromisoformat(item["date"])

    if (today - observed).days > MAX_AGE_DAYS:
        reasons.append("too_old")

    check = None
    if not reasons and checker and (today - observed).days <= KAUFDA_CHECK_DAYS:
        check = checker.check(retailer_id, display_name, category, float(price))
        if check["status"] == "mismatch":
            reasons.append("kaufda_price_mismatch")

    product_id = f"gtin_{gtin}"
    article_id = stable_id("open-prices-gtin", gtin)
    verified = not reasons
    # Age and the kaufDA check concern this observation only, not the product itself.
    article_reasons = [r for r in reasons if r not in OBSERVATION_ONLY_REASONS]
    discounted = bool(item.get("price_is_discounted"))
    regular = item.get("price_without_discount")
    city = location.get("osm_address_city")
    return {
        "product": {"id": product_id, "name": display_name[:240] or gtin, "category": category,
                    "package_size": (product.get("quantity") or "unbekannt")[:60],
                    "search_terms": [term for term in {name, display_name} if term], "barcodes": [gtin]},
        "article": {
            "id": article_id, "product_id": product_id, "product_type": "gtin", "source": SOURCE,
            "source_product_ref": gtin, "gtin": gtin, "name": display_name[:240] or gtin, "brand_name": brand,
            "brand_type": "unknown", "package": package, "comparison_key": f"gtin:{gtin}",
            "review_status": "needs_review" if article_reasons else "verified",
            "review_reasons": article_reasons,
            "evidence_url": f"https://world.openfoodfacts.org/product/{gtin}",
            "automatic_values": {"verified_by": "open_prices_de_agent", "category": category},
        },
        "observation": {
            "id": stable_id("open-prices-price", str(item["id"])), "product_id": product_id, "article_id": article_id,
            "retailer_id": retailer_id, "store_id": store["id"] if store else None,
            "product_name": display_name[:240] or gtin, "brand_name": brand, "brand_type": "unknown",
            "retailer_name": retailer_name, "price": str(price), "currency": "EUR",
            "unit_price": str(unit_price) if unit_price is not None else None, "unit": unit,
            "observed_at": f"{observed.isoformat()}T12:00:00+00:00",
            "offer_type": "sale" if discounted else "regular",
            "regular_price": str(regular) if discounted and regular and float(regular) >= float(price) else None,
            "source": SOURCE, "source_url": f"https://prices.openfoodfacts.org/prices/{item['id']}",
            "source_license": "ODbL 1.0", "source_ref": str(item["id"]), "price_basis": "pack",
            "country_code": "DE", "region": store["state"] if store else None,
            "location_label": ", ".join(filter(None, [retailer_name, city])),
            "location_source_ref": location_ref, "confidence": 0.85 if verified else 0.6,
            "is_public": verified, "review_reasons": reasons,
            # Internal only: raw_payload is not readable for anon/authenticated.
            "raw_payload": {"open_prices_id": item["id"], "proof_id": item.get("proof_id"), "kaufda_check": check},
        },
    }


def list_params(page: int, oldest: date) -> dict[str, Any]:
    """Open Prices filters server-side: only shops in Germany, nothing older than the publication limit."""
    return {"order_by": "-id", "size": 100, "page": page, "location__osm_address_country_code": "DE",
            "date__gte": oldest.isoformat()}


def get_page(session: requests.Session, params: dict[str, Any]) -> dict[str, Any]:
    last_error: Exception | None = None
    for attempt in range(3):
        try:
            response = session.get(OPEN_PRICES_URL, params=params, timeout=90)
        except (requests.ConnectionError, requests.Timeout) as error:
            last_error = error
            time.sleep(20 * (attempt + 1))
            continue
        if response.status_code in {429, 502, 503, 504}:
            last_error = requests.HTTPError(f"HTTP {response.status_code}")
            time.sleep(20 * (attempt + 1))
            continue
        if response.status_code == 404 and params.get("page", 1) > 1:
            return {"items": []}  # Open Prices answers 404 past the last page
        response.raise_for_status()
        return response.json()
    raise last_error or RuntimeError("Open Prices unavailable")


def fetch_new_items(session: requests.Session, cursor: int | None, oldest: date) -> tuple[list[dict], int | None]:
    items, newest = [], None
    for page in range(1, PAGE_LIMIT + 1):
        batch = get_page(session, list_params(page, oldest)).get("items", [])
        if not batch:
            break
        newest = newest or batch[0]["id"]
        for item in batch:
            if cursor is not None and item["id"] <= cursor:
                return items, newest
            items.append(item)
        time.sleep(0.3)
    return items, newest


def last_cursor(client) -> int | None:
    rows = (client.table("update_runs").select("report").eq("source", RUN_SOURCE).eq("status", "succeeded")
            .order("started_at", desc=True).limit(1).execute().data)
    return rows[0]["report"].get("cursor") if rows else None


def load_stores(client, refs: set[str]) -> dict[str, dict]:
    stores, refs = {}, sorted(refs)
    for offset in range(0, len(refs), 200):
        for row in (client.table("stores").select("id,retailer_id,state,source_ref").eq("source", "OpenStreetMap")
                    .in_("source_ref", refs[offset:offset + 200]).execute().data):
            stores[row["source_ref"]] = row
    return stores


def existing_refs(client, refs: list[str]) -> set[str]:
    found = set()
    for offset in range(0, len(refs), 200):
        found.update(row["source_ref"] for row in client.table("price_observations").select("source_ref")
                     .eq("source", SOURCE).in_("source_ref", refs[offset:offset + 200]).execute().data)
    return found


def main() -> None:
    load_dotenv()
    dry_run = is_dry_run()
    client = require_client()
    today = datetime.now(UTC).date()
    install_sigterm_handler()
    report: dict[str, Any] = {"status": "failed", "dry_run": dry_run, "imported": 0, "published": 0}
    run_id = None
    try:
        if client:
            report["closed_stale_runs"] = close_stale_runs(client, RUN_SOURCE, older_than_minutes=90)
            run_id = start_update_run(client, RUN_SOURCE)
        cursor = last_cursor(client) if client else None
        # First run: FIRST_RUN_DAYS back; backfill: the whole publication window, cursor ignored.
        window = BACKFILL_DAYS or (FIRST_RUN_DAYS if cursor is None else MAX_AGE_DAYS)
        with requests.Session() as session:
            session.headers.update({"User-Agent": USER_AGENT, "Accept": "application/json"})
            items, newest = fetch_new_items(session, None if BACKFILL_DAYS else cursor, today - timedelta(days=window))
        if BACKFILL_DAYS:
            report["backfill_days"] = BACKFILL_DAYS
            newest = max(filter(None, [newest, cursor]), default=None)
        german = [item for item in items if (item.get("location") or {}).get("osm_address_country_code") == "DE"]
        report.update(fetched=len(items), german=len(german), cursor=newest or cursor, previous_cursor=cursor)
        refs = {f"{(i.get('location_osm_type') or '').lower()}/{i.get('location_osm_id')}" for i in german}
        stores = load_stores(client, refs) if client else {}
        checker = KaufdaChecker(budget=int(os.getenv("KAUFDA_CHECK_BUDGET", "120")))
        records = [r for item in german if (r := build_records(item, stores, checker, today))]
        if client:
            known = existing_refs(client, [r["observation"]["source_ref"] for r in records])
            records = [r for r in records if r["observation"]["source_ref"] not in known]
            report["already_imported"] = len(known)
        products = {r["product"]["id"]: r["product"] for r in records}
        # A GTIN counts as verified once any of its observations passed all checks.
        articles: dict[str, dict] = {}
        for record in records:
            article = record["article"]
            if article["id"] not in articles or article["review_status"] == "verified":
                articles[article["id"]] = article
        observations = [r["observation"] for r in records]
        if client:
            for name, rows in (("products", list(products.values())), ("catalog_articles", list(articles.values())),
                               ("price_observations", observations)):
                for offset in range(0, len(rows), 200):
                    client.table(name).upsert(rows[offset:offset + 200]).execute()
        reasons: dict[str, int] = {}
        for row in observations:
            for reason in row["review_reasons"]:
                reasons[reason] = reasons.get(reason, 0) + 1
        report.update(imported=len(observations), published=sum(r["is_public"] for r in observations),
                      products=len(products), verified_articles=sum(a["review_status"] == "verified"
                                                                    for a in articles.values()),
                      review_reasons=reasons, matched_stores=sum(bool(r["store_id"]) for r in observations),
                      kaufda_check=checker.stats, status="succeeded")
        if dry_run:
            report["samples"] = observations[:3]
    except BaseException as error:  # includes Terminated: the run must always be closed as failed
        report["error_type"] = type(error).__name__
        report["status"] = "failed"
        if not isinstance(error, (Terminated, KeyboardInterrupt)):
            raise
    finally:
        if client and run_id:
            finish_update_run(client, run_id, status=report["status"], report=report)
        print(json.dumps(report, ensure_ascii=False, indent=2, default=str))
    if report["status"] != "succeeded":
        raise SystemExit(1)


if __name__ == "__main__":
    main()
