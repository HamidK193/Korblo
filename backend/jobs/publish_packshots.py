"""Bringt freigegebene KI-Packshots in Supabase (läuft in GitHub Actions mit service_role).

Quelle der Wahrheit ist `data/ai_packshots_approved.json`: je GTIN der GitHub-Lauf, dessen
Artefakt „ai-packshots“ das Bild enthält („run“), und falls die manifest.json (Vorlage-Fotos) in
einem anderen Lauf liegt, dieser („manifest_run“, der Start-Lauf bei langen Kaggle-Läufen).
Läufe auf dem eigenen PC heißen „pc-<name>“: deren Bilder liegen als Zip im (privaten) Release
„packshots-pc-<name>“, angelegt mit `local_packshots.py release`.
Für jede freigegebene GTIN:
1. Bild aus dem Artefakt holen, auf 800 px (Detail) und 400 px (Karten) verkleinern.
2. In den öffentlichen Bucket `packshots` hochladen (Dateiname mit Lauf-Nummer, damit
   Caches nach einem Austausch nicht das alte Bild zeigen).
3. Zeile in `ai_packshots` anlegen oder ändern (Vorlage-Foto als reference_url).
Schon veröffentlichte Bilder desselben Laufs werden nicht neu geladen: Artefakte verfallen
nach einiger Zeit, die Freigabe bleibt trotzdem gültig.
GTINs, die nicht mehr in der Datei stehen, verlieren ihr KI-Bild (Zeile und Dateien).
Dann die neutralen Bilder aus `data/neutral_packshots.json` („approved“, je Schlüssel der PC-Lauf mit
<schlüssel>-ki.jpg) in `neutral_packshots` und die Basics-Bilder aus `data/basic_images.json` (je
Basics-Typ der Lauf mit <typ>-ki.jpg) in `basic_images`, ebenso mit Entfernen. Basics-Bilder liegen
nur noch in der Datenbank, die Apps bringen keine eigenen mit (Betreiberentscheidung 11.12.2026).
Danach gleicht es `data/ai_packshot_links.json` ab: Artikel ohne eigenes KI-Bild (z. B. Angebote ohne
Barcode oder über mehrere Sorten), die das KI-Bild einer anderen GTIN, sonst deren geprüftes echtes Foto
(photo_gtin, 11.12.2026), oder ein neutrales Bild zeigen (article_packshot_links). Neutrale Bilder nur für Basics ganz ohne Marke;
Marken, auch Handelsmarken aus `data/handelsmarken.json`, nur mit Markenbild (Betreiberentscheidung 11.12.2026).
Die geprüften echten Fotos aus Open Food Facts (`data/off_photos_approved.json` →
off_products.image_reviewed) gelten nur, solange Open Food Facts genau das geprüfte Foto liefert; sie
werden vor den Verknüpfungen abgeglichen. Ist ein anderes Foto desselben Produkts freigegeben (statt des
Vorderseitenfotos), schreibt dieser Abgleich es sofort nach off_products.image_url, sofern es bei Open Food
Facts noch abrufbar ist; die Agenten halten es danach bei ihrer Auffrischung.
Freigegebene Fotos werden in unseren Speicher kopiert (13.12.2026: von Open Food Facts laden sie 3 bis 9 s,
von uns 0,1 s, und wir entlasten deren Server); die View zeigt die Kopie, solange sie zum geprüften Foto gehört.
Kastenbilder (`data/kasten_bilder.json`, Bildplan 11.12.2026): die echte Einzelflasche aus dem Foto derselben
Marke und Sorte mehrfach nebeneinander mit der Aufteilung („12 × 1 l“), für Getränkekästen ohne Barcode; sie
liegen wie neutrale Bilder in `neutral_packshots` (mit source_gtin) und sind über reason „kasten“ verknüpft.
Eigene Bilder (`data/eigene_bilder.json`, Betreiber 16.12.2026): auf dem PC neu gerenderte Bilder genau eines
Artikels ohne Barcode (Vorlage z. B. das Prospektbild des kaufDA-Angebots, nur als Referenz, nie veröffentlicht).
Sie liegen wie neutrale Bilder in `neutral_packshots` (ohne source_gtin, also „Eigenes Bild“, Urheber Korblo) und
hängen über reason „eigenes_bild“ an ihrem Artikel; anders als neutrale Bilder dürfen sie eine Marke zeigen,
weil sie das Produkt selbst zeigen. Eine Verknüpfung aus ai_packshot_links.json für denselben Artikel tritt zurück.

    SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… GH_TOKEN=… python publish_packshots.py
"""
from __future__ import annotations

import hashlib
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from pathlib import Path

import requests
from PIL import Image

from agent_common import USER_AGENT, is_valid_gtin
from catalog_identity import parse_package
from off_photos import chosen_image
from off_products_agent import REQUEST_PAUSE_SECONDS, fetch_product, product_row

ROOT = Path(__file__).resolve().parent.parent.parent
APPROVED = ROOT / "data" / "ai_packshots_approved.json"
LINKS = ROOT / "data" / "ai_packshot_links.json"
NEUTRAL = ROOT / "data" / "neutral_packshots.json"
CRATES = ROOT / "data" / "kasten_bilder.json"
OWN_IMAGES = ROOT / "data" / "eigene_bilder.json"
BASIC_IMAGES = ROOT / "data" / "basic_images.json"
STORE_BRANDS = ROOT / "data" / "handelsmarken.json"
OFF_PHOTOS = ROOT / "data" / "off_photos_approved.json"
OFF_IMAGE_LICENSE, OFF_IMAGE_ATTRIBUTION = "CC BY-SA 3.0", "Open Food Facts contributors"  # wie off_products_agent.py
LINK_REASONS = {"gleiches_produkt", "sorte", "neutral", "kasten"}  # eigenes_bild kommt aus eigene_bilder.json
MIRROR_WORKERS = 8  # Fotos parallel von Open Food Facts holen (einzeln 3 bis 9 s)
BUCKET = "packshots"
SIZES = {"full": 800, "thumb": 400}


