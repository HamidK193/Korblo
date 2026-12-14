"""Agent: Produkt- und Preisdaten aus Partner-Produktfeeds (Awin) für Online-Shops.

Welche Feeds es gibt, wie ihre Spalten heißen und ob sie laufen, steht in data/partner_feeds.json
(Anleitung docs/PARTNERFEEDS.md). Die Feed-URL enthält den Zugangsschlüssel: Sie kommt nur aus der
Umgebungsvariable bzw. dem GitHub-Secret, dessen NAME in `url_env` steht, und erscheint nie in
Bericht, Log oder Fehlermeldung.

Ablauf je Feed: streamend laden (gzip erkannt, Größen- und Zeitgrenze), Zeilen lesen (Awin-CSV mit
Komma/Tab/Pipe oder JSON Lines im Google-Format), normalisieren (Preis, GTIN mit Prüfziffer,
Verfügbarkeit, Angebot), über die GTIN an vorhandene Katalogartikel hängen bzw. neue anlegen und je
Feed-Artikel genau eine Preisbeobachtung mit stabiler ID schreiben. Was ein vollständiger Lauf nicht
mehr findet, bekommt `valid_until` = gestern.

Online-Preise sind keine Marktpreise: eigene Händler (`retailers.channel = 'online'`), keine Filiale,
`location_label` „Online-Shop“ und nicht öffentlich, bis die Apps Online-Shops getrennt zeigen.

    python partner_feed_agent.py                        # schreibt (Service-Rolle nötig)
    PRICEFUCHS_DRY_RUN=1 python partner_feed_agent.py   # nur laden und zählen
"""
from __future__ import annotations

import codecs
import csv
import io
import json
import os
import re
import zlib
from collections import Counter
from datetime import UTC, datetime, timedelta
from decimal import Decimal, InvalidOperation
from itertools import chain
from pathlib import Path
from typing import Any, Iterable, Iterator
from urllib.parse import parse_qs, urlencode, urlsplit, urlunsplit

from agent_common import (
    ROOT, USER_AGENT, Deadline, Terminated, close_stale_runs, drop_missing_columns, finish_update_run,
    install_sigterm_handler, is_dry_run, is_valid_gtin, load_dotenv, require_client, start_update_run,
)
from catalog_identity import package_key, parse_package, stable_id
from category_taxonomy import classify, extra_categories
from pack_labels import display_package
from price_checks import correction_counts, sanitize_observation, unit_price_from_package
from product_names import clean_product_name, family_key
from product_types import match_type
from store_brands import basic_brand, brand_type_for

CONFIG_FILE = ROOT / "data" / "partner_feeds.json"
RUN_SOURCE = "Partnerfeeds"
SOURCE_PREFIX = "Partnerfeed "
ARTICLE_SOURCE = "Partnerfeed"
FORMATS = {"awin_csv", "jsonl"}
CANONICAL_FIELDS = ("id", "title", "gtin", "price", "sale_price", "old_price", "currency", "link", "product_url",
                    "image_link", "availability", "brand", "category", "size", "updated")
MAX_DOWNLOAD_MB = float(os.getenv("PARTNER_FEED_MAX_MB", "300"))
MAX_UNPACKED_MB = float(os.getenv("PARTNER_FEED_MAX_UNPACKED_MB", "2000"))
MAX_ITEMS = int(os.getenv("PARTNER_FEED_MAX_ITEMS", "300000"))
MAX_SECONDS = float(os.getenv("PARTNER_FEED_MAX_SECONDS", "2400"))
CONNECT_TIMEOUT, READ_TIMEOUT = 15, 120
CONFIDENCE = 0.8
# Ein vollständiger Lauf mit weniger als der Hälfte der bisher aktiven Artikel ist verdächtig
# (abgeschnittener oder leerer Feed): dann wird nichts ausgeblendet.
RETIRE_MIN_SHARE = 0.5
RETIRE_MIN_ACTIVE = 20
MAX_BAD_LINE_SHARE = 0.2
ENV_NAME = re.compile(r"^[A-Z][A-Z0-9_]{2,80}$")
TRACKING_HOSTS = ("awin1.com", "zenaps.com", "awin.com")
TRACKING_PARAMS = re.compile(r"^(utm_.*|awc|gclid|fbclid|sv1|sv_campaign_id|clickref|aw_.*|cmpid|campaign|ref)$", re.I)
SIZE_IN_TEXT = re.compile(
    r"(?<![\w,.])(?:\d+\s*[x×]\s*)?\d+(?:[.,]\d+)?\s*(?:kg|g|ml|cl|l|liter|stück|stk\.?)(?![\w])", re.I)
