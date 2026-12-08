"""Legt freigegebene KI-Bilder der Basics (Produkttypen ohne Marke) in App und Website ab.

Basics haben keine GTIN und laufen darum nicht über die Datenbank (ai_packshots), sondern
werden fest mitgeliefert:
- web/public/ki-basics/<id>.jpg   und   web/src/kiBasics.ts
- mobile/assets/images/ki-basics/<id>.jpg   und   mobile/src/data/ki-basics.ts

    python scripts/install_basic_images.py <ordner mit <id>-ki.jpg> [id ...]

Ohne ids werden alle Basics-Bilder im Ordner übernommen. Bereits abgelegte Bilder bleiben,
die Listen in den .ts-Dateien entstehen jedes Mal neu aus den Dateien.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
TYPES = {entry["id"] for entry in json.loads((ROOT / "data" / "product_types.json").read_text())["types"]}
WEB_DIR = ROOT / "web" / "public" / "ki-basics"
APP_DIR = ROOT / "mobile" / "assets" / "images" / "ki-basics"
SIDE = 480


def install(folder: Path, ids: list[str]) -> None:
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


def write_indexes() -> None:
    ids = installed()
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
        + "};\n")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    install(Path(sys.argv[1]), sys.argv[2:])