def headers(key: str, **extra: str) -> dict:
    return {"apikey": key, "Authorization": f"Bearer {key}", **extra}


def jpeg(image: Image.Image, side: int) -> bytes:
    copy = image.copy()
    copy.thumbnail((side, side), Image.LANCZOS)
    buffer = io.BytesIO()
    copy.save(buffer, "JPEG", quality=86 if side > 500 else 82, optimize=True, progressive=True)
    return buffer.getvalue()


def storage_paths(gtin: str, run_id: str) -> dict[str, str]:
    return {"full": f"ki/{gtin}-r{run_id}.jpg", "thumb": f"ki/{gtin}-r{run_id}-400.jpg"}


def upload(base: str, key: str, source: Path | io.BytesIO, paths: dict[str, str]) -> None:
    """Bild verkleinert (800 px Detail, 400 px Karten) in den öffentlichen Bucket legen."""
    image = Image.open(source).convert("RGB")
    for name, path in paths.items():
        requests.post(f"{base}/storage/v1/object/{BUCKET}/{path}", data=jpeg(image, SIZES[name]), timeout=60,
                      headers=headers(key, **{"Content-Type": "image/jpeg", "x-upsert": "true",
                                              "Cache-Control": "max-age=31536000"})).raise_for_status()


def download_run(run_id: str, target: Path) -> Path:
    """Workflow-Artefakt „ai-packshots“ oder Zip aus einem Release mit dem Präfix „packshots-“."""
    folder = target / run_id
    if folder.exists():
        return folder
    if run_id.isdigit():
        subprocess.run(["gh", "run", "download", run_id, "-n", "ai-packshots", "-D", str(folder)], check=True)
    elif run_id.startswith(("pc-", "basics-", "studio-")):
        subprocess.run(["gh", "release", "download", f"packshots-{run_id}", "-p", "*.zip", "-D", str(folder)],
                       check=True)
        for archive in folder.glob("*.zip"):
            with zipfile.ZipFile(archive) as bundle:  # nur flache Dateinamen (Bilder, manifest.json)
                for name in bundle.namelist():
                    if "/" in name or "\\" in name or name.startswith("."):
                        raise SystemExit(f"Unerwarteter Pfad im Zip {archive.name}: {name}")
                bundle.extractall(folder)
    else:
        raise SystemExit(f"Unbekannte Lauf-Kennung: {run_id}")
    return folder


def reference_urls(folder: Path) -> dict[str, str]:
    urls = {}
    for manifest in folder.rglob("manifest.json"):
        for item in json.loads(manifest.read_text()).get("items", []):
            if item.get("photo_url", "").startswith("https://"):
                urls[item["key"]] = item["photo_url"]
    return urls


def keyed_row(column: str, name: str, entry: dict, public: str, paths: dict[str, str],
              extra: tuple[str, ...] = ()) -> dict:
    """Zeile für neutral_packshots bzw. basic_images. loose (Standard false): das Bild zeigt lose Ware ohne
    Verpackung, die die Fläche füllt; start_page zeigt es dann als produce (Auftrag der Koordination 14.12.2026)."""
    return {column: name, "image_url": public + paths["full"], "thumb_url": public + paths["thumb"],
            "model": entry.get("model", "flux2-klein-4b"), "loose": entry.get("loose") is True,
            **{field: entry.get(field) for field in extra}}


def publish_keyed(base: str, key: str, temp: Path, *, approved: dict[str, dict], table: str, column: str,
                  prefix: str, label: str, extra: tuple[str, ...] = ()) -> tuple[set[str], int]:
    """Bilder ohne Vorlage je Schlüssel (neutrale Bilder, Basics-Bilder): je Schlüssel der Lauf mit
    <schlüssel>-ki.jpg; hochladen, Zeilen anlegen, nicht mehr freigegebene samt Dateien entfernen."""
    existing = {}
    # PostgREST begrenzt Antworten. Auch Bilder hinter der ersten Seite berücksichtigen.
    while True:
        params = {"select": f"{column},image_url,thumb_url", "order": f"{column}.asc",
                  "offset": len(existing), "limit": 1000}
        response = requests.get(f"{base}/rest/v1/{table}", params=params, headers=headers(key), timeout=60)
        response.raise_for_status()
        page = response.json()
        if not page:
            break
        before = len(existing)
        existing.update((row[column], row) for row in page)
        if len(existing) != before + len(page):
            raise RuntimeError(f"Doppelte Schlüssel beim Bestandsabruf von {table}")
    public = f"{base}/storage/v1/object/public/{BUCKET}/"
    rows, uploaded = [], 0
    for name, entry in approved.items():
        run_id = str(entry["run"])
        paths = {"full": f"ki/{prefix}-{name}-r{run_id}.jpg", "thumb": f"ki/{prefix}-{name}-r{run_id}-400.jpg"}
        row = keyed_row(column, name, entry, public, paths, extra)
        if existing.get(name, {}).get("image_url") != row["image_url"]:
            source = next(download_run(run_id, temp).rglob(f"{name}-ki.jpg"), None)
            if source is None:
                if name.startswith("eigen_"):
                    raise RuntimeError(f"{name}: Studiofoto fehlt im Lauf {run_id}")
                print(f"{name}: Bild fehlt im Lauf {run_id}, übersprungen", flush=True)
                continue
            upload(base, key, source, paths)
            uploaded += 1
        rows.append(row)
    if rows:
        requests.post(f"{base}/rest/v1/{table}", params={"on_conflict": column}, json=rows, timeout=60,
                      headers=headers(key, Prefer="resolution=merge-duplicates,return=minimal")).raise_for_status()
    removed = sorted(set(existing) - {row[column] for row in rows})
    for name in removed:
        requests.delete(f"{base}/rest/v1/{table}", params={column: f"eq.{name}"}, headers=headers(key),
                        timeout=60).raise_for_status()
    new_urls = {row[column]: row["image_url"] for row in rows}
    # Frühere Studiofassungen samt Vorschau beim Laufwechsel erhalten.
    stale = [row[field].removeprefix(public) for name, row in existing.items()
             if not name.startswith("eigen_")
             if name in removed or new_urls.get(name, row["image_url"]) != row["image_url"]
             for field in ("image_url", "thumb_url") if row[field].startswith(public)]
    if stale:
        requests.delete(f"{base}/storage/v1/object/{BUCKET}", json={"prefixes": stale}, headers=headers(key),
                        timeout=60).raise_for_status()
    print(f"{len(rows)} {label} freigegeben ({uploaded} neu hochgeladen), {len(removed)} entfernt", flush=True)
    return {row[column] for row in rows}, len(approved) - len(rows)