PRICE_TEXT = re.compile(r"^\s*(?:(EUR|€)\s*)?(\d{1,6}(?:[.,]\d{1,2})?)\s*(EUR|€|[A-Z]{3})?\s*$", re.I)


class FeedError(Exception):
    """Fehler beim Laden eines Feeds; die Meldung ist ein fester Code, nie die URL."""


# --- Konfiguration ---------------------------------------------------------------------------------

def load_config(path: Path = CONFIG_FILE) -> dict[str, Any]:
    config = json.loads(path.read_text(encoding="utf-8"))
    if config.get("version") != 1:
        raise ValueError("Unsupported partner feed config version")
    seen: set[str] = set()
    for feed in config["feeds"]:
        feed_id = feed.get("id") or ""
        if not re.fullmatch(r"[a-z0-9_]+", feed_id) or feed_id in seen:
            raise ValueError(f"Invalid or duplicate feed id: {feed_id!r}")
        seen.add(feed_id)
        if feed.get("format") not in FORMATS:
            raise ValueError(f"{feed_id}: unknown format")
        if feed.get("channel") != "online":
            raise ValueError(f"{feed_id}: partner feeds are online shops (channel 'online')")
        if not ENV_NAME.match(feed.get("url_env") or ""):
            raise ValueError(f"{feed_id}: url_env must be the NAME of an environment variable, not a URL")
        if not feed.get("shop_name") or not feed.get("retailer_id"):
            raise ValueError(f"{feed_id}: shop_name and retailer_id are required")
        unknown = set(feed.get("fields") or {}) - set(CANONICAL_FIELDS)
        if unknown:
            raise ValueError(f"{feed_id}: unknown fields {sorted(unknown)}")
    return config


def feed_fields(config: dict, feed: dict) -> dict[str, list[str]]:
    """Spaltennamen je Feld: Format-Vorgabe, je Feed überschreibbar (Text oder Liste)."""
    fields = {name: list(values) for name, values in config["formats"][feed["format"]]["fields"].items()}
    for name, values in (feed.get("fields") or {}).items():
        fields[name] = [values] if isinstance(values, str) else list(values)
    return {name: fields.get(name, []) for name in CANONICAL_FIELDS}


def source_name(feed: dict) -> str:
    return SOURCE_PREFIX + feed["shop_name"]


def published(config: dict, feed: dict) -> bool:
    """Öffentlich nur, wenn der Feed es will UND die Apps Online-Shops getrennt zeigen können."""
    return bool(feed.get("public", False)) and bool(config.get("apps_show_online_shops", False))


# --- Laden ---------------------------------------------------------------------------------------

class _LimitedChunks(io.RawIOBase):
    """Liest Bytes aus einem Chunk-Iterator und bricht bei Größe oder Zeit ab."""

    def __init__(self, chunks: Iterable[bytes], limit: int, deadline: Deadline | None, code: str) -> None:
        self.chunks, self.limit, self.deadline, self.code = iter(chunks), limit, deadline, code
        self.buffer, self.total = b"", 0

    def readable(self) -> bool:
        return True

    def readinto(self, target) -> int:
        while not self.buffer:
            if self.deadline and self.deadline.expired():
                raise FeedError("timeout")
            chunk = next(self.chunks, None)
            if chunk is None:
                return 0
            self.total += len(chunk)
            if self.total > self.limit:
                raise FeedError(self.code)
            self.buffer = chunk
        size = min(len(target), len(self.buffer))
        target[:size] = self.buffer[:size]
        self.buffer = self.buffer[size:]
        return size


