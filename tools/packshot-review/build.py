"""Baut die Freigabeseite für KI-Packshots (claude.ai-Artefakt mit db-Fähigkeit).

Eingabe: Ordner mit dem Artefakt „ai-packshots“ (report.json, manifest.json, *-ki.jpg,
*-vorher.jpg) und optional check.json der Schriftprüfung. Ausgabe: index.html, data.json und
Bildbögen s/NN.jpg (je 24 Paare Vorlage | KI-Bild), damit die Seite ohne fremde Bildquellen
auskommt. Verdächtige Bilder stehen vorn.

    python build.py <artefakt-ordner> <ausgabe> [check.json] [lauf-id]
"""
import json
import sys
from pathlib import Path

from PIL import Image

CELL, PER_SHEET = 340, 24
HERE = Path(__file__).resolve().parent


def rank(item: dict) -> tuple:
    check = item.get("check") or {}
    if check.get("tippfehler"):
        return (0, -len(check["tippfehler"]), item["name"])
    if check.get("fehler"):
        return (1, 0, item["name"])
    if not check:
        return (2, 0, item["name"])
    return (3, -len(check.get("unbekannt") or []), item["name"])


def main() -> None:
    source, out = Path(sys.argv[1]), Path(sys.argv[2])
    checks = json.loads(Path(sys.argv[3]).read_text()) if len(sys.argv) > 3 and sys.argv[3] else {}
    run_id = sys.argv[4] if len(sys.argv) > 4 else ""
    report = json.loads(next(source.rglob("report.json")).read_text())
    folder = next(source.rglob("report.json")).parent
    items = []
    for entry in report["items"]:
        ki = folder / f"{entry['key']}-ki.jpg"
        if entry.get("error") or not ki.exists():
            continue
        items.append({"key": entry["key"], "kind": entry["kind"], "name": entry.get("name") or entry["key"],
                      "check": checks.get(entry["key"])})
    items.sort(key=rank)
    (out / "s").mkdir(parents=True, exist_ok=True)
    for start in range(0, len(items), PER_SHEET):
        chunk = items[start:start + PER_SHEET]
        sheet = Image.new("RGB", (CELL * 2, CELL * len(chunk)), (255, 248, 238))
        for row, item in enumerate(chunk):
            for column, suffix in ((0, "vorher"), (1, "ki")):
                path = folder / f"{item['key']}-{suffix}.jpg"
                if not path.exists():
                    continue
                image = Image.open(path).convert("RGB")
                image.thumbnail((CELL, CELL), Image.LANCZOS)
                sheet.paste(image, (column * CELL + (CELL - image.width) // 2, row * CELL + (CELL - image.height) // 2))
            item.update({"sheet": f"s/{start // PER_SHEET:02d}.jpg", "row": row, "rows": len(chunk)})
        sheet.save(out / f"s/{start // PER_SHEET:02d}.jpg", quality=76, optimize=True, progressive=True)
    (out / "data.json").write_text(json.dumps({"run": run_id, "items": items}, ensure_ascii=False))
    (out / "index.html").write_text((HERE / "index.html").read_text())
    size = sum(path.stat().st_size for path in out.rglob("*") if path.is_file())
    print(f"{len(items)} Bilder, {len(list((out / 's').glob('*.jpg')))} Bögen, {size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