def approved_entries(path: Path) -> dict[str, dict]:
    return json.loads(path.read_text()).get("approved", {}) if path.exists() else {}


def publish_neutral(base: str, key: str, temp: Path) -> tuple[set[str], int]:
    """Neutrale Bilder (ohne Vorlage) aus data/neutral_packshots.json und Kastenbilder (aus dem echten Foto
    der Einzelflasche, source_gtin) aus data/kasten_bilder.json in neutral_packshots."""
    neutral, crates, own = approved_entries(NEUTRAL), approved_entries(CRATES), own_images()
    if overlap := (set(neutral) & set(crates)) | ((set(neutral) | set(crates)) & set(own)):
        raise SystemExit(f"Schlüssel doppelt (neutral, Kasten, eigenes Bild): {sorted(overlap)}")
    if bad := [name for name, entry in crates.items() if not str(entry.get("source_gtin", "")).isdigit()]:
        raise SystemExit(f"Kastenbild ohne source_gtin: {bad}")
    return publish_keyed(base, key, temp, approved={**neutral, **crates, **own}, table="neutral_packshots",
                         column="key", prefix="neutral", label="neutrale Bilder, Kastenbilder und eigene Bilder",
                         extra=("source_gtin",))


ARTICLE_ID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")


def own_images() -> dict[str, dict]:
    """Freigegebene eigene Bilder je Schlüssel; jedes gehört genau einem Artikel (article_id), ohne source_gtin."""
    own = approved_entries(OWN_IMAGES)
    if bad := [name for name, entry in own.items()
               if not ARTICLE_ID.match(str(entry.get("article_id", ""))) or entry.get("source_gtin")]:
        raise SystemExit(f"Eigenes Bild ohne article_id oder mit source_gtin: {bad}")
    articles = [entry["article_id"] for entry in own.values()]
    if len(articles) != len(set(articles)):
        raise SystemExit("Ein Artikel hat mehrere eigene Bilder")
    return own


def publish_basics(base: str, key: str, temp: Path) -> tuple[set[str], int]:
    """KI-Bilder der Basics-Typen aus data/basic_images.json in basic_images (Betreiberentscheidung
    11.12.2026: die Apps laden Basics-Bilder nur noch aus der Datenbank, nichts ist mehr eingebaut)."""
    return publish_keyed(base, key, temp, approved=approved_entries(BASIC_IMAGES), table="basic_images",
                         column="basic_type", prefix="basic", label="Basics-Bilder")


PACK_TOLERANCE = 0.15  # 540 g statt 487 g (andere Pizza-Sorte) geht, 2 l statt 0,33 l nicht


def same_pack(offer: dict | None, target: dict | None) -> bool:
    """Zeigt das KI-Bild einer anderen GTIN die angebotene Packung? Gleiche Einheit (g und ml gelten als
    gleich) und Gesamtmenge bis auf ±15 % (Betreiberentscheidung 10.12.2026: keine 0,33-l-Flasche für ein 2-l- oder 12-l-Angebot).
    Fehlt eine der Packungen, lässt sich das nicht prüfen: dann kein Bild."""
    try:
        a, b = float(offer["total"]), float(target["total"])
    except (TypeError, KeyError, ValueError):
        return False
    units = {offer.get("unit"), target.get("unit")}
    # Flüssiges wird mal in g, mal in ml angegeben (Ketchup 500 ml = 570 g, Senf 250 g/250 ml).
    same_unit = len(units) == 1 or units == {"g", "ml"}
    return same_unit and a > 0 and b > 0 and abs(a - b) <= max(a, b) * PACK_TOLERANCE


def brand_key(name: str | None) -> str:
    return "".join(char for char in (name or "").casefold() if char.isalnum())


def words(text: str | None) -> str:
    return " " + " ".join("".join(char if char.isalnum() else " " for char in (text or "").casefold()).split()) + " "