def _gunzip(chunks: Iterable[bytes]) -> Iterator[bytes]:
    """Entpackt gzip (auch mehrteilig) Stück für Stück."""
    decoder = zlib.decompressobj(16 + zlib.MAX_WBITS)
    for chunk in chunks:
        while chunk:
            yield decoder.decompress(chunk)
            if decoder.eof:
                chunk = decoder.unused_data
                decoder = zlib.decompressobj(16 + zlib.MAX_WBITS)
            else:
                chunk = b""
    yield decoder.flush()


def _safe_chunks(response) -> Iterator[bytes]:
    try:
        for chunk in response.iter_content(chunk_size=256 * 1024):
            if chunk:
                yield chunk
    except FeedError:
        raise
    except Exception as error:  # noqa: BLE001 - Meldungen von requests enthalten die URL
        raise FeedError(f"download_{type(error).__name__}") from None


def open_feed(session, url: str, *, deadline: Deadline | None = None,
              max_bytes: int | None = None, max_unpacked: int | None = None):
    """Öffnet den Feed als Text-Stream (gzip-fähig). Fehler sind FeedError mit festem Code."""
    max_bytes = max_bytes or int(MAX_DOWNLOAD_MB * 1_000_000)
    max_unpacked = max_unpacked or int(MAX_UNPACKED_MB * 1_000_000)
    try:
        response = session.get(url, stream=True, timeout=(CONNECT_TIMEOUT, READ_TIMEOUT),
                               headers={"User-Agent": USER_AGENT, "Accept-Encoding": "gzip"})
    except Exception as error:  # noqa: BLE001 - nie str(error): enthält die URL
        raise FeedError(f"download_{type(error).__name__}") from None
    if response.status_code != 200:
        response.close()
        raise FeedError(f"http_{response.status_code}")
    length = response.headers.get("Content-Length", "")
    if length.isdigit() and int(length) > max_bytes:
        response.close()
        raise FeedError("too_large")
    raw = io.BufferedReader(_LimitedChunks(_safe_chunks(response), max_bytes, deadline, "too_large"))
    if raw.peek(2)[:2] == b"\x1f\x8b":
        chunks = _gunzip(iter(lambda: raw.read(256 * 1024), b""))
        unpacked = io.BufferedReader(_LimitedChunks(chunks, max_unpacked, deadline, "too_large_unpacked"))
    else:
        unpacked = raw
    return response, io.TextIOWrapper(unpacked, encoding="utf-8-sig", errors="replace", newline="")


# --- Zeilen lesen --------------------------------------------------------------------------------

def sniff_delimiter(header: str, configured: str | None = None) -> str:
    if configured and configured != "auto":
        return "\t" if configured in {"tab", "\\t"} else configured
    return max([",", "\t", "|", ";"], key=header.count)


def iter_rows(fmt: str, text, *, delimiter: str | None = None, stats: Counter | None = None) -> Iterator[dict]:
    """Zeilen als dict. Kaputte JSON-Zeilen zählen in stats['bad_lines']."""
    stats = stats if stats is not None else Counter()
    if fmt == "jsonl":
        for line in text:
            line = line.strip()
            if not line:
                continue
            try:
                row = json.loads(line)
            except ValueError:
                stats["bad_lines"] += 1
                continue
            if isinstance(row, dict):
                yield row
            else:
                stats["bad_lines"] += 1
        return
    header = text.readline()
    if not header.strip():
        return
    csv.field_size_limit(10_000_000)
    reader = csv.DictReader(chain([header], text), delimiter=sniff_delimiter(header, delimiter))
    for row in reader:
        if None in row:  # mehr Spalten als die Kopfzeile: verrutschte Zeile
            stats["bad_lines"] += 1
            continue
        yield row


def first(row: dict, names: list[str]) -> Any:
    """Erster nicht leerer Wert; Listen ergeben ihr erstes Element."""
    for name in names:
        value = row.get(name)
        if isinstance(value, list):
            value = next((item for item in value if item not in (None, "")), None)
        if isinstance(value, str):
            value = value.strip()
        if value not in (None, "") and value != {}:
            return value
    return None


