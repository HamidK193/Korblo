"""Agent: aktuelle Prospektangebote von kaufDA für die Korblo-Produkttypen.

Fragt pro Kette einmal je Suchbegriff aus data/product_types.json ab (gebremst),
liest die Angebote mit dem vorhandenen Parser, berechnet die Packung aus dem
Grundpreis und übernimmt nur Angebote, die eine Produkttyp-Regel erfüllen.
Betreiberentscheidung vom 08.12.2026 (memory.md): kaufDA-Angebote werden in der
Testphase wie andere Quellen öffentlich angezeigt.

    python kaufda_offers_agent.py            # schreibt (Service-Rolle nötig)
    PRICEFUCHS_DRY_RUN=1 python kaufda_offers_agent.py   # nur zählen
"""
from __future__ import annotations

import json
import os
import re
import time
from collections import Counter
from datetime import UTC, datetime
from decimal import Decimal, InvalidOperation
from typing import Any

from agent_common import (
    Terminated, close_stale_runs, finish_update_run, install_sigterm_handler, is_dry_run, load_dotenv,
    require_client, start_update_run,
)
from catalog_identity import package_key, parse_package, stable_id
from category_taxonomy import normalize_text
from kaufda_check import KAUFDA_RETAILERS
from price_checks import correction_counts, sanitize_observation
from price_update_job import ProductSeed, fetch_kaufda_html, parse_kaufda_offers
from product_names import clean_product_name, family_key
from product_types import match_type, product_types

RUN_SOURCE = "kaufDA Angebote"
SOURCE = "kaufDA Angebot"
DELAY_SECONDS = float(os.getenv("KAUFDA_DELAY_SECONDS", "1.5"))
MAX_REQUESTS = int(os.getenv("KAUFDA_MAX_REQUESTS", "800"))
OFFERS_PER_PAGE = 40
UNIT_PRICE = re.compile(r"1\s*(kg|l|liter|st(?:ü|ue)ck|stk\.?)\s*=\s*(\d+(?:[.,]\d+)?)", re.I)
EURO = re.compile(r"(\d+[.,]\d{2})\s*€")
COMMON_SIZES = [50, 75, 80, 100, 125, 150, 175, 180, 185, 190, 195, 200, 225, 250, 300, 330, 350, 375, 400,
                450, 500, 600, 700, 750, 800, 900, 1000, 1250, 1500, 2000, 2500, 3000, 5000, 10000]


def snap(amount: Decimal) -> Decimal:
    """Rundet eine aus dem Grundpreis berechnete Menge auf eine übliche Packungsgröße (±3 %)."""
    for size in COMMON_SIZES:
        if abs(amount - size) <= Decimal(size) * Decimal("0.03"):
            return Decimal(size)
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


def package_from_offer(texts: list[str], price: Decimal) -> tuple[dict | None, Decimal | None, str | None]:
    """Packung, Grundpreis und Grundpreis-Einheit aus den Angebotstexten."""
    for text in texts:
        match = UNIT_PRICE.search(text)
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
            amount = snap(price / per * 1000)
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


def offer_records(rows: list[dict], retailer_id: str, retailer_name: str) -> list[dict[str, Any]]:
    """Wandelt geparste Angebote in Artikel und Preisbeobachtungen eines Produkttyps."""
    records = []
    for row in rows:
        texts = row["raw_payload"]["texts"]
        price = Decimal(str(row["price"]))
        package, per, unit = package_from_offer(texts, price)
        kind = match_type(row["product_name"], package)
        if kind is None or package is None:
            continue
        name = clean_name(row["product_name"])
        # Gleiche Namen gibt es in mehreren Größen (Cola 0,33 l / 1,25 l) und jede Woche neu:
        # Packung, Preis und Gültigkeit gehören deshalb in die eindeutigen Quellbezüge.
        article_ref = f"{retailer_id}:{normalize_text(name)}:{package_key(package)}"
        offer_ref = f"{article_ref}:{price}:{row.get('valid_until')}"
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
        observation = {
            "id": stable_id("kaufda-offer", offer_ref),
            "product_id": kind.id, "article_id": article_id, "retailer_id": retailer_id, "store_id": None,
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
        # Die Packung ist aus dem Grundpreis berechnet, also keine unabhängig gelesene Menge: passt der
        # Grundpreis nicht zu Preis ÷ Packung (z. B. gerundete Stückzahl), fällt er weg.
        corrections = sanitize_observation(observation, package, quantity_reliable=False)
        records.append({"type": kind.id, "article": article, "observation": observation,
                        "corrections": corrections})
    return records


def collect(fetch=fetch_kaufda_html, sleep=time.sleep) -> tuple[list[dict], dict]:
    """Alle Ketten × Suchbegriffe; jede Seite einmal laden, für alle passenden Typen auswerten."""
    queries: dict[str, list] = {}
    for kind in product_types():
        queries.setdefault(kind.query, []).append(kind)
    records, errors, requests_made, not_found = {}, [], 0, 0
    incomplete: set[str] = set()
    per_type: dict[str, int] = {}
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
            rows = parse_kaufda_offers(product=seed(kinds[0]), retailer_id=retailer_id, retailer_name=retailer_name,
                                       source_url=url, html=html, limit=OFFERS_PER_PAGE)
            for row in rows:
                row["_query"] = query
            for record in offer_records(rows, retailer_id, retailer_name):
                records[record["observation"]["id"]] = record
            sleep(DELAY_SECONDS)
    for record in records.values():
        per_type[record["type"]] = per_type.get(record["type"], 0) + 1
    retailers = sorted({record["observation"]["retailer_id"] for record in records.values()})
    checks = correction_counts(Counter(c for record in records.values() for c in record["corrections"]))
    summary = {"requests": requests_made, "offers": len(records), "not_found": not_found, "price_checks": checks,
               "errors": errors[:50], "error_count": len(errors),
               "complete_retailers": [retailer for retailer in retailers if retailer not in incomplete],
               "types_with_offers": len(per_type), "per_type": dict(sorted(per_type.items())), "retailers": retailers}
    return list(records.values()), summary


def store(client, records: list[dict]) -> None:
    articles = {record["article"]["id"]: record["article"] for record in records}
    observations = [record["observation"] for record in records]
    rows = list(articles.values())
    for offset in range(0, len(rows), 200):
        client.table("catalog_articles").upsert(rows[offset:offset + 200]).execute()
    for offset in range(0, len(observations), 200):
        client.table("price_observations").upsert(observations[offset:offset + 200]).execute()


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
            store(client, records)
            report["imported"] = len(records)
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