def brand_words() -> set[str]:
    """Marken, die im Namen von Angeboten ohne Marke stehen können: alle Handelsmarken und die
    Herstellermarken aus herstellermarken_im_namen („Pepsi“, „Monster Energy …“), je als ganze Wörter."""
    data = json.loads(STORE_BRANDS.read_text()) if STORE_BRANDS.exists() else {}
    names = [brand for brands in data.get("brands", {}).values() for brand in brands]
    names += data.get("herstellermarken_im_namen", {}).get("brands", [])
    return {words(brand) for brand in names if words(brand).strip()}


def basic_article(brand_name: str | None, brand_type: str | None, name: str | None = None,
                  brands: set[str] | None = None) -> bool:
    """Darf der Artikel ein neutrales Bild zeigen? Nur Basics ganz ohne Marke (Betreiberentscheidung
    11.12.2026 mittags: auch Handelsmarken wie Milbona, ja! oder Freeway sind Markensachen und zeigen nur
    ein Markenbild, sonst einen Platzhalter). Das gilt auch, wenn die Marke nur im Namen steht."""
    if brand_key(brand_name) or brand_type == "private_label":
        return False
    return not any(brand in words(name) for brand in brands or ())


# Markenware ist kein Basic (Betreiberentscheidung 11.12.2026): Cola, Fruchtgummi, Bier, Schokolade, Kekse,
# Chips, Eis, Kaffee und Kakao kauft man nach Marke. Fehlt die Marke, ist sie nur unbekannt: Platzhalter statt
# neutralem Bild. Ganze Unterkategorien (data/categories.json) und Namen in gemischten Unterkategorien.
BRAND_GOODS_SUBCATEGORIES = {"Schokolade & Riegel", "Bonbons & Fruchtgummi", "Kekse & Waffeln", "Eis", "Kaffee",
                             "Bier"}
BRAND_GOODS_NAMES = {
    "Chips, Nüsse & Trockenobst": re.compile(r"chips|crisps|flips|tortilla|nacho|knabber"),
    "Tee & Kakao": re.compile(r"kakao|cocoa|schoko"),
    "Backzutaten": re.compile(r"kakao|cocoa"),
    "Limonade & Softdrinks": re.compile(r"cola|spezi"),
}
FRUIT_CHIPS = re.compile(r"apfel|banane|kokos|frucht|mango|ananas|erdbeer|gemuese|gemüse|rote bete")
COLA = re.compile(r"\bcola\b")


def brand_goods(category: str | None, subcategory: str | None, name: str | None) -> bool:
    """Gehört der Artikel zu Ware, die man nach Marke kauft (kein neutrales Bild, auch ohne Marke)?
    Nüsse, Trockenobst und Obstchips bleiben Basics."""
    text = (name or "").casefold()
    if subcategory in BRAND_GOODS_SUBCATEGORIES or COLA.search(text):
        return True
    pattern = BRAND_GOODS_NAMES.get(subcategory or "")
    if not pattern or not pattern.search(text):
        return False
    return not (subcategory == "Chips, Nüsse & Trockenobst" and FRUIT_CHIPS.search(text))


def packages(base: str, key: str, column: str, values: list[str]) -> dict[str, dict]:
    found: dict[str, dict] = {}
    for start in range(0, len(values), 100):
        response = requests.get(f"{base}/rest/v1/catalog_articles", headers=headers(key), timeout=60,
                                params={"select": f"{column},package",
                                        column: f"in.({','.join(values[start:start + 100])})"})
        response.raise_for_status()
        for row in response.json():
            if row.get("package") and row[column] not in found:
                found[row[column]] = row["package"]
    return found


def off_package(quantity: str | None) -> dict | None:
    """Packung aus der Mengenangabe von Open Food Facts; Zusätze nach Komma, Klammer oder Schrägstrich zählen
    nicht („112g, 16 Stück“, „111g (16 x 6,93g)“, „465 ml/415 g“). Ein Dezimalkomma („166,5 g“) trennt nicht."""
    if not quantity:
        return None
    # Open Food Facts nennt Getränke oft in Zentilitern („33 cl“); der Katalog kennt nur ml und l.
    quantity = re.sub(r"(\d+(?:[.,]\d+)?)\s*cl\b",
                      lambda m: f"{float(m[1].replace(',', '.')) * 10:g} ml", quantity, flags=re.I)
    return parse_package(quantity) or parse_package(re.split(r"[(;/]|,(?!\d)", quantity, maxsplit=1)[0])


def off_packages(base: str, key: str, gtins: list[str]) -> dict[str, dict]:
    """Packung laut Open Food Facts (off_products.quantity) für Ziel-GTINs, die nicht im Katalog stehen."""
    found: dict[str, dict] = {}
    for start in range(0, len(gtins), 100):
        response = requests.get(f"{base}/rest/v1/off_products", headers=headers(key), timeout=60,
                                params={"select": "gtin,quantity", "gtin": f"in.({','.join(gtins[start:start + 100])})"})
        response.raise_for_status()
        found |= {row["gtin"]: package for row in response.json() if (package := off_package(row.get("quantity")))}
    return found


def checked_packs(links: dict[str, dict], gtins: set[str]) -> dict[str, dict]:
    """Packung aus der Sichtprüfung („packung_geprueft“: Größe auf dem Foto gelesen oder einzige Packung des
    Produkts) für Ziele, deren Mengenangabe bei Open Food Facts nicht taugt („1pcs“, „1 Tüte“ oder leer)."""
    found: dict[str, dict] = {}
    for entry in links.values():
        if entry.get("gtin") in gtins and (package := parse_package(entry.get("packung_geprueft") or "")):
            found[entry["gtin"]] = package
    return found