# --- Normalisieren -------------------------------------------------------------------------------

def parse_price(value: Any, currency: str | None = None) -> tuple[Decimal | None, str | None]:
    """„1.99 EUR“, „1.99“, „EUR 1,99“ oder {"value": "1.99", "currency": "EUR"} → (Preis, Währung)."""
    if isinstance(value, dict):
        currency = value.get("currency") or currency
        value = value.get("value") or value.get("amount")
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        value = str(value)
    if not isinstance(value, str):
        return None, None
    match = PRICE_TEXT.match(value)
    if not match:
        return None, None
    try:
        price = Decimal(match[2].replace(",", "."))
    except InvalidOperation:
        return None, None
    unit = (match[1] or match[3] or currency or "EUR").upper().replace("€", "EUR")
    if not 0 < price < 1000:
        return None, unit
    return price.quantize(Decimal("0.01")), unit


def normalize_gtin(value: Any) -> str | None:
    """GTIN aus Feldtext (Leerzeichen, Apostroph); 14 Stellen mit führender 0 werden EAN-13."""
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        value = str(int(value)) if float(value).is_integer() else str(value)
    if not isinstance(value, str):
        return None
    text = re.sub(r"[\s'-]", "", value)
    if len(text) == 14 and text.startswith("0"):
        text = text[1:]
    return text if is_valid_gtin(text) else None


def in_stock(value: Any, out_values: set[str]) -> bool:
    if value is None:
        return True
    text = str(value).strip().lower().replace("https://schema.org/", "").replace("http://schema.org/", "")
    return text not in out_values


def _package_text(text: str) -> str:
    text = re.sub(r"(?i)\b(liter|litre)\b", "l", text.replace("℮", ""))
    text = re.sub(r"(?i)\bgramm?\b", "g", text).replace("*", "x")
    centi = re.fullmatch(r"\s*(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*cl\s*", text, re.I)
    if centi:
        amount = Decimal(centi[2].replace(",", ".")) * 10
        text = f"{centi[1] + ' x ' if centi[1] else ''}{amount.normalize():f} ml"
    return text.strip()


def package_from(size: Any, title: str) -> dict | None:
    """Packung aus einem Größenfeld, sonst aus genau einer Mengenangabe im Titel (mehrere = unklar)."""
    if isinstance(size, str) and size.strip():
        package = parse_package(_package_text(size))
        if package:
            return package
    found = {package_key(p): p for match in SIZE_IN_TEXT.finditer(title or "")
             if (p := parse_package(_package_text(match[0])))}
    return next(iter(found.values())) if len(found) == 1 else None


def plain_url(product_url: Any, partner_link: Any) -> str | None:
    """Produktseite ohne Partner-Tracking: eigenes Feld, sonst Ziel (ued) im Awin-Link; nur https."""
    candidates = [product_url, partner_link]
    for value in candidates:
        if not isinstance(value, str) or not value.startswith(("http://", "https://")):
            continue
        parts = urlsplit(value)
        host = (parts.hostname or "").lower()
        if any(host == domain or host.endswith("." + domain) for domain in TRACKING_HOSTS):
            target = (parse_qs(parts.query).get("ued") or [None])[0]
            if not target:
                continue
            parts = urlsplit(target)
            host = (parts.hostname or "").lower()
            if any(host == domain or host.endswith("." + domain) for domain in TRACKING_HOSTS):
                continue
        if parts.scheme != "https" or not host:
            continue
        query = [(key, item) for key, items in parse_qs(parts.query, keep_blank_values=True).items()
                 for item in items if not TRACKING_PARAMS.match(key)]
        return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), ""))
    return None


def category_tags(value: Any) -> list[str]:
    """Feed-Kategorie („Lebensmittel > Milch“) als Tag-Liste für category_taxonomy.classify."""
    if not isinstance(value, str):
        return []
    return [f"de:{part.strip().replace(' ', '-')}" for part in re.split(r"\s*[>|/]\s*", value) if part.strip()][:6]


