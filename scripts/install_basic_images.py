"""Legt freigegebene KI-Bilder der Basics (Produkttypen ohne Marke) in App und Website ab.

Basics haben keine GTIN und laufen darum nicht über die Datenbank (ai_packshots), sondern
werden fest mitgeliefert:
- web/public/ki-basics/<id>.jpg   und   web/src/kiBasics.ts
- mobile/assets/images/ki-basics/<id>.jpg   und   mobile/src/data/ki-basics.ts
- web/public/ki-basics/manifest.json (Prüfsummen; die Android-App lädt geänderte oder neue Bilder
  darüber von korblo.de nach, ohne neue App-Version)
- ios/Preisfuchs/Resources/KIBasics.xcassets/ki-basic-<id>.imageset (iPhone-App)

    python scripts/install_basic_images.py <ordner mit <id>-ki.jpg> [id ...]
    python scripts/install_basic_images.py --sync-ios

Ohne ids werden alle Basics-Bilder im Ordner übernommen. Bereits abgelegte Bilder bleiben,
die Listen in den .ts-Dateien und der iPhone-Bildkatalog entstehen jedes Mal neu aus den Dateien.
--sync-ios baut nur den iPhone-Bildkatalog aus den schon abgelegten Bildern neu.
"""
from __future__ import annotations

import hashlib
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TYPES = {entry["id"] for entry in json.loads((ROOT / "data" / "product_types.json").read_text())["types"]}
WEB_DIR = ROOT / "web" / "public" / "ki-basics"
APP_DIR = ROOT / "mobile" / "assets" / "images" / "ki-basics"
IOS_CATALOG = ROOT / "ios" / "Preisfuchs" / "Resources" / "KIBasics.xcassets"
IOS_PREFIX = "ki-basic-"
SIDE = 480


def install(folder: Path, ids: list[str]) -> None:
    from PIL import Image

    wanted = ids or sorted(path.name.removesuffix("-ki.jpg") for path in folder.rglob("*-ki.jpg")
                           if path.name.removesuffix("-ki.jpg") in TYPES)
    for type_id in wanted:
        if type_id not in TYPES:
            raise SystemExit(f"{type_id}: kein Produkttyp aus data/product_types.json")
        source = next(folder.rglob(f"{type_id}-ki.jpg"), None)
        if source is None:
            raise SystemExit(f"{type_id}: kein Bild im Ordner")
        image = Image.open(source).convert("RGB")
        image.thumbnail((SIDE, SIDE), Image.LANCZOS)
        for target in (WEB_DIR, APP_DIR):
            target.mkdir(parents=True, exist_ok=True)
            image.save(target / f"{type_id}.jpg", "JPEG", quality=82, optimize=True, progressive=True)
    write_indexes()
    print(f"{len(wanted)} Basics-Bilder abgelegt, zusammen {len(installed())}")


def installed() -> list[str]:
    return sorted(path.stem for path in WEB_DIR.glob("*.jpg") if path.stem in TYPES and (APP_DIR / path.name).exists())


def short_hash(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:12]


def write_indexes() -> None:
    ids = installed()
    manifest = {"version": 1, "images": {type_id: short_hash(WEB_DIR / f"{type_id}.jpg") for type_id in ids}}
    (WEB_DIR / "manifest.json").write_text(json.dumps(manifest, indent=1, sort_keys=True) + "\n")
    header = "// Erzeugt von scripts/install_basic_images.py, nicht von Hand ändern.\n"
    (ROOT / "web" / "src" / "kiBasics.ts").write_text(
        header + "// Basics mit freigegebenem KI-Bild unter public/ki-basics/<id>.jpg.\n"
        + "export const KI_BASIC_IDS: ReadonlySet<string> = new Set([\n"
        + "".join(f'  "{type_id}",\n' for type_id in ids) + "]);\n\n"
        + "export function kiBasicImageUrl(id: string): string | undefined {\n"
        + "  return KI_BASIC_IDS.has(id) ? `${import.meta.env.BASE_URL}ki-basics/${id}.jpg` : undefined;\n"
        + "}\n")
    (ROOT / "mobile" / "src" / "data" / "ki-basics.ts").write_text(
        header + "// Basics mit freigegebenem KI-Bild (assets/images/ki-basics/<id>.jpg).\n"
        + "// require() liefert die Asset-Nummer des Bundlers.\n"
        + "export const KI_BASIC_IMAGES: Readonly<Record<string, number>> = {\n"
        + "".join(f"  {type_id}: require('@/assets/images/ki-basics/{type_id}.jpg'),\n" for type_id in ids)
        + "};\n\n"
        + "// Prüfsummen der eingebauten Bilder; weicht korblo.de/ki-basics/manifest.json ab, lädt die App\n"
        + "// das neue Bild nach (src/lib/ki-basic-images.ts).\n"
        + "export const KI_BASIC_HASHES: Readonly<Record<string, string>> = {\n"
        + "".join(f"  {type_id}: '{short_hash(APP_DIR / f'{type_id}.jpg')}',\n" for type_id in ids)
        + "};\n")
    write_ios_catalog(ids)


def write_ios_catalog(ids: list[str]) -> None:
    """Bildsätze „ki-basic-<id>“ für die iPhone-App (ProductImage.swift, BasicImage)."""
    info = {"info": {"author": "xcode", "version": 1}}
    IOS_CATALOG.mkdir(parents=True, exist_ok=True)
    (IOS_CATALOG / "Contents.json").write_text(json.dumps(info, indent=2) + "\n")
    for stale in IOS_CATALOG.glob(f"{IOS_PREFIX}*.imageset"):
        if stale.name.removeprefix(IOS_PREFIX).removesuffix(".imageset") not in ids:
            shutil.rmtree(stale)
    for type_id in ids:
        image_set = IOS_CATALOG / f"{IOS_PREFIX}{type_id}.imageset"
        image_set.mkdir(exist_ok=True)
        shutil.copyfile(APP_DIR / f"{type_id}.jpg", image_set / f"{type_id}.jpg")
        contents = {"images": [{"filename": f"{type_id}.jpg", "idiom": "universal"}], **info}
        (image_set / "Contents.json").write_text(json.dumps(contents, indent=2) + "\n")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    if sys.argv[1] == "--sync-ios":
        write_ios_catalog(installed())
        print(f"{len(installed())} Basics-Bilder im iPhone-Bildkatalog")
    else:
        install(Path(sys.argv[1]), sys.argv[2:])