def link_target(gtin: str, live: set[str], photos: set[str]) -> dict | None:
    """Worauf zeigt eine Verknüpfung auf eine andere GTIN? Ihr KI-Bild geht vor ihrem geprüften echten
    Foto (photo_gtin, 11.12.2026); gibt es beides nicht, ist die Verknüpfung (noch) nicht aktiv."""
    if gtin in live:
        return {"gtin": gtin, "photo_gtin": None}
    if gtin in photos:
        return {"gtin": None, "photo_gtin": gtin}
    return None


def valid_link_target(entry: dict) -> bool:
    """Genau ein Ziel passend zum Grund: „neutral“ → neutral, „kasten“ → kasten (Kastenbild), sonst eine GTIN."""
    expected = {"neutral": "neutral", "kasten": "kasten"}.get(entry.get("reason"), "gtin")
    targets = [field for field in ("gtin", "neutral", "kasten") if entry.get(field)]
    return targets == [expected] and (expected != "gtin" or str(entry["gtin"]).isdigit())


def sync_links(base: str, key: str, live: set[str], neutral: set[str], photos: set[str] = frozenset()) -> str:
    """Spielt die Bild-Verknüpfungen ein; nur auf veröffentlichte Bilder (KI-Bild oder geprüftes Foto einer
    GTIN, neutrales Bild) und auf vorhandene Artikel, bei Bildern einer anderen GTIN nur mit passender
    Packungsgröße (same_pack). Verknüpfungen, die nicht mehr in der Datei stehen, werden gelöscht."""
    links: dict[str, dict] = json.loads(LINKS.read_text())["links"] if LINKS.exists() else {}
    for article_id, entry in links.items():
        if entry.get("reason") not in LINK_REASONS or not valid_link_target(entry):
            raise SystemExit(f"Ungültige Verknüpfung für {article_id}: {entry}")
    own = {entry["article_id"]: name for name, entry in own_images().items() if name in neutral}
    links = {article_id: entry for article_id, entry in links.items() if article_id not in own}
    known: dict[str, dict] = {}
    ids = sorted(set(links) | set(own))
    for start in range(0, len(ids), 100):
        response = requests.get(f"{base}/rest/v1/catalog_articles", headers=headers(key), timeout=60,
                                params={"select": "id,name,brand_name,brand_type,products(category,subcategory)",
                                        "id": f"in.({','.join(ids[start:start + 100])})"})
        response.raise_for_status()
        known |= {row["id"]: row for row in response.json()}
    brands = brand_words()
    by_gtin = {article_id: entry for article_id, entry in links.items()
               if link_target(entry.get("gtin"), live, photos) and article_id in known}
    offer_packs = packages(base, key, "id", sorted(by_gtin))
    targets = sorted({entry["gtin"] for entry in by_gtin.values()})
    target_packs = packages(base, key, "gtin", targets)
    # Ziel nur bei Open Food Facts (Markenangebot ohne Barcode, Produkt nicht im Katalog): deren Mengenangabe.
    off_targets = [gtin for gtin in targets if gtin not in target_packs]
    target_packs |= off_packages(base, key, off_targets)
    # Geprüfte Packung aus der Sichtprüfung geht der Mengenangabe von Open Food Facts vor (nicht dem Katalog).
    target_packs |= checked_packs(links, set(off_targets))
    rows, wrong_size, branded, brand_goods_count = [], 0, 0, 0
    # Eigenes Bild genau dieses Artikels (Marke erlaubt: es zeigt das Produkt selbst).
    rows += [{"article_id": article_id, "gtin": None, "photo_gtin": None, "neutral_key": name,
              "reason": "eigenes_bild"} for article_id, name in sorted(own.items()) if article_id in known]
    for article_id, entry in links.items():
        if article_id not in known:
            continue
        if entry["reason"] == "kasten":  # echtes Produkt (Marke erlaubt), nur wenn das Kastenbild freigegeben ist
            if entry["kasten"] in neutral:
                rows.append({"article_id": article_id, "gtin": None, "photo_gtin": None,
                             "neutral_key": entry["kasten"], "reason": "kasten"})
            continue
        if article_id in by_gtin:
            if same_pack(offer_packs.get(article_id), target_packs.get(entry["gtin"])):
                rows.append({"article_id": article_id, **link_target(entry["gtin"], live, photos), "neutral_key": None,
                             "reason": entry["reason"]})
                continue
            wrong_size += 1
            print(f"{entry.get('name', article_id)}: Packung passt nicht zum Bild von {entry['gtin']}", flush=True)
        # Neutrales Bild direkt oder als Ersatz („fallback“), solange das KI-Bild fehlt oder nicht passt.
        neutral_key = entry.get("neutral") or entry.get("fallback")
        article = known[article_id]
        if neutral_key in neutral and not basic_article(article.get("brand_name"), article.get("brand_type"),
                                                        article.get("name"), brands):
            branded += 1  # Marke (auch Handelsmarke): Platzhalter statt neutralem Bild
            continue
        product = article.get("products") or {}
        if neutral_key in neutral and brand_goods(product.get("category"), product.get("subcategory"),
                                                  article.get("name")):
            brand_goods_count += 1  # Markenware ohne erkannte Marke: Platzhalter
            continue
        if neutral_key in neutral:
            rows.append({"article_id": article_id, "gtin": None, "photo_gtin": None, "neutral_key": neutral_key,
                         "reason": "neutral"})
    for start in range(0, len(rows), 200):
        requests.post(f"{base}/rest/v1/article_packshot_links", params={"on_conflict": "article_id"},
                      json=rows[start:start + 200], timeout=60,
                      headers=headers(key, Prefer="resolution=merge-duplicates,return=minimal")).raise_for_status()
    existing = requests.get(f"{base}/rest/v1/article_packshot_links", params={"select": "article_id"},
                            headers=headers(key), timeout=60)
    existing.raise_for_status()
    stale = sorted({row["article_id"] for row in existing.json()} - {row["article_id"] for row in rows})
    for start in range(0, len(stale), 100):
        requests.delete(f"{base}/rest/v1/article_packshot_links", headers=headers(key), timeout=60,
                        params={"article_id": f"in.({','.join(stale[start:start + 100])})"}).raise_for_status()
    with_photo = sum(1 for row in rows if row["photo_gtin"])
    own_rows = sum(1 for row in rows if row["reason"] == "eigenes_bild")
    return (f"{len(rows)} Bild-Verknüpfungen aktiv ({with_photo} mit echtem Foto, {own_rows} eigene Bilder), "
            f"{len(links) - (len(rows) - own_rows)} ohne Bild oder Artikel übersprungen "
            f"({wrong_size} mit unpassender Packung, {branded} Marken ohne Markenbild, {brand_goods_count} Markenware "
            f"ohne Marke), {len(stale)} entfernt")


