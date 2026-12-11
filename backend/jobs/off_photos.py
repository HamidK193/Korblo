"""Geprüfte Fotos aus Open Food Facts (`data/off_photos_approved.json`, Betreiberentscheidung 11.12.2026).

Freigegeben ist meist das Vorderseitenfoto, das Open Food Facts selbst auswählt. Ist dieses abgeschnitten,
unscharf oder mit Hand im Bild, darf auch ein anderes hochgeladenes Foto desselben Produkts geprüft und
freigegeben werden. Die Agenten schreiben dann dieses Foto nach `off_products.image_url`, solange es bei
Open Food Facts noch zu dem Produkt gehört.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

APPROVED_PHOTOS = Path(__file__).resolve().parents[2] / "data" / "off_photos_approved.json"
PACKSHOT_LINKS = Path(__file__).resolve().parents[2] / "data" / "ai_packshot_links.json"
IMAGE_HOST = "https://images.openfoodfacts.org/images/products/"


def approved_photos() -> dict[str, str]:
    """GTIN → geprüfte Foto-URL."""
    if not APPROVED_PHOTOS.exists():
        return {}
    entries = json.loads(APPROVED_PHOTOS.read_text(encoding="utf-8")).get("approved", {})
    return {gtin: entry.get("image_url", "") for gtin, entry in entries.items()}


def linked_gtins() -> set[str]:
    """GTINs, auf die eine Bild-Verknüpfung zeigt (`data/ai_packshot_links.json`). Sie brauchen eine Zeile in
    off_products, auch wenn das Produkt selbst nicht im Katalog steht: Ein Markenangebot ohne Barcode darf das
    geprüfte Foto des passenden Open-Food-Facts-Produkts zeigen."""
    if not PACKSHOT_LINKS.exists():
        return set()
    links = json.loads(PACKSHOT_LINKS.read_text(encoding="utf-8")).get("links", {})
    return {str(entry["gtin"]) for entry in links.values() if str(entry.get("gtin") or "").isdigit()}


def product_folder(gtin: str) -> str:
    """Ordner der Fotos eines Produkts bei Open Food Facts: auf 13 Stellen aufgefüllt, dann 3/3/3/Rest
    (z. B. 20139407 → 000/002/013/9407)."""
    code = gtin.zfill(13)
    return f"{code[0:3]}/{code[3:6]}/{code[6:9]}/{code[9:]}"


def chosen_image(gtin: str, front_url: str | None, approved: dict[str, str] | None,
                 images: dict | None = None) -> str | None:
    """Das Foto für off_products.image_url: ein geprüftes anderes Foto desselben Produkts, sonst das
    Vorderseitenfoto. Kennt der Aufrufer die Bildliste (`images`), muss das Foto darin noch vorkommen."""
    wanted = (approved or {}).get(gtin) or ""
    match = re.fullmatch(re.escape(IMAGE_HOST + product_folder(gtin)) + r"/(\d+)\.400\.jpg", wanted)
    if not match or wanted == front_url:
        return front_url or None
    if images is not None and match.group(1) not in images:
        return front_url or None  # bei Open Food Facts gelöscht: wieder das Vorderseitenfoto
    return wanted
