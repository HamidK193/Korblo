"""Produktfotos im Studio-Look aus Open-Food-Facts-Fotos (Prototyp, läuft in GitHub Actions).

1. Bestes Foto wählen: Hersteller-Upload (OFF-Herstellerplattform, uploader „org-…“) vor
   ausgewähltem Frontfoto, deutsch vor anderen Sprachen, größte Auflösung zuerst.
2. Aufbereiten: KI-Freistellung (rembg, BiRefNet), Löcher in der Packung schließen, Zuschnitt,
   gedämpfter Weißabgleich, heller Grund mit weichem Schatten, 800 × 800.
   Es wird nichts hinzugemalt: Etikett und Schrift bleiben das echte Foto.
3. Ergebnis als Ordner mit Vorher/Nachher, Kontaktbogen und report.json (Workflow-Artefakt).

Lizenz: OFF-Fotos stehen unter CC BY-SA 3.0; bearbeitete Bilder bleiben CC BY-SA mit Nennung
„Open Food Facts contributors · bearbeitet“.

    PACKSHOT_GTINS=4002971011906,4008452027602 python packshot_studio.py out/
    PACKSHOT_PER_CATEGORY=3 python packshot_studio.py out/     # Stichprobe aus dem Katalog
"""
from __future__ import annotations

import io
import json
import os
import sys
import time
from pathlib import Path

import numpy as np
import requests
from PIL import Image, ImageDraw, ImageFilter, ImageOps, ImageStat

USER_AGENT = {"User-Agent": "Korblo-Packshot/0.1 (prototype)"}
SIZE = 800
BACKGROUND = (250, 247, 242)
SHADOW = (60, 45, 70)
MODEL = os.getenv("PACKSHOT_MODEL", "birefnet-general")


def off_folder(code: str) -> str:
    if len(code) <= 8:
        return code
    code = code.zfill(13)
    return f"{code[:3]}/{code[3:6]}/{code[6:9]}/{code[9:]}"


def photo_candidates(code: str, images: dict) -> list[dict]:
    """Fotos eines Produkts, beste zuerst."""
    base = f"https://images.openfoodfacts.org/images/products/{off_folder(code)}"
    found = []
    for key, meta in images.items():
        full = (meta.get("sizes") or {}).get("full") or {}
        pixels = (full.get("w") or 0) * (full.get("h") or 0)
        if key.isdigit() and str(meta.get("uploader") or "").startswith("org-"):
            found.append({"kind": "hersteller", "url": f"{base}/{key}.jpg", "pixels": pixels})
        elif key.startswith("front") and meta.get("rev"):
            found.append({"kind": "front", "url": f"{base}/{key}.{meta['rev']}.full.jpg", "pixels": pixels,
                          "lang": key.rpartition("_")[2]})
    rank = {"hersteller": 0, "front": 1}
    found.sort(key=lambda item: (rank[item["kind"]], 0 if item.get("lang") == "de" else 1, -item["pixels"]))
    return found


def fetch_images(code: str) -> dict:
    response = requests.get(f"https://world.openfoodfacts.org/api/v2/product/{code}",
                            params={"fields": "code,images"}, headers=USER_AGENT, timeout=30)
    response.raise_for_status()
    return (response.json().get("product") or {}).get("images") or {}


def fill_holes(alpha: Image.Image) -> Image.Image:
    """Alles, was vom Bildrand aus nicht als Hintergrund erreichbar ist, gehört zur Packung."""
    mask = alpha.point(lambda v: 255 if v > 100 else 0).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    width, height = mask.size
    framed = Image.new("L", (width + 2, height + 2), 0)
    framed.paste(mask, (1, 1))
    ImageDraw.floodfill(framed, (0, 0), 128)
    outside = framed.crop((1, 1, width + 1, height + 1)).point(lambda v: 255 if v == 128 else 0)
    solid = np.array(ImageOps.invert(outside))
    return Image.fromarray(np.maximum(np.array(alpha), solid))


def balance(cutout: Image.Image) -> Image.Image:
    """Gedämpfter Weißabgleich (Gray World) und leichter Kontrast, nur auf der Packung."""
    rgb, alpha = cutout.convert("RGB"), cutout.getchannel("A")
    mean = ImageStat.Stat(rgb, mask=alpha).mean
    target = sum(mean) / 3
    gains = [1 + 0.5 * (target / max(channel, 1) - 1) for channel in mean]
    bands = [band.point(lambda v, g=g: min(255, int(v * g))) for band, g in zip(rgb.split(), gains)]
    out = ImageOps.autocontrast(Image.merge("RGB", bands), cutoff=0.5).convert("RGBA")
    out.putalpha(alpha)
    return out