def off_photo_changes(rows: dict[str, dict], approved: dict[str, str]) -> tuple[list[str], list[str]]:
    """Welche off_products-Zeilen werden freigegeben, welche gesperrt? Freigegeben ist ein Foto nur, solange
    Open Food Facts genau das geprüfte Foto liefert; ein neues Foto derselben GTIN muss neu geprüft werden."""
    turn_on, turn_off = [], []
    for gtin, row in sorted(rows.items()):
        should = bool(row.get("image_url")) and approved.get(gtin) == row["image_url"]
        if should and not row.get("image_reviewed"):
            turn_on.append(gtin)
        elif row.get("image_reviewed") and not should:
            turn_off.append(gtin)
    return turn_on, turn_off


def alternative_photos(rows: dict[str, dict], approved: dict[str, str]) -> list[str]:
    """GTINs, deren freigegebenes Foto ein anderes Foto desselben Produkts ist und noch nicht (oder ohne
    Lizenzangabe, wenn es vorher gar kein Foto gab) in off_products steht. Ein geändertes Vorderseitenfoto
    zählt nicht: das muss neu geprüft werden."""
    return [gtin for gtin, row in sorted(rows.items())
            if approved.get(gtin) and chosen_image(gtin, None, approved) == approved[gtin]
            and (row.get("image_url") != approved[gtin] or not row.get("image_license") or not row.get("image_attribution"))]


def photo_reachable(url: str) -> bool:
    try:
        response = requests.head(url, timeout=20, allow_redirects=True, headers={"User-Agent": "korblo-check"})
    except requests.RequestException:
        return False
    return response.status_code == 200 and response.headers.get("content-type", "").startswith("image/")


def import_approved_photos(base: str, key: str, missing: dict[str, dict]) -> dict[str, dict]:
    """Legt noch nicht importierte OFF-Produkte an, wenn das geprüfte Foto weiterhin zum Barcode gehört."""
    imported = {}
    with requests.Session() as session:
        session.headers["User-Agent"] = USER_AGENT
        for gtin, entry in sorted(missing.items()):
            if not is_valid_gtin(gtin):
                continue
            time.sleep(REQUEST_PAUSE_SECONDS)
            try:
                product = fetch_product(session, gtin)
            except (requests.RequestException, ValueError) as error:
                print(f"Fehlende OFF-Produkte bleiben für den nächsten Lauf offen: {error}", flush=True)
                break
            if not product or str(product.get("code")) != gtin:
                continue
            if not any((product.get(field) or "").strip() for field in ("product_name_de", "product_name")):
                # Der Name wurde bei der Sichtprüfung von der Packung abgelesen.
                product = {**product, "product_name_de": entry.get("name")}
            row = product_row(gtin, product, datetime.now(UTC).isoformat(), {gtin: entry["image_url"]})
            if row and row["image_reviewed"]:
                imported[gtin] = row
    records = list(imported.values())
    for start in range(0, len(records), 100):
        requests.post(f"{base}/rest/v1/off_products", params={"on_conflict": "gtin"},
                      json=records[start:start + 100], timeout=60,
                      headers=headers(key, Prefer="resolution=ignore-duplicates,return=minimal")).raise_for_status()
    return imported