def normalize_item(row: dict, fields: dict[str, list[str]], out_values: set[str]) -> dict | str:
    """Eine Feedzeile → normalisiertes dict, oder ein Grund, warum sie übersprungen wird."""
    item_id = first(row, fields["id"])
    if item_id is None:
        return "missing_id"
    title = first(row, fields["title"])
    if not isinstance(title, str) or not title:
        return "missing_title"
    gtin = normalize_gtin(first(row, fields["gtin"]))
    if gtin is None:
        return "bad_gtin"
    if not in_stock(first(row, fields["availability"]), out_values):
        return "out_of_stock"
    currency = first(row, fields["currency"])
    price, unit = parse_price(first(row, fields["price"]), currency if isinstance(currency, str) else None)
    if unit and unit != "EUR":
        return "other_currency"
    if price is None:
        return "bad_price"
    regular = None
    sale, sale_unit = parse_price(first(row, fields["sale_price"]), unit)
    old, _ = parse_price(first(row, fields["old_price"]), unit)
    if sale is not None and sale_unit == "EUR" and sale < price:
        price, regular = sale, price
    elif old is not None and old > price:
        regular = old
    link = first(row, fields["link"])
    brand = first(row, fields["brand"])
    return {
        "item_id": str(item_id)[:200], "title": title[:300], "gtin": gtin, "price": price, "regular_price": regular,
        "brand": brand if isinstance(brand, str) else None,
        "partner_link": link if isinstance(link, str) else None,
        "source_url": plain_url(first(row, fields["product_url"]), link),
        "image_link": first(row, fields["image_link"]),
        "category": first(row, fields["category"]),
        "size": first(row, fields["size"]),
        "updated": first(row, fields["updated"]),
    }


# --- Datensätze ----------------------------------------------------------------------------------