def studio(photo: Image.Image, session) -> tuple[Image.Image, float]:
    from rembg import remove  # erst hier: schwere Abhängigkeit nur für diesen Job

    photo = ImageOps.exif_transpose(photo).convert("RGB")
    photo.thumbnail((1600, 1600))
    cutout = remove(photo, session=session)
    alpha = fill_holes(cutout.getchannel("A"))
    cutout.putalpha(alpha)
    box = alpha.point(lambda v: 255 if v > 40 else 0).getbbox()
    coverage = float((np.array(alpha) > 40).mean())
    if not box:
        return photo, 0.0
    cutout = balance(cutout.crop(box))
    cutout.thumbnail((int(SIZE * 0.78), int(SIZE * 0.78)), Image.LANCZOS)
    canvas = Image.new("RGBA", (SIZE, SIZE), BACKGROUND + (255,))
    x, y = (SIZE - cutout.width) // 2, (SIZE - cutout.height) // 2 - 12
    shadow = Image.new("L", (SIZE, SIZE), 0)
    shadow_w, shadow_h = int(cutout.width * 0.82), max(14, int(cutout.height * 0.06))
    sx, sy = (SIZE - shadow_w) // 2, y + cutout.height - shadow_h // 2
    shadow.paste(70, (sx, sy, sx + shadow_w, sy + shadow_h))
    shadow = shadow.filter(ImageFilter.GaussianBlur(18)).point(lambda v: v // 2)
    canvas = Image.composite(Image.new("RGBA", (SIZE, SIZE), SHADOW + (255,)), canvas, shadow)
    canvas.alpha_composite(cutout, (x, y))
    return canvas.convert("RGB"), coverage


def contact_sheet(out: Path, codes: list[str]) -> None:
    cell, columns = 260, 4
    rows = max(1, (len(codes) + columns - 1) // columns)
    sheet = Image.new("RGB", (columns * (cell * 2 + 16), rows * cell), (255, 255, 255))
    for index, code in enumerate(codes):
        x, y = (index % columns) * (cell * 2 + 16), (index // columns) * cell
        for offset, name in ((0, "vorher"), (cell, "nachher")):
            image = Image.open(out / f"{code}-{name}.jpg")
            image.thumbnail((cell, cell))
            sheet.paste(image, (x + offset + (cell - image.width) // 2, y + (cell - image.height) // 2))
    sheet.save(out / "kontaktbogen.jpg", quality=85)


def sample_products(per_category: int, limit: int = 60) -> list[dict]:
    """Stichprobe aus dem Katalog: je Kategorie die ersten Artikel mit GTIN."""
    from agent_common import get_supabase_client, load_dotenv

    load_dotenv()
    client = get_supabase_client()
    if client is None:
        raise SystemExit("Supabase-Zugang fehlt für die Stichprobe; PACKSHOT_GTINS setzen.")
    categories = {row["id"]: row["category"] for row in client.table("products").select("id,category").execute().data}
    articles = (client.table("catalog_articles").select("gtin,name,brand_name,product_id")
                .not_.is_("gtin", "null").limit(3000).execute().data)
    picked, counts = [], {}
    for article in articles:
        category = categories.get(article["product_id"], "sonstiges")
        if counts.get(category, 0) < per_category:
            counts[category] = counts.get(category, 0) + 1
            picked.append({**article, "category": category})
    return picked[:limit]


def main() -> None:
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "packshots")
    out.mkdir(parents=True, exist_ok=True)
    codes = [code.strip() for code in os.getenv("PACKSHOT_GTINS", "").split(",") if code.strip()]
    products = [{"gtin": code, "name": ""} for code in codes] or sample_products(int(os.getenv("PACKSHOT_PER_CATEGORY", "2")))
    from rembg import new_session

    session = new_session(MODEL)
    report, done = [], []
    for product in products:
        code = product["gtin"]
        entry = {"gtin": code, "name": product.get("name"), "category": product.get("category")}
        try:
            options = photo_candidates(code, fetch_images(code))
            if not options:
                entry["error"] = "kein Foto"
                report.append(entry)
                continue
            best = options[0]
            raw = requests.get(best["url"], headers=USER_AGENT, timeout=60).content
            photo = Image.open(io.BytesIO(raw))
            before = ImageOps.exif_transpose(photo).convert("RGB")
            before.thumbnail((SIZE, SIZE))
            before.save(out / f"{code}-vorher.jpg", quality=82)
            started = time.monotonic()
            result, coverage = studio(photo, session)
            result.save(out / f"{code}-nachher.jpg", quality=88)
            entry.update({"source": best["kind"], "pixels": best["pixels"], "coverage": round(coverage, 3),
                          "producer_photos": sum(1 for option in options if option["kind"] == "hersteller"),
                          "seconds": round(time.monotonic() - started, 1), "photo_url": best["url"]})
            done.append(code)
        except Exception as error:  # noqa: BLE001 - ein Produkt darf scheitern
            entry["error"] = f"{type(error).__name__}: {error}"[:200]
        report.append(entry)
        print(json.dumps(entry, ensure_ascii=False), flush=True)
        time.sleep(0.7)  # OFF schonen
    if done:
        contact_sheet(out, done)
    (out / "report.json").write_text(json.dumps({"model": MODEL, "products": report}, ensure_ascii=False, indent=1))
    print(f"{len(done)} von {len(products)} Produkten aufbereitet ({MODEL})")


if __name__ == "__main__":
    main()