def sync_off_photos(base: str, key: str) -> tuple[str, set[str]]:
    """Echte Fotos aus Open Food Facts als Markenbild (Betreiberentscheidung 11.12.2026). Gibt die Meldung
    und die GTINs zurück, deren geprüftes Foto jetzt freigegeben ist."""
    entries = approved_entries(OFF_PHOTOS)
    approved = {gtin: entry["image_url"] for gtin, entry in entries.items()
                if entry.get("image_url", "").startswith("https://")}
    rows: dict[str, dict] = {}
    queries = [{"image_reviewed": "eq.true"}] + [{"gtin": f"in.({','.join(chunk)})"} for chunk in
                                                  (sorted(approved)[start:start + 100] for start in range(0, len(approved), 100))]
    for query in queries:
        response = requests.get(f"{base}/rest/v1/off_products", headers=headers(key), timeout=60,
                                params={"select": "gtin,image_url,image_reviewed,image_license,image_attribution", **query})
        response.raise_for_status()
        rows |= {row["gtin"]: row for row in response.json()}
    imported = import_approved_photos(base, key, {gtin: entries[gtin] for gtin in approved.keys() - rows.keys()})
    if imported:
        # Bei einem zeitgleichen Import gilt die gespeicherte Zeile, weil die Einfügung Duplikate ignoriert.
        gtins = sorted(imported)
        for start in range(0, len(gtins), 100):
            batch = ",".join(gtins[start:start + 100])
            response = requests.get(f"{base}/rest/v1/off_products", headers=headers(key), timeout=60,
                                    params={"select": "gtin,image_url,image_reviewed,image_license,image_attribution",
                                            "gtin": f"in.({batch})"})
            response.raise_for_status()
            rows |= {row["gtin"]: row for row in response.json()}
    switched = [gtin for gtin in alternative_photos(rows, approved) if photo_reachable(approved[gtin])]
    for gtin in switched:
        requests.patch(f"{base}/rest/v1/off_products", params={"gtin": f"eq.{gtin}"},
                       json={"image_url": approved[gtin], "image_thumb_url": None, "image_reviewed": True,
                             "image_license": OFF_IMAGE_LICENSE, "image_attribution": OFF_IMAGE_ATTRIBUTION},
                       headers=headers(key, Prefer="return=minimal"), timeout=60).raise_for_status()
        rows[gtin] = rows[gtin] | {"image_url": approved[gtin], "image_reviewed": True}
    turn_on, turn_off = off_photo_changes(rows, approved)
    for flag, gtins in ((True, turn_on), (False, turn_off)):
        for start in range(0, len(gtins), 100):
            requests.patch(f"{base}/rest/v1/off_products", params={"gtin": f"in.({','.join(gtins[start:start + 100])})"},
                           json={"image_reviewed": flag}, headers=headers(key, Prefer="return=minimal"),
                           timeout=60).raise_for_status()
    live = {gtin for gtin, row in rows.items() if row.get("image_url") and approved.get(gtin) == row["image_url"]}
    changed = sum(1 for gtin in approved if gtin in rows and rows[gtin].get("image_url") != approved[gtin])
    return (f"{len(live)} Open-Food-Facts-Fotos freigegeben ({len(turn_on)} neu, {len(switched)} mit anderem Foto "
            f"desselben Produkts übernommen, {len(turn_off)} gesperrt; "
            f"{len(imported)} Produktzeilen zum ersten Mal abgeglichen; "
            f"{changed} mit inzwischen anderem Foto brauchen eine neue Prüfung)"), live


def mirror_paths(gtin: str, url: str) -> dict[str, str]:
    """Dateinamen der Kopie; der Hash der Quelle ändert sich mit dem Foto (kein altes Bild aus dem Cache)."""
    digest = hashlib.sha256(url.encode()).hexdigest()[:16]
    return {"full": f"off/{gtin}-{digest}.jpg", "thumb": f"off/{gtin}-{digest}-400.jpg"}


def mirror_changes(rows: dict[str, dict], live: set[str]) -> tuple[list[str], list[str]]:
    """Welche Fotos sind neu zu kopieren (freigegeben, Kopie fehlt oder gehört zu einem anderen Foto), welche
    Kopien fallen weg (Foto nicht mehr freigegeben)?"""
    copy = [gtin for gtin, row in sorted(rows.items())
            if gtin in live and row.get("image_url") and row.get("image_mirror_source") != row["image_url"]]
    drop = [gtin for gtin, row in sorted(rows.items()) if gtin not in live and row.get("image_mirror_source")]
    return copy, drop


def mirror_off_photos(base: str, key: str, live: set[str]) -> str:
    """Freigegebene Open-Food-Facts-Fotos in unseren Bucket kopieren (800 px, Vorschau 400 px) und die
    Adressen in off_products eintragen; Kopien nicht mehr freigegebener Fotos samt Dateien entfernen.
    Ein Foto, das sich nicht laden lässt, bleibt beim Original (nächster Lauf versucht es wieder)."""
    public = f"{base}/storage/v1/object/public/{BUCKET}/"
    rows: dict[str, dict] = {}
    queries = [{"image_mirror_source": "not.is.null"}] + [{"gtin": f"in.({','.join(chunk)})"} for chunk in
                                                         (sorted(live)[start:start + 100] for start in range(0, len(live), 100))]
    for query in queries:
        response = requests.get(f"{base}/rest/v1/off_products", headers=headers(key), timeout=60,
                                params={"select": "gtin,image_url,image_mirror_url,image_mirror_thumb_url,image_mirror_source",
                                        **query})
        response.raise_for_status()
        rows |= {row["gtin"]: row for row in response.json()}
    copy, drop = mirror_changes(rows, live)

    def copy_one(gtin: str) -> dict | None:
        url = rows[gtin]["image_url"]
        try:
            response = requests.get(url, timeout=60, headers={"User-Agent": "korblo-check"})
            response.raise_for_status()
            paths = mirror_paths(gtin, url)
            upload(base, key, io.BytesIO(response.content), paths)
        except (requests.RequestException, OSError) as error:
            print(f"{gtin}: Foto nicht kopiert ({error.__class__.__name__})", flush=True)
            return None
        return {"image_mirror_url": public + paths["full"], "image_mirror_thumb_url": public + paths["thumb"],
                "image_mirror_source": url}

    with ThreadPoolExecutor(MIRROR_WORKERS) as pool:
        copied = dict(zip(copy, pool.map(copy_one, copy)))
    stale: list[str] = []
    for gtin, values in [*((gtin, values) for gtin, values in copied.items() if values),
                         *((gtin, dict.fromkeys(("image_mirror_url", "image_mirror_thumb_url", "image_mirror_source")))
                           for gtin in drop)]:
        requests.patch(f"{base}/rest/v1/off_products", params={"gtin": f"eq.{gtin}"}, json=values,
                       headers=headers(key, Prefer="return=minimal"), timeout=60).raise_for_status()
        stale += [rows[gtin][field].removeprefix(public) for field in ("image_mirror_url", "image_mirror_thumb_url")
                  if (rows[gtin].get(field) or "").startswith(public) and rows[gtin][field] != values[field]]
    for start in range(0, len(stale), 100):
        requests.delete(f"{base}/storage/v1/object/{BUCKET}", json={"prefixes": stale[start:start + 100]},
                        headers=headers(key), timeout=60).raise_for_status()
    done = sum(1 for values in copied.values() if values)
    kept = sum(1 for gtin, row in rows.items() if gtin in live and row.get("image_mirror_source") == row.get("image_url"))
    return (f"{kept + done} Fotos in unserem Speicher ({done} neu kopiert, {len(copy) - done} nicht ladbar, "
            f"{len(drop)} Kopien entfernt)")