def build_records(item: dict, feed: dict, config: dict, existing: dict | None, fetched_at: str) -> dict | str:
    """Produkt-, Artikel- und Beobachtungszeile für einen Feed-Artikel, oder ein Grund zum Überspringen."""
    gtin, title = item["gtin"], item["title"]
    tags = category_tags(item.get("category"))
    classification = classify(tags, title)
    package = package_from(item.get("size"), title)
    shown = clean_product_name(title, item.get("brand"), subcategory=classification.subcategory, gtin=gtin)
    reasons: list[str] = []
    product = article = None
    if existing:
        article_id, product_id = existing["id"], existing["product_id"]
        name, brand = existing.get("name") or shown.name, existing.get("brand_name") or shown.brand
        known = existing.get("package")
        if package and known and package_key(package) != package_key(known):
            reasons.append("package_mismatch")  # gleiche GTIN, andere Menge: erst prüfen
        package = known or package
        if existing.get("review_status") != "verified":
            reasons.append("article_not_verified")
    else:
        if not feed.get("create_articles", True):
            return "unknown_gtin"
        allowed = set(feed.get("categories") or config.get("default_categories") or [])
        if allowed and classification.category_id not in allowed:
            return "category_not_allowed"
        article_id, product_id = stable_id("open-prices-gtin", gtin), f"gtin_{gtin}"
        name, brand = shown.name, shown.brand
        raw_display = title if not item.get("brand") or item["brand"].lower() in title.lower() \
            else f"{item['brand']} {title}"
        article_reasons = [reason for reason, missing in (("quantity_ambiguous", package is None),
                                                          ("evidence_missing", not item["source_url"])) if missing]
        product = {
            "id": product_id, "name": name[:240], "category": classification.category,
            "subcategory": classification.subcategory,
            "extra_categories": extra_categories(classification, tags, title),
            "basic_type": getattr(match_type(raw_display, package), "id", None) if basic_brand(brand) else None,
            "package_size": display_package((item.get("size") if isinstance(item.get("size"), str) else None)
                                            or (package or {}).get("original") or "unbekannt", raw_display,
                                            classification.category_id == "getraenke")[:60],
            "search_terms": sorted({term for term in (title, name) if term}), "barcodes": [gtin],
        }
        article = {
            "id": article_id, "product_id": product_id, "product_type": "gtin", "source": ARTICLE_SOURCE,
            "source_product_ref": gtin, "gtin": gtin, "name": name[:240], "brand_name": brand,
            "family_key": family_key(name, brand), "brand_type": brand_type_for(brand, None, classification.subcategory, name), "package": package,
            "comparison_key": f"gtin:{gtin}",
            "review_status": "needs_review" if article_reasons else "verified", "review_reasons": article_reasons,
            # Nie der Partnerlink: evidence_url ist für alle lesbar.
            "evidence_url": item["source_url"],
            "automatic_values": {"verified_by": "partner_feed_agent", "origin": f"partner_feed:{feed['id']}",
                                 "category": classification.category, "source_name": title[:240],
                                 "source_brand": item.get("brand")},
        }
        reasons.extend(article_reasons)
    public = published(config, feed) and not reasons
    if not published(config, feed):
        reasons.append("online_shop_not_public")
    unit_price = unit_price_from_package(item["price"], package)
    observation = {
        "id": stable_id("partner-feed-price", f"{feed['id']}:{item['item_id']}"),
        "product_id": product_id, "article_id": article_id,
        "retailer_id": feed["retailer_id"], "store_id": None, "retailer_name": feed["shop_name"],
        "product_name": name[:240], "brand_name": brand, "brand_type": brand_type_for(brand, None, classification.subcategory, name),
        "price": str(item["price"]), "currency": "EUR",
        "unit_price": str(unit_price[0].quantize(Decimal("0.01"))) if unit_price else None,
        "unit": unit_price[1] if unit_price else None,
        "observed_at": fetched_at, "valid_from": None, "valid_until": None,
        "offer_type": "sale" if item["regular_price"] else "regular",
        "regular_price": str(item["regular_price"]) if item["regular_price"] else None,
        "requires_app": False, "is_personalized": False,
        "source": source_name(feed), "source_url": item["source_url"],
        "source_license": f"Partnerfeed ({feed.get('network') or 'Awin'}), nur Anzeige",
        "source_ref": item["item_id"], "price_basis": "pack", "country_code": "DE", "region": None,
        "location_label": "Online-Shop", "location_source_ref": None,
        "confidence": CONFIDENCE, "is_public": public, "review_reasons": reasons,
        # raw_payload ist für anon/authenticated nicht lesbar. Den Partnerlink zeigen die Apps später nur
        # mit der Kennzeichnung „Partnerlink“ (docs/MONETARISIERUNG.md).
        "raw_payload": {"feed": feed["id"], "item_id": item["item_id"], "partner_link": item["partner_link"],
                        "image_link": item.get("image_link"), "feed_category": item.get("category"),
                        "feed_updated": item.get("updated"), "feed_title": title[:300]},
    }
    corrections = sanitize_observation(observation, package)
    if observation["offer_type"] == "sale" and not observation["regular_price"]:
        observation["offer_type"] = "regular"  # unplausibler Streichpreis: kein Angebot behaupten
    return {"product": product, "article": article, "observation": observation, "corrections": corrections}


# --- Datenbank -----------------------------------------------------------------------------------

def existing_articles(client, gtins: list[str]) -> dict[str, dict]:
    """Vorhandene Katalogartikel je GTIN; bestätigte gewinnen."""
    found: dict[str, dict] = {}
    for offset in range(0, len(gtins), 200):
        rows = (client.table("catalog_articles").select("id,product_id,gtin,name,brand_name,package,review_status")
                .in_("gtin", gtins[offset:offset + 200]).execute().data)
        for row in rows:
            current = found.get(row["gtin"])
            if current is None or (row["review_status"] == "verified" and current["review_status"] != "verified"):
                found[row["gtin"]] = row
    return found


def active_count(client, source: str) -> int:
    result = (client.table("price_observations").select("id", count="exact", head=True)
              .eq("source", source).is_("valid_until", "null").execute())
    return result.count or 0


