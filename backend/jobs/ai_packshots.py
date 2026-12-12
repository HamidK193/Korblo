"""KI-Produktbilder über eine Gratis-GPU auf Kaggle (Prototyp, läuft in GitHub Actions).

1. Manifest bauen: für Markenartikel das beste Open-Food-Facts-Foto als Vorlage, für Basics
   eine neutrale Bildbeschreibung ohne Marke. PACKSHOT_SOURCE=priced nimmt alle Katalogartikel
   mit aktuellem Preis (öffentliche Views, nur Lesezugriff), Artikel ohne geprüftes Foto zuerst;
   PACKSHOT_OFFSET/PACKSHOT_LIMIT teilen die Liste in Abschnitte.
2. `kaggle/ai_packshot_kernel.py` mit dem Manifest als privates Kaggle-Script hochladen
   (GPU, Internet für Modell- und Foto-Download) und auf das Ende warten.
3. Ergebnis herunterladen, Kontaktbogen bauen. In die Datenbank wird nichts geschrieben.
   Das Repo ist privat, Actions-Minuten zählen: Läufe mit mehr als 60 Minuten Kaggle-Budget
   warten nicht, sondern enden nach dem Start. PACKSHOT_MODE=status zeigt den Stand (1 Minute),
   fetch bzw. fetch-check holen ein fertiges Ergebnis ab.

Braucht KAGGLE_API_TOKEN und KAGGLE_USERNAME (GitHub-Secrets), für PACKSHOT_SOURCE=priced
zusätzlich SUPABASE_URL und SUPABASE_ANON_KEY (öffentlicher Schlüssel).
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

import requests
from PIL import Image

from packshot_studio import USER_AGENT, off_folder, photo_candidates

HERE = Path(__file__).resolve().parent
KERNEL_TEMPLATE = HERE / "kaggle" / "ai_packshot_kernel.py"
# Ein zweiter Erzeuger-Kernel (PACKSHOT_KERNEL=korblo-ai-packshots-2) kann parallel rechnen, ohne die
# Ausgabe des ersten zu überschreiben; die Prüfung liest den gewählten Erzeuger als Quelle.
SLUG = os.getenv("PACKSHOT_KERNEL") or "korblo-ai-packshots"
# Je Erzeuger ein eigener Prüf-Kernel (korblo-packshot-check, -2, -3 …), damit Prüfungen parallel laufen.
CHECK_SLUG = SLUG.replace("korblo-ai-packshots", "korblo-packshot-check")
if not re.fullmatch(r"korblo-ai-packshots(-[a-z0-9]{1,12})?", SLUG):
    raise SystemExit(f"Ungültiger Kernel-Name: {SLUG}")
PRODUCT_TYPES = HERE.parent.parent / "data" / "product_types.json"
# Je GTIN ein besseres Open-Food-Facts-Foto und/oder ein Hinweis zur Verpackung (z. B. „ganzes Glas“).
OVERRIDES = HERE.parent.parent / "data" / "ai_packshot_overrides.json"
NEUTRAL = HERE.parent.parent / "data" / "neutral_packshots.json"  # neutrale Bilder je Artikelgruppe
# Bildmodell; zimage-turbo kann nur Basics (ohne Vorlage), z. B. wenn der PC aus ist.
MODEL = os.getenv("PACKSHOT_MODEL") or "flux2-klein-4b"
if MODEL not in ("flux2-klein-4b", "zimage-turbo"):
    raise SystemExit(f"Unbekanntes Bildmodell: {MODEL}")

# Neutrale Motive für Basics: keine Marke, keine Schrift.
BASIC_SUBJECTS = {  # je Produkttyp (data/product_types.json): neutrale Ware ohne Marke und Schrift
    "milk_35": "one standard German 1 litre carton of fresh whole milk: a tall slim rectangular carton with a square base and a pitched gable top, a white screw cap on the front slope of the gable, about three times as tall as it is wide. The carton is printed edge to edge in deep royal blue and white, with a big white milk splash and flying milk droplets across the lower half and a friendly cartoon cow drawn in blue. The first label line is printed large in bold white rounded letters across the middle of the front, the second line sits inside a white circle badge with blue letters, and the last line is small in the lower right corner. Seen from the front and slightly above, glossy carton board with crisp folded edges and a fine sealed seam along the gable ridge.",
    "milk_15": "a standard German 1 litre milk carton: a tall white rectangular carton with a flat top and a white screw cap, the front printed with a simple friendly illustration of a black-and-white cow on a green meadow and a wide light green band",
    "butter_250": "one 250 gram block of German butter, a flat rectangular brick about one and a half times as long as wide and much lower than wide, tightly wrapped in printed foil-laminated paper with neat folded flaps on the short ends. The wrapper is deep royal blue with a soft light-blue glow and a large photograph of a golden butter curl on the right half of the top face, framed by a thin gold line. The first label line is printed large in bold white letters on the left half of the top face, and the last line is small in the lower right corner. Seen from above at about 45 degrees so the printed top face fills most of the picture and the narrow front side shows below it, with a soft metallic sheen and fine creases at the folds.",
    "eggs_10": "one closed German carton of ten eggs: a light grey moulded recycled-pulp egg box for two rows of five eggs, with a flat rectangular lid, softly rounded ends, a fibrous matte texture and a short closing flap along the front. A printed paper label wraps over the whole top of the lid and folds down over its front edge; the label has warm orange and red colour fields, a photograph of brown eggs resting in golden straw on the right and a simple white hen silhouette. The first label line is printed large in bold white letters on the left part of the label, and the second line in cream letters on a dark brown ribbon below it. Seen from the front and above at about 40 degrees, the carton lying flat with its lid shut, so the lid and its label cover the eggs completely.",
    "yogurt_500": "one closed 500 gram cup of plain yogurt: a round white plastic cup slightly taller than wide, gently tapering towards the base, with a rolled rim and a flat printed aluminium foil lid with a small pull tab. A printed sleeve wraps around the cup, white at the top fading into rich royal blue at the bottom, with a photograph of a creamy white yogurt swirl; the foil lid repeats the blue and white design. The first label line is printed large in bold dark blue letters in the upper middle of the front, the second line sits in a blue drop-shaped badge with white letters on the left, and the last line is small in the lower right. Seen from the front and slightly above so the edge of the lid is visible.",
    "quark_500": "one closed 500 gram tub of low-fat quark: a low, wide rectangular white plastic tub with rounded corners and a narrow flat rim, less than half as tall as it is wide, sealed with a printed aluminium foil lid. The foil lid carries the main design: a light sky-blue background with soft white wave shapes and a photograph of a spoonful of smooth white quark in the lower right, and the tub side shows a matching blue band. The first label line is printed large in bold dark blue letters across the upper half of the lid, and the last line is small in the lower right corner of the lid. Seen from above at a steep angle of about 60 degrees so the lid fills most of the picture, with a slight metallic sheen on the foil.",
    "cream_200": "one small closed rectangular 200 gram whipping cream carton with a small white screw cap, white with a red band on the front",
    "cheese_slices_400": "one flat rectangular resealable pack of sliced gouda cheese, a clear plastic tray with the pale yellow slices neatly stacked and visible through the clear film, a printed yellow paper label across the front",
    "mozzarella_125": "one small soft clear plastic pouch filled with liquid holding one white ball of fresh mozzarella, standing upright, with a printed white and green label on the front",
    "bananas_1kg": "a bunch of ripe yellow bananas",
    "apples_1kg": "four fresh red and yellow apples",
    "oranges_1kg": "four fresh oranges, one of them cut in half",
    "strawberries_500": "a small cardboard punnet full of fresh red strawberries",
    "grapes_500": "a bunch of fresh green table grapes",
    "pears_1kg": "three ripe green-yellow pears",
    "lemons_500": "four fresh yellow lemons, one of them cut in half",
    "tomatoes_500": "a small pile of ripe red vine tomatoes",
    "cucumber_each": "one long fresh green cucumber",
    "carrots_1kg": "a bundle of fresh orange carrots",
    "potatoes_25kg": "a small pile of fresh yellow potatoes",
    "onions_1kg": "a small pile of brown onions, one of them cut in half",
    "bell_peppers_500": "a red, a yellow and a green bell pepper",
    "salad_each": "one fresh head of green butterhead lettuce",
    "broccoli_500": "one fresh head of green broccoli",
    "pasta_500": "one 500 gram clear plastic bag of dry fusilli pasta standing upright, the golden pasta visible through the bag, with a printed blue label panel on the front",
    "rice_1kg": "one 1 kilogram clear plastic bag of long grain white rice standing upright, the rice grains visible through the bag, with a printed green label panel on the front",
    "oats_500": "one 500 gram rectangular light brown paper bag of rolled oats standing upright with a folded top, the front printed with a simple illustration of oat ears",
    "lentils_500": "a small white bowl full of tiny flat lens-shaped dry brown lentils, a few lentils scattered in front",
    "canned_tomatoes_400": "one closed 400 gram tin can of chopped tomatoes, the wrap-around paper label printed with a photo of ripe red tomatoes",
    "tuna_195": "an open unlabelled round tin of tuna chunks",
    "flour_1kg": "one 1 kilogram white paper bag of wheat flour standing upright with a folded top, the front printed with a simple illustration of golden wheat ears",
    "sugar_1kg": "one 1 kilogram rectangular white paper pack of granulated sugar standing upright with a folded top, the front printed with a wide blue band",
    "oil_1l": "one 1 litre clear plastic bottle of golden sunflower oil with a yellow screw cap, a printed label on the front with a simple illustration of a sunflower",
    "water_15l": "a plain clear 1.5 litre plastic bottle of water without label",
    "orange_juice_1l": "a plain glass carafe of orange juice next to a full glass",
    "nuts_200": "a small bowl of trail mix with nuts and raisins",
    "frozen_pizza_each": "a whole round salami pizza seen slightly from above",
    "fries_750": "a portion of golden french fries in a small bowl",
    "fish_sticks_450": "a white plate with six long, slim, golden-orange breaded fish fingers, each about four times as long as it is wide, lined up side by side, one of them broken in half showing flaky white fish inside",
    "toast_500": "one 500 gram loaf of sliced white toast bread in a clear plastic bag closed with a twist tie, a printed label on the front of the bag",
    "wholegrain_bread_500": "a loaf of dark wholegrain bread with two slices cut off",
    "muesli_500": "a small bowl of fruit muesli with dried berries",
    "cornflakes_500": "a white bowl of thin crispy golden cornflakes with milk, irregular toasted corn flakes",
    "jam_450": "a plain glass jar of strawberry jam without label, with a few fresh strawberries",
    "honey_500": "a plain glass jar of golden honey without label, with a wooden honey dipper",
    "ketchup_500": "a plain red squeeze bottle without label next to a small bowl of tomato ketchup",
    "mayonnaise_500": "a plain white squeeze bottle without label next to a small bowl of mayonnaise",
    "mustard_250": "a small bowl of yellow mustard with a spoon",
    "chicken_breast_400": "two raw chicken breast fillets on a white plate",
    "minced_meat_500": "a portion of fresh raw minced beef on a white plate",
    "salami_200": "a fanned stack of thin salami slices",
    "ham_200": "a fanned stack of thin pink cooked ham slices",
    "sausages_400": "a row of Vienna sausages on a white plate",
    "toilet_paper_10": "a stack of white toilet paper rolls",
    "detergent_20": "a plain white laundry detergent bottle without label next to a small heap of washing powder",
    "dish_soap_500": "a plain clear bottle of green dish soap without label next to a yellow sponge",
    "kitchen_towels_4": "two rolls of white kitchen paper towels",
    "wet_wipes_80": "a plain white pack of wet wipes without label with one wipe pulled out",
    "cat_food_400": "a small bowl of wet cat food chunks",
    "dog_food_1kg": "a small bowl of dry dog kibble",
    "cat_litter_10l": "a plain grey litter box filled with light clay cat litter",
    "margarine_500": "one closed rectangular 500 gram plastic tub of margarine with rounded corners, pale yellow, the front side printed with a simple illustration of a yellow sunflower",
    "cheese_block_400": "one vacuum-packed rectangular piece of yellow gouda cheese in clear film, with a printed yellow paper label on the front",
    "cream_cheese_200": "one closed round 200 gram plastic tub of cream cheese, wider than tall, white with a printed light blue label wrapped around its side, sealed with a flat silver foil lid",
    "water_sparkling_15l": "a plain clear 1.5 litre plastic bottle of sparkling water without any label, full of tiny bubbles, next to a plain smooth drinking glass without any print or marks, filled with sparkling water",
    "apple_juice_1l": "a plain clear glass bottle of clear amber-golden apple juice without label next to a full glass of the same clear amber apple juice and a red apple",
    "dishwasher_tabs_40": "a plain white bowl holding a small pile of rectangular dishwasher tablets, white with a blue layer",
    "toothpaste_75": "a plain white toothpaste tube with a white cap and a smooth blank crimped end, without any print or embossing, lying next to a toothbrush with a strip of white toothpaste on it",
    "shower_gel_250": "a plain clear bottle of light blue shower gel without label with a white flip cap, next to a folded white towel",
    "shampoo_300": "a plain white shampoo bottle without label with a white flip cap, next to a small heap of white shampoo foam",
}

# Basics mit Etikett wie im Laden, ohne Marke (Betreiberentscheidung 11.12.2026): genau dieser Text steht
# auf der Packung, die Prüfung vergleicht ihn Wort für Wort (kaggle/ai_packshot_kernel.py, label_check).
BASIC_LABELS = {
    "milk_35": ["Vollmilch", "3,5 % Fett", "1 Liter"],
    "milk_15": ["Fettarme Milch", "1,5 % Fett", "1 Liter"],
    # „Gramm“ statt „g“: Z-Image schrieb „250 g.“ mit Punkt; „10 Eier“ statt „10 Stück“ (Umlaut fiel weg).
    "butter_250": ["Butter", "250 Gramm"],
    "eggs_10": ["10 Eier", "aus Bodenhaltung"],  # „10“ groß vorn wie auf echten Packungen
    "yogurt_500": ["Naturjoghurt", "3,5 % Fett", "500 Gramm"],
    "quark_500": ["Magerquark", "500 Gramm"],
    # „Schlagsahne“ schrieb Z-Image in 18 von 18 Fassungen „Schlogsahne“ (regen34/35).
    "cream_200": ["Sahne", "30 % Fett", "200 Gramm"],
    # Zweite Runde (12.12.2026): Packung wie im Laden statt Teller oder Schüssel; Mengen ausgeschrieben.
    "margarine_500": ["Margarine", "500 Gramm"],
    "cheese_slices_400": ["Gouda", "in Scheiben", "400 Gramm"],
    "cheese_block_400": ["Gouda", "400 Gramm"],
    "mozzarella_125": ["Mozzarella", "125 Gramm"],
    "cream_cheese_200": ["Frischkäse", "natur", "200 Gramm"],
    "pasta_500": ["Fusilli", "500 Gramm"],
    "rice_1kg": ["Langkornreis", "1 Kilogramm"],
    "oats_500": ["Haferflocken", "500 Gramm"],
    "flour_1kg": ["Weizenmehl", "Type 405", "1 Kilogramm"],
    "sugar_1kg": ["Zucker", "1 Kilogramm"],
    "oil_1l": ["Sonnenblumenöl", "1 Liter"],
    "canned_tomatoes_400": ["Gehackte Tomaten", "400 Gramm"],
    "toast_500": ["Toastbrot", "500 Gramm"],
}


def off_products(codes: list[str]) -> dict[str, dict]:
    """Produktdaten in Sammelabrufen: die Suche nimmt bis zu 100 GTINs auf einmal.

    Einzelabrufe je GTIN laufen von GitHub-Rechnern schnell in die OFF-Drosselung (429).
    Die Suche erlaubt etwa 10 Abrufe pro Minute; bei 429 wird gewartet und erneut gefragt.
    """
    found: dict[str, dict] = {}
    search_down = False
    for start in range(0, len(codes), 100):
        chunk = codes[start:start + 100]
        if search_down:
            found.update(off_single(chunk))
            continue
        for attempt in range(4):
            response = requests.get("https://world.openfoodfacts.org/api/v2/search", timeout=90, headers=USER_AGENT,
                                    params={"code": ",".join(chunk), "page_size": 100,
                                            "fields": "code,product_name,brands,quantity,images"})
            if response.status_code not in (429, 502, 503, 504) or attempt == 3:
                break
            time.sleep(int(response.headers.get("Retry-After") or 0) or 60 * (attempt + 1))
        if response.status_code in (502, 503, 504):  # Suche gestört: einzeln und langsam abrufen
            print(f"OFF-Suche antwortet {response.status_code}, rufe {len(chunk)} GTINs einzeln ab", flush=True)
            found.update(off_single(chunk))
            search_down = True
            continue
        response.raise_for_status()
        for product in response.json().get("products") or []:
            found[str(product.get("code"))] = product
        time.sleep(7)
    return found


def off_single(codes: list[str]) -> dict[str, dict]:
    """Ausweichweg, wenn die Suche ausfällt: ein Abruf je GTIN, höchstens etwa 60 pro Minute."""
    found: dict[str, dict] = {}
    for code in codes:
        for attempt in range(3):
            response = requests.get(f"https://world.openfoodfacts.org/api/v2/product/{code}", timeout=60,
                                    headers=USER_AGENT, params={"fields": "code,product_name,brands,quantity,images"})
            if response.status_code != 429 or attempt == 2:
                break
            time.sleep(int(response.headers.get("Retry-After") or 0) or 60)
        if response.status_code == 200 and response.json().get("product"):
            found[code] = {"code": code, **response.json()["product"]}
        elif response.status_code not in (404, 200):
            response.raise_for_status()
        time.sleep(1)
    return found


def rest_rows(base: str, key: str, path: str, params: dict) -> list[dict]:
    """Alle Zeilen einer öffentlichen View, seitenweise (PostgREST liefert höchstens 1000)."""
    headers = {"apikey": key, "Authorization": f"Bearer {key}"}
    rows: list[dict] = []
    while True:
        response = requests.get(f"{base}/rest/v1/{path}", params=params, timeout=60,
                                headers={**headers, "Range": f"{len(rows)}-{len(rows) + 999}"})
        response.raise_for_status()
        batch = response.json()
        rows += batch
        if len(batch) < 1000:
            return rows


def priced_gtins() -> list[str]:
    """GTINs aller Katalogartikel mit aktuellem Preis; ohne geprüftes Foto zuerst, sonst nach GTIN."""
    base, key = os.environ["SUPABASE_URL"].rstrip("/"), os.environ["SUPABASE_ANON_KEY"]
    ids = sorted({row["article_id"] for row in rest_rows(base, key, "current_price_observations",
                                                        {"select": "article_id"}) if row.get("article_id")})
    articles: list[dict] = []
    for start in range(0, len(ids), 150):
        articles += rest_rows(base, key, "public_catalog_articles", {
            "select": "gtin,image_url", "article_id": f"in.({','.join(ids[start:start + 150])})"})
    ranked = sorted({(bool(row.get("image_url")), row["gtin"]) for row in articles if row.get("gtin")})
    return list(dict.fromkeys(gtin for _, gtin in ranked))


def catalog_names(gtins: list[str]) -> dict[str, str]:
    """Unsere Katalognamen (Marke + Name) je GTIN: zweiter Vergleich für die Schriftprüfung,
    weil Open-Food-Facts-Namen fehlen oder in anderer Sprache sein können."""
    base, key = os.getenv("SUPABASE_URL", "").rstrip("/"), os.getenv("SUPABASE_ANON_KEY", "")
    if not base or not key:
        return {}
    names: dict[str, str] = {}
    for start in range(0, len(gtins), 100):
        for row in rest_rows(base, key, "public_catalog_articles", {
                "select": "gtin,name,brand_name", "gtin": f"in.({','.join(gtins[start:start + 100])})"}):
            names[row["gtin"]] = " ".join(filter(None, (row.get("brand_name"), row.get("name"))))
    return names


def build_manifest(gtins: list[str], basics: list[str]) -> dict:
    items = []
    names = catalog_names(gtins)
    products = off_products(gtins)
    print(f"{len(products)} von {len(gtins)} GTINs bei Open Food Facts gefunden", flush=True)
    for code in gtins:
        product = products.get(code)
        if product is None:
            print(f"{code}: nicht bei Open Food Facts, übersprungen", flush=True)
            continue
        options = photo_candidates(code, product.get("images") or {})
        if not options:
            print(f"{code}: kein Foto, übersprungen", flush=True)
            continue
        name = " ".join(part for part in (product.get("brands", "").split(",")[0], product.get("product_name"),
                                          product.get("quantity")) if part)
        # Bis zu 4 Fotos: der Kernel nimmt das erste, das wirklich die Vorderseite zeigt.
        items.append({"key": code, "kind": "artikel", "name": name, "photo_url": options[0]["url"],
                      "photo_candidates": [option["url"] for option in options[:4]],
                      "names": [names[code]] if code in names else []})
    types = {entry["id"]: entry["name"] for entry in json.loads(PRODUCT_TYPES.read_text())["types"]}
    if basics == ["all"]:
        basics = list(BASIC_SUBJECTS)
    neutral = json.loads(NEUTRAL.read_text()).get("subjects", {}) if NEUTRAL.exists() else {}
    for type_id in basics:
        if type_id in neutral:  # neutrales Bild für Artikel ohne Marke, wie ein Basic ohne Vorlage
            items.append({"key": type_id, "kind": "basic", "name": neutral[type_id]["name"],
                          "subject": neutral[type_id]["subject"]})
            continue
        if type_id not in BASIC_SUBJECTS:
            print(f"{type_id}: kein Motiv hinterlegt, übersprungen", flush=True)
            continue
        items.append({"key": type_id, "kind": "basic", "name": types.get(type_id, type_id),
                      "subject": BASIC_SUBJECTS[type_id],
                      **({"label": BASIC_LABELS[type_id]} if type_id in BASIC_LABELS else {})})
    return apply_overrides({"model": MODEL, "items": items})


def apply_overrides(manifest: dict) -> dict:
    """Setzt Foto und Verpackungshinweis aus data/ai_packshot_overrides.json (auch für alte Listen)."""
    overrides = json.loads(OVERRIDES.read_text())["overrides"] if OVERRIDES.exists() else {}
    for item in manifest["items"]:
        entry = overrides.get(item["key"]) if item.get("kind") == "artikel" else None
        if not entry:
            continue
        if entry.get("photo"):
            if not re.fullmatch(r"\d{1,4}", str(entry["photo"])):
                raise SystemExit(f"{item['key']}: Foto-Nummer ungültig: {entry['photo']}")
            url = f"https://images.openfoodfacts.org/images/products/{off_folder(item['key'])}/{entry['photo']}.jpg"
            item["photo_url"] = url
            item["photo_candidates"] = [url]  # bewusst gewählt: nicht auf ein anderes Foto ausweichen
        if entry.get("hint"):
            item["hint"] = str(entry["hint"])[:300]
    return manifest


def kaggle(*args: str) -> str:
    result = subprocess.run(["kaggle", *args], capture_output=True, text=True)
    output = (result.stdout + result.stderr).strip()
    if result.returncode != 0:
        raise SystemExit(f"kaggle {' '.join(args[:2])} fehlgeschlagen: {output[-800:]}")
    return output


def render_kernel(manifest: dict, template: Path = KERNEL_TEMPLATE, name: str = "MANIFEST") -> str:
    """Kernel-Quelltext mit eingesetzten Daten (für Kaggle und für local_packshots.py)."""
    source = template.read_text()
    marker = f"{name} = {{}}  # wird beim Hochladen ersetzt"
    if marker not in source:
        raise SystemExit(f"Platzhalter {name} im Kernel fehlt")
    payload = json.dumps(manifest, ensure_ascii=False)
    return source.replace(marker, f"{name} = json.loads({payload!r})")


def push(manifest: dict, user: str, machine: str, work: Path, *, slug: str = SLUG, template: Path = KERNEL_TEMPLATE,
         name: str = "MANIFEST", sources: list[str] | None = None) -> str:
    """Lädt ein Kernel-Script mit eingesetzten Daten als privates Kaggle-Script hoch und startet es."""
    kernel_dir = work / f"kernel-{slug}"
    kernel_dir.mkdir(parents=True, exist_ok=True)
    (kernel_dir / "script.py").write_text(render_kernel(manifest, template, name))
    metadata = {
        "id": f"{user}/{slug}", "title": slug, "code_file": "script.py", "language": "python",
        "kernel_type": "script", "is_private": True, "enable_gpu": True, "enable_internet": True,
        "machine_shape": machine, "dataset_sources": [], "competition_sources": [],
        "kernel_sources": sources or [], "model_sources": [],
    }
    (kernel_dir / "kernel-metadata.json").write_text(json.dumps(metadata, indent=1))
    output = kaggle("kernels", "push", "-p", str(kernel_dir))
    print(output, flush=True)
    if "push error" in output.lower():  # z. B. Wochenkontingent: sonst holt der Job das alte Ergebnis
        raise SystemExit(f"Kaggle hat den Lauf nicht angenommen: {output[-400:]}")
    return f"{user}/{slug}"


def wait(kernel_id: str, run_minutes: int, queue_minutes: int = 240, give_up_minutes: float = 300) -> str:
    """Wartet auf das Ende des Kaggle-Laufs; liefert "complete", "error", "timeout" oder "running".

    Die Gratis-GPUs haben eine Warteschlange: Wartezeit dort zählt nicht zur Laufzeit.
    "running": der GitHub-Job muss vorher enden (give_up_minutes), der Kaggle-Lauf geht weiter.
    """
    queue_deadline = time.monotonic() + queue_minutes * 60
    give_up = time.monotonic() + give_up_minutes * 60
    run_deadline = None
    last = ""
    time.sleep(30 if give_up_minutes > 0 else 0)
    while True:
        status = kaggle("kernels", "status", kernel_id).lower()
        if status != last:
            print(time.strftime("%H:%M:%S"), status, flush=True)
            last = status
        if "complete" in status:
            return "complete"
        if "error" in status or "cancel" in status:
            return "error"
        if time.monotonic() >= give_up:
            return "running"
        if "queued" in status:
            if time.monotonic() > queue_deadline:
                return "timeout"
        else:
            run_deadline = run_deadline or time.monotonic() + run_minutes * 60
            if time.monotonic() > run_deadline:
                return "timeout"
        time.sleep(45)


def contact_sheet(out: Path, manifest: dict) -> None:
    cell = 280
    if len(manifest["items"]) > 60:  # große Läufe: Prüfseite statt Kontaktbogen
        return
    rows = []
    for item in manifest["items"]:
        generated = next(out.rglob(f"{item['key']}-ki.jpg"), None)
        if generated:
            rows.append((next(out.rglob(f"{item['key']}-vorher.jpg"), None), generated))
    if not rows:
        return
    columns = 3
    sheet = Image.new("RGB", (columns * (cell * 2 + 16), ((len(rows) + columns - 1) // columns) * cell), "white")
    for index, (before, after) in enumerate(rows):
        x, y = (index % columns) * (cell * 2 + 16), (index // columns) * cell
        for offset, path in ((0, before), (cell, after)):
            if path is None:
                continue
            image = Image.open(path)
            image.thumbnail((cell, cell))
            sheet.paste(image, (x + offset + (cell - image.width) // 2, y + (cell - image.height) // 2))
    sheet.save(out / "kontaktbogen.jpg", quality=85)


def main() -> None:
    work = Path(sys.argv[1] if len(sys.argv) > 1 else "ai-packshots")
    out = work / "output"
    out.mkdir(parents=True, exist_ok=True)
    user = os.environ.get("KAGGLE_USERNAME", "").strip()
    if not os.environ.get("KAGGLE_API_TOKEN") and os.environ.get("KAGGLE_KEY", "").startswith("KGAT_"):
        # Neuer Token-Typ, als KAGGLE_KEY abgelegt: so liest ihn die Kaggle-CLI.
        os.environ["KAGGLE_API_TOKEN"] = os.environ.pop("KAGGLE_KEY")
    if not user or not (os.environ.get("KAGGLE_API_TOKEN") or os.environ.get("KAGGLE_KEY")):
        raise SystemExit("KAGGLE_USERNAME und KAGGLE_API_TOKEN (oder KAGGLE_KEY) fehlen (GitHub-Secrets).")
    split = lambda name: [value.strip() for value in os.getenv(name, "").split(",") if value.strip()]  # noqa: E731
    started = time.monotonic()
    budget = int(os.getenv("KAGGLE_BUDGET_MINUTES", "40"))
    mode = os.getenv("PACKSHOT_MODE", "run")
    # Warten kostet Actions-Minuten: nur bei kurzen Läufen; sonst später mit fetch abholen.
    # fetch fragt ohne JOB_WAIT_MINUTES genau einmal nach (budget gilt dort nicht).
    short = mode in ("run", "check") and budget <= 60
    job_minutes = float(os.getenv("JOB_WAIT_MINUTES") or (300 if short else 0))
    kernel_id = f"{user}/{SLUG}"
    if mode == "status":
        for slug in (SLUG, CHECK_SLUG):
            print(slug, kaggle("kernels", "status", f"{user}/{slug}"), flush=True)
        return
    if mode == "check":
        # Prüfung (Vorlage, Sicht, Schrift) der letzten Ausgabe des Erzeugers, eingebunden als Quelle;
        # derselbe Kernel wie beim Erzeugen, nur ohne Erzeugen.
        manifest = {"model": MODEL, "items": [], "source": "input", "check": True, "budget_minutes": budget,
                    "subjects": BASIC_SUBJECTS, "names": catalog_names(priced_gtins())}
        if split("PACKSHOT_GTINS") or split("PACKSHOT_BASICS"):  # nur diese Bilder prüfen
            manifest["keys"] = split("PACKSHOT_GTINS") + split("PACKSHOT_BASICS")
        kernel_id = push(manifest, user, os.getenv("KAGGLE_MACHINE", "NvidiaTeslaT4"), work,
                         slug=CHECK_SLUG, sources=[f"{user}/{SLUG}"])
        status = wait(kernel_id, budget + 15, give_up_minutes=job_minutes)
    elif mode in ("fetch", "fetch-check"):
        # Nichts neu starten: Ergebnis abholen, wenn fertig (mit JOB_WAIT_MINUTES auch warten).
        kernel_id = f"{user}/{CHECK_SLUG if mode == 'fetch-check' else SLUG}"
        status = wait(kernel_id, 720, queue_minutes=job_minutes, give_up_minutes=job_minutes)
    else:
        if os.getenv("PACKSHOT_SOURCE") == "priced":
            gtins = priced_gtins()
            offset, limit = int(os.getenv("PACKSHOT_OFFSET") or 0), int(os.getenv("PACKSHOT_LIMIT") or 0)
            print(f"{len(gtins)} Artikel mit Preis und GTIN", flush=True)
            gtins = gtins[offset:offset + limit] if limit else gtins[offset:]
        else:
            gtins = split("PACKSHOT_GTINS")
        manifest = build_manifest(gtins, split("PACKSHOT_BASICS"))
        if MODEL == "zimage-turbo" and any(item["kind"] != "basic" for item in manifest["items"]):
            raise SystemExit("zimage-turbo kann nur Basics (ohne Vorlage) erzeugen")
        manifest["budget_minutes"] = budget  # Kernel beendet sich danach selbst
        manifest["variants"] = int(os.getenv("PACKSHOT_VARIANTS") or 2)  # beste Fassung gewinnt
        manifest["check"] = os.getenv("PACKSHOT_CHECK", "1") != "0"  # Vorderseite, Sicht, Schrift
        (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
        print(f"{len(manifest['items'])} Bilder werden auf Kaggle erzeugt ({MODEL})", flush=True)
        kernel_id = push(manifest, user, os.getenv("KAGGLE_MACHINE", "NvidiaTeslaT4"), work)
        left = job_minutes - (time.monotonic() - started) / 60
        status = wait(kernel_id, budget + 15, give_up_minutes=left)
    if status == "running":
        print("Kaggle rechnet noch. Später mit mode=fetch abholen.", flush=True)
        return
    print(kaggle("kernels", "output", kernel_id, "-p", str(out)), flush=True)
    for log in out.rglob("*.log"):  # Kaggle-Protokoll, auch bei Fehlern
        print(f"--- {log.name} (Ende) ---\n{log.read_text(errors='replace')[-6000:]}", flush=True)
    report = next(out.rglob("report.json"), None)
    items = json.loads(report.read_text()).get("items", []) if report else []
    contact_sheet(out, {"items": items})
    summary = json.loads(report.read_text()) if report else None
    if summary and len(summary.get("items", [])) > 60:  # große Läufe: nur Zusammenfassung ins Protokoll
        done = [item for item in summary["items"] if not item.get("error")]
        summary = {**summary, "items": f"{len(done)} erzeugt, {len(summary['items']) - len(done)} Fehler"}
    print(json.dumps(summary, ensure_ascii=False, indent=1) if summary else "Kein report.json im Kaggle-Ergebnis")
    if status != "complete":
        raise SystemExit(f"Kaggle-Lauf: {status}")


if __name__ == "__main__":
    main()