def main() -> None:
    base, key = os.environ["SUPABASE_URL"].rstrip("/"), os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    approved: dict[str, dict] = json.loads(APPROVED.read_text())["approved"]
    existing = {row["gtin"]: row for row in requests.get(
        f"{base}/rest/v1/ai_packshots", params={"select": "gtin,image_url,thumb_url,reference_url"},
        headers=headers(key), timeout=60).json()}
    public = f"{base}/storage/v1/object/public/{BUCKET}/"

    rows, uploaded = [], 0
    with tempfile.TemporaryDirectory() as temp:
        neutral, neutral_missing = publish_neutral(base, key, Path(temp))
        _, basics_missing = publish_basics(base, key, Path(temp))
        for run_id in sorted({str(entry["run"]) for entry in approved.values()}):
            entries = {gtin: entry for gtin, entry in approved.items() if str(entry["run"]) == run_id}
            todo = {}
            for gtin, entry in entries.items():
                paths = storage_paths(gtin, run_id)
                row = existing.get(gtin, {})
                if row.get("image_url") == public + paths["full"]:  # schon veröffentlicht
                    rows.append({"gtin": gtin, "image_url": row["image_url"], "thumb_url": row["thumb_url"],
                                 "reference_url": row["reference_url"],
                                 "model": entry.get("model", "flux2-klein-4b")})
                else:
                    todo[gtin] = entry
            if not todo:
                continue
            folder = download_run(run_id, Path(temp))
            references = reference_urls(folder)
            for manifest_run in sorted({str(entry["manifest_run"]) for entry in todo.values()
                                        if entry.get("manifest_run")}):
                references = {**reference_urls(download_run(manifest_run, Path(temp))), **references}
            for gtin, entry in todo.items():
                source = next(folder.rglob(f"{gtin}-ki.jpg"), None)
                if source is None or gtin not in references:
                    print(f"{gtin}: Bild oder Vorlage fehlt im Lauf {run_id}, übersprungen", flush=True)
                    continue
                paths = storage_paths(gtin, run_id)
                upload(base, key, source, paths)
                uploaded += 1
                rows.append({"gtin": gtin, "image_url": public + paths["full"], "thumb_url": public + paths["thumb"],
                             "reference_url": references[gtin], "model": entry.get("model", "flux2-klein-4b")})

    for start in range(0, len(rows), 200):
        response = requests.post(f"{base}/rest/v1/ai_packshots", params={"on_conflict": "gtin"},
                                 json=rows[start:start + 200], timeout=60,
                                 headers=headers(key, Prefer="resolution=merge-duplicates,return=minimal"))
        response.raise_for_status()

    removed = sorted(set(existing) - set(approved))
    for gtin in removed:
        requests.delete(f"{base}/rest/v1/ai_packshots", params={"gtin": f"eq.{gtin}"}, headers=headers(key),
                        timeout=60).raise_for_status()
    # Alte Dateien: entfernte GTINs und ausgetauschte Bilder (nie Bilder, die gerade fehlen).
    new_urls = {row["gtin"]: row["image_url"] for row in rows}
    stale = [row[field].removeprefix(public) for gtin, row in existing.items()
             if gtin in removed or (gtin in new_urls and new_urls[gtin] != row["image_url"])
             for field in ("image_url", "thumb_url") if row[field].startswith(public)]
    if stale:
        requests.delete(f"{base}/storage/v1/object/{BUCKET}", json={"prefixes": stale}, headers=headers(key),
                        timeout=60).raise_for_status()
    print(f"{len(rows)} KI-Bilder freigegeben ({uploaded} neu hochgeladen), {len(removed)} entfernt, "
          f"{len(stale)} alte Dateien gelöscht", flush=True)
    photo_message, photos = sync_off_photos(base, key)
    print(photo_message, flush=True)
    try:
        print(mirror_off_photos(base, key, photos), flush=True)
    except requests.HTTPError as error:  # z. B. Migration 20261213150000 noch nicht eingespielt
        print(f"Fotos nicht kopiert: {error}", flush=True)
    print(sync_links(base, key, {row["gtin"] for row in rows}, neutral, photos), flush=True)
    # Der Suchindex speichert für Dubletten, ob sie ein Bild haben. Erst nach allen Bildzuordnungen abgleichen.
    refreshed = requests.post(f"{base}/rest/v1/rpc/catalog_search_refresh_images", json={},
                              headers=headers(key), timeout=60)
    refreshed.raise_for_status()
    print(f"Suchindex: {refreshed.json()} Bildkennzeichen aktualisiert", flush=True)
    if len(rows) < len(approved) or neutral_missing or basics_missing:
        sys.exit(f"{len(approved) - len(rows)} freigegebene KI-Bilder, {neutral_missing} neutrale Bilder und "
                 f"{basics_missing} Basics-Bilder fehlen")


if __name__ == "__main__":
    main()