def store(client, records: list[dict]) -> None:
    products = list({r["product"]["id"]: r["product"] for r in records if r["product"]}.values())
    articles = list({r["article"]["id"]: r["article"] for r in records if r["article"]}.values())
    observations = [r["observation"] for r in records]
    products = drop_missing_columns(client, "products", products, "subcategory", "basic_type", "extra_categories")
    # Vorhandene Produkte und Artikel (von anderen Quellen gepflegt) werden nie überschrieben.
    for offset in range(0, len(products), 500):
        client.table("products").upsert(products[offset:offset + 500], on_conflict="id",
                                        ignore_duplicates=True).execute()
    for offset in range(0, len(articles), 500):
        client.table("catalog_articles").upsert(articles[offset:offset + 500], on_conflict="id",
                                                ignore_duplicates=True).execute()
    for offset in range(0, len(observations), 500):
        client.table("price_observations").upsert(observations[offset:offset + 500]).execute()


def retire_missing(client, source: str, before: str, today) -> int:
    """Was ein vollständiger Lauf nicht mehr fand (älteres observed_at), gilt nur bis gestern.

    Wieder gelistete Artikel setzt der Upsert auf valid_until = null zurück.
    """
    result = (client.table("price_observations").update({"valid_until": (today - timedelta(days=1)).isoformat()})
              .eq("source", source).is_("valid_until", "null").lt("observed_at", before).execute())
    return len(result.data or [])


# --- Ablauf --------------------------------------------------------------------------------------

def collect_feed(text, feed: dict, config: dict, client, fetched_at: str) -> tuple[list[dict], dict]:
    fields = feed_fields(config, feed)
    out_values = {value.lower() for value in config.get("out_of_stock_values", [])}
    stats: Counter = Counter()
    items: dict[str, dict] = {}
    for row in iter_rows(feed["format"], text, delimiter=feed.get("delimiter"), stats=stats):
        stats["rows"] += 1
        if stats["rows"] > MAX_ITEMS:
            raise FeedError("too_many_items")
        item = normalize_item(row, fields, out_values)
        if isinstance(item, str):
            stats[item] += 1
            continue
        # Gleiche GTIN mehrfach im Feed (Varianten, Doppelzeilen): der günstigste Eintrag zählt.
        current = items.get(item["gtin"])
        if current is None or item["price"] < current["price"]:
            items[item["gtin"]] = item
        if current is not None:
            stats["duplicate_gtin"] += 1
    existing = existing_articles(client, sorted(items)) if client else {}
    records, corrections = [], Counter()
    for gtin, item in items.items():
        record = build_records(item, feed, config, existing.get(gtin), fetched_at)
        if isinstance(record, str):
            stats[record] += 1
            continue
        records.append(record)
        corrections.update(record["corrections"])
    bad_share = stats["bad_lines"] / max(stats["rows"] + stats["bad_lines"], 1)
    summary = {
        "rows": stats["rows"], "usable": len(items), "imported": len(records),
        "matched_articles": sum(1 for r in records if r["article"] is None),
        "new_articles": sum(1 for r in records if r["article"] is not None),
        "new_verified": sum(1 for r in records if r["article"] and r["article"]["review_status"] == "verified"),
        "sales": sum(1 for r in records if r["observation"]["offer_type"] == "sale"),
        "public": sum(1 for r in records if r["observation"]["is_public"]),
        "skipped": {key: stats[key] for key in sorted(stats) if key not in {"rows"}},
        "price_checks": correction_counts(corrections),
        "complete": bad_share <= MAX_BAD_LINE_SHARE and stats["rows"] > 0,
    }
    return records, summary


