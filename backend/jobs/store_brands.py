"""Handelsmarken aus data/handelsmarken.json: Ist eine Marke eine Eigenmarke eines Händlers?

Basics zeigen nur Ware ohne Marke und Handelsmarken (Milbona, ja!, Gut & Günstig …), keine
Herstellermarken (Betreiber-Auftrag 13.12.2026). Die Preis-Jobs setzen damit `brand_type`;
die Sicht public_basic_prices nimmt nur Beobachtungen ohne Marke oder mit `private_label`.
"""
from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path

from category_taxonomy import normalize_text

STORE_BRANDS = Path(__file__).resolve().parents[2] / "data" / "handelsmarken.json"
MAKER_BRANDS = Path(__file__).resolve().parents[2] / "data" / "herstellermarken.json"
# Kettennamen als Marke („Rewe“, „Edeka“, „K-Classic“ stehen schon in der Liste) zählen ebenso.
RETAILERS = ("Aldi", "Aldi Nord", "Aldi Süd", "Lidl", "Rewe", "Penny", "Edeka", "Netto", "Kaufland", "Norma",
             "Globus", "Marktkauf", "dm", "Rossmann")


def brand_key(value: str | None) -> str:
    return re.sub(r"[^a-z0-9]+", " ", normalize_text(value or "")).strip()


@lru_cache(maxsize=1)
def store_brand_keys() -> frozenset[str]:
    data = json.loads(STORE_BRANDS.read_text(encoding="utf-8"))
    names = [brand for brands in data.get("brands", {}).values() for brand in brands]
    return frozenset(key for key in map(brand_key, [*names, *RETAILERS]) if key)


def is_store_brand(brand: str | None) -> bool:
    """Ganze Marke oder ganzes Wort einer Handelsmarke („Milbona“, „Rewe Beste Wahl“, „ja!“)."""
    key = brand_key(brand)
    if not key:
        return False
    if key in store_brand_keys():
        return True
    return any(re.search(rf"(?:^| ){re.escape(store)}(?: |$)", key) for store in store_brand_keys() if len(store) > 3)


# Lose Ware und Frischfleisch ohne Markennamen sind „unbranded“ (Koordination 14.12.2026): Obst, Gemüse, Salat,
# Fleisch, Geflügel und Fisch, wenn im Angebot keine Marke steht.
UNBRANDED_SUBCATEGORIES = {"Obst", "Gemüse", "Salat & Kräuter", "Fleisch & Geflügel", "Fisch & Meeresfrüchte"}


def store_brand_name(value: str | None) -> str | None:
    """Schreibweise aus data/handelsmarken.json für eine ganze Handelsmarke („REWE Bio“ → „Rewe Bio“)."""
    key = brand_key(value)
    if not key:
        return None
    data = json.loads(STORE_BRANDS.read_text(encoding="utf-8"))
    return next((brand for brands in data.get("brands", {}).values() for brand in brands if brand_key(brand) == key),
                None)


def brand_in_name(name: str | None) -> tuple[str | None, str | None]:
    """Marke vorn im Namen: Handelsmarke („Bauerngut Rinderfilet“) oder Herstellermarke („Pink Lady Tafeläpfel“)."""
    key = brand_key(name)
    if not key:
        return None, None
    data = json.loads(STORE_BRANDS.read_text(encoding="utf-8"))
    stores = sorted((brand for brands in data.get("brands", {}).values() for brand in brands), key=len, reverse=True)
    for brand in stores:
        store = brand_key(brand)
        if len(store) > 3 and key != store and key.startswith(store + " "):
            return brand, "private_label"
    maker = maker_brand_in_name(name)
    return (maker, "manufacturer") if maker else (None, None)


def brand_type_for(brand: str | None, current: str | None = None, subcategory: str | None = None,
                   name: str | None = None) -> str:
    """`private_label` für Handelsmarken, `unbranded` für Frischware ohne Marke, sonst der bisherige Typ.

    Steht eine Marke im Namen („Bauerngut Rinderfilet“, „Pink Lady Tafeläpfel“), ist die Ware nie `unbranded`
    (Bilder-Chat 14.12.2026).
    """
    if is_store_brand(brand):
        return "private_label"
    if not brand_key(brand):
        in_name = brand_in_name(name)[1]
        if in_name:
            return in_name
        if subcategory in UNBRANDED_SUBCATEGORIES:
            return "unbranded"
    return current or "unknown"


def basic_brand(brand: str | None) -> bool:
    """Darf ein Artikel dieser Marke ein Basic sein? Ohne Marke oder mit Handelsmarke ja, Herstellermarke nein."""
    return not brand_key(brand) or is_store_brand(brand)


@lru_cache(maxsize=1)
def maker_brand_keys() -> dict[str, str]:
    data = json.loads(MAKER_BRANDS.read_text(encoding="utf-8"))
    return {key: brand for brand in data.get("brands", []) if (key := brand_key(brand)) and not is_store_brand(brand)}


def maker_brand_in_name(name: str | None) -> str | None:
    """Herstellermarke am Anfang oder Ende des Namens („Golden Toast Toastbrot“), für Angebote ohne Markenfeld.

    Nur ganze Wörter und nur Marken aus data/herstellermarken.json; Handelsmarken gehen vor („Bauerngut …“).
    """
    key = brand_key(name)
    if not key or is_store_brand(name):
        return None
    for brand_words, brand in maker_brand_keys().items():
        if key != brand_words and (key.startswith(brand_words + " ") or key.endswith(" " + brand_words)):
            return brand
    return None