def run_feed(feed: dict, config: dict, client, session, deadline: Deadline | None,
             environ=os.environ, now: datetime | None = None) -> dict:
    """Lädt, liest und speichert einen Feed. Der Bericht enthält nie die URL."""
    report: dict[str, Any] = {"feed": feed["id"], "shop": feed["shop_name"], "source": source_name(feed)}
    url = (environ.get(feed["url_env"]) or "").strip()
    if not url:
        report.update(status="skipped", reason="secret_missing", secret=feed["url_env"])
        return report
    if not url.startswith("https://"):
        report.update(status="failed", reason="url_not_https", secret=feed["url_env"])
        return report
    now = now or datetime.now(UTC)
    fetched_at = now.isoformat()
    response = None
    try:
        response, text = open_feed(session, url, deadline=deadline)
        records, summary = collect_feed(text, feed, config, client, fetched_at)
    except FeedError as error:
        report.update(status="failed", reason=str(error))
        return report
    except Exception as error:  # noqa: BLE001 - Meldung könnte die URL enthalten
        report.update(status="failed", reason=f"error_{type(error).__name__}")
        return report
    finally:
        if response is not None:
            response.close()
    report.update(summary)
    report["status"] = "succeeded" if records else "no_data"
    if client is None:
        report["samples"] = [{key: value for key, value in r["observation"].items() if key != "raw_payload"}
                             for r in records[:3]]
        return report
    before = active_count(client, source_name(feed))
    store(client, records)
    if not summary["complete"]:
        report["retire_skipped"] = "feed_incomplete"
    elif before >= RETIRE_MIN_ACTIVE and len(records) < before * RETIRE_MIN_SHARE:
        report["retire_skipped"] = "feed_shrank"
    else:
        report["retired"] = retire_missing(client, source_name(feed), fetched_at, now.date())
    return report


def run(config: dict, client, session, environ=os.environ, deadline: Deadline | None = None) -> dict:
    report: dict[str, Any] = {"feeds": [], "imported": 0}
    for feed in config["feeds"]:
        if not feed.get("enabled"):
            entry = {"feed": feed["id"], "status": "disabled"}
            if client:
                # Abgeschaltete Feeds: vorhandene Preise gelten nur bis gestern.
                entry["retired"] = retire_missing(client, source_name(feed), datetime.now(UTC).isoformat(),
                                                  datetime.now(UTC).date())
            report["feeds"].append(entry)
            continue
        entry = run_feed(feed, config, client, session, deadline, environ)
        report["feeds"].append(entry)
        report["imported"] += entry.get("imported", 0)
    statuses = [entry["status"] for entry in report["feeds"] if entry["status"] != "disabled"]
    if not statuses:
        report["status"], report["note"] = "skipped", "Kein Partnerfeed eingeschaltet (data/partner_feeds.json)."
    elif all(status == "skipped" for status in statuses):
        report["status"], report["note"] = "skipped", "Secret fehlt für alle eingeschalteten Feeds."
    elif all(status == "failed" for status in statuses):
        report["status"] = "failed"
    elif "failed" in statuses or "skipped" in statuses:
        report["status"] = "partial"
    else:
        report["status"] = "succeeded"
    return report


def main() -> None:
    load_dotenv()
    install_sigterm_handler()
    config = load_config()
    dry_run = is_dry_run()
    report: dict[str, Any] = {"status": "failed", "dry_run": dry_run, "imported": 0,
                              "started_at": datetime.now(UTC).isoformat()}
    run_id = client = None
    try:
        client = require_client()
        if client:
            close_stale_runs(client, RUN_SOURCE)
            run_id = start_update_run(client, RUN_SOURCE)
        import requests  # erst hier: Tests und ein Lauf ohne Feeds brauchen es nicht
        with requests.Session() as session:
            report.update(run(config, client, session, deadline=Deadline(MAX_SECONDS)))
    except Terminated:
        report.update(status="failed", error="terminated")
    except SystemExit:
        raise
    except Exception as error:  # noqa: BLE001 - nur der Typ, nie die Meldung (URL)
        report.update(status="failed", error=type(error).__name__)
    finally:
        report["finished_at"] = datetime.now(UTC).isoformat()
        if client and run_id:
            finish_update_run(client, run_id, status=report["status"], report=report)
        print(json.dumps(report, ensure_ascii=False, indent=2, default=str))
    if report["status"] == "failed":
        raise SystemExit(1)


if __name__ == "__main__":
    main()
