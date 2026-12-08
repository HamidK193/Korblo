"""Freigabe von KI-Packshots im Chat (der Betreiber kann die Claude-Artefakt-Seite nicht öffnen).

1. Übersicht bauen: verdächtige Bilder nummeriert als kleine HTML-Seiten (je < 500 KB, Bilder
   eingebettet), dazu nummern.json (Nummer → GTIN) und eine Zusammenfassung.

       python chat_review.py sheets <lauf-ordner> <check.json> <lauf-id> <ausgabe-ordner>

2. Freigabe schreiben: unauffällige Bilder automatisch, verdächtige nur mit Nummer in --mit.

       python chat_review.py apply <lauf-ordner> <check.json> <lauf-id> <ausgabe-ordner> [--mit 3,7,12-15]
                                   [--manifest-lauf <id des Start-Laufs>]

   Ergänzt data/ai_packshots_approved.json (GTIN → Lauf); bestehende Einträge anderer Läufe
   bleiben, eine GTIN aus diesem Lauf ersetzt einen älteren Eintrag.
"""
from __future__ import annotations

import base64
import html
import importlib.util
import io
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
APPROVED = ROOT / "data" / "ai_packshots_approved.json"
KERNEL = ROOT / "backend" / "jobs" / "kaggle" / "ai_packshot_kernel.py"  # Regeln an einer Stelle
PAGE_LIMIT = 480_000


def kernel_verdict():
    spec = importlib.util.spec_from_file_location("check_kernel", KERNEL)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.verdict


def load(folder: Path, check_path: Path) -> tuple[list[dict], dict]:
    """Bilder des Laufs und Prüfergebnis. Liegt namen.json (GTIN → Katalogname) neben check.json,
    wird das Urteil mit der aktuellen Regel und beiden Namen neu berechnet (die abgeschriebenen
    Wörter bleiben, nur die Bewertung ändert sich)."""
    report = json.loads(next(folder.rglob("report.json")).read_text())
    items = [item for item in report["items"] if item.get("kind") == "artikel" and not item.get("error")
             and next(folder.rglob(f"{item['key']}-ki.jpg"), None)]
    checks = json.loads(check_path.read_text())
    names_path = check_path.with_name("namen.json")
    names = json.loads(names_path.read_text()) if names_path.exists() else {}
    verdict = kernel_verdict()
    for item in items:
        check = checks.get(item["key"])
        if check and not check.get("fehler") and "ki" in check and "vorher" in check:
            typos, unknown = verdict(check["ki"], check["vorher"], [item.get("name") or "", names.get(item["key"], "")])
            check.update({"ok": not typos and not check.get("bild"), "tippfehler": typos, "unbekannt": unknown})
    return items, checks


def problems(check: dict | None) -> list[str]:
    if check is None:
        return ["nicht geprüft"]
    if check.get("fehler"):
        return ["Prüfung fehlgeschlagen"]
    return list(check.get("bild") or []) + list(check.get("tippfehler") or [])


def thumb(path: Path | None, side: int) -> str:
    if path is None:
        return ""
    image = Image.open(path).convert("RGB")
    image.thumbnail((side, side), Image.LANCZOS)
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=62, optimize=True)
    return "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode()


STYLE = """
body{margin:0;padding:10px;font-family:var(--font-sans,system-ui,sans-serif);background:var(--background,#fff);color:var(--foreground,#171717)}
p{font-size:13px;color:var(--muted-foreground,#666);margin:0 0 8px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.c{border:1px solid var(--border,#e5e5e5);border-radius:var(--radius,8px);overflow:hidden;background:var(--card,#fff);color:var(--card-foreground,#171717)}
.im{position:relative;background:#fff}.im img.ki{width:100%;aspect-ratio:1;object-fit:contain;display:block}
.im img.vo{position:absolute;right:4px;bottom:4px;width:34%;aspect-ratio:1;object-fit:cover;border:2px solid #fff;border-radius:4px;box-shadow:0 1px 3px rgba(0,0,0,.3)}
.n{position:absolute;left:4px;top:4px;background:rgba(36,22,38,.82);color:#fff;font-weight:700;font-size:13px;padding:1px 7px;border-radius:99px}
.t{padding:5px 7px;font-size:11.5px;line-height:1.3}.f{color:var(--destructive,#c0392b)}
"""


def sheets(folder: Path, check_path: Path, run_id: str, out: Path) -> None:
    items, checks = load(folder, check_path)
    flagged = [item for item in items if problems(checks.get(item["key"]))]
    # Echte Tippfehler-Verdachte zuerst, dann Mengen, dann „keine Schrift“, dann Ungeprüfte.
    def rank(item: dict) -> tuple:
        found = problems(checks.get(item["key"]))
        return (any(not p.startswith(("Menge", "keine", "nicht", "Prüfung")) for p in found) is False,
                any(p.startswith("Menge") for p in found) is False, item["key"])
    flagged.sort(key=rank)
    out.mkdir(parents=True, exist_ok=True)
    numbers, pages, cards, size = {}, [], [], 0
    for number, item in enumerate(flagged, 1):
        key = item["key"]
        numbers[str(number)] = key
        before = next(folder.rglob(f"{key}-vorher.jpg"), None)
        card = (f'<div class="c"><div class="im"><img class="ki" src="{thumb(next(folder.rglob(f"{key}-ki.jpg")), 190)}" alt="">'
                + (f'<img class="vo" src="{thumb(before, 90)}" alt="">' if before else "")
                + f'<span class="n">{number}</span></div><div class="t">{html.escape(item.get("name") or key)[:70]}'
                + f'<div class="f">{html.escape(", ".join(problems(checks.get(key))))[:80]}</div></div></div>')
        if cards and size + len(card) > PAGE_LIMIT:
            pages.append(cards)
            cards, size = [], 0
        cards.append(card)
        size += len(card)
    if cards:
        pages.append(cards)
    names = []
    for index, page in enumerate(pages, 1):
        first, last = page[0].split('class="n">')[1].split("<")[0], page[-1].split('class="n">')[1].split("<")[0]
        name = f"ki-pruefung-{run_id}-{index:02d}.html"
        (out / name).write_text(
            f'<!doctype html><html><head><meta charset="utf-8"><style>{STYLE}</style></head><body>'
            f"<p>Nr. {first}–{last}: großes Bild = KI-Bild, kleines Bild = Originalfoto, rot = Fund der Textprüfung.</p>"
            f'<div class="grid">{"".join(page)}</div></body></html>')
        names.append((name, first, last))
    (out / f"nummern-{run_id}.json").write_text(json.dumps(numbers, indent=1))
    print(json.dumps({"bilder": len(items), "unauffaellig": len(items) - len(flagged), "verdaechtig": len(flagged),
                      "seiten": names}, ensure_ascii=False, indent=1))


def parse_numbers(text: str) -> set[str]:
    chosen: set[str] = set()
    for part in filter(None, (piece.strip() for piece in text.split(","))):
        if "-" in part:
            start, end = (int(value) for value in part.split("-", 1))
            chosen.update(str(value) for value in range(start, end + 1))
        else:
            chosen.add(str(int(part)))
    return chosen


def apply(folder: Path, check_path: Path, run_id: str, out: Path, include: str, manifest_run: str = "") -> None:
    items, checks = load(folder, check_path)
    numbers = json.loads((out / f"nummern-{run_id}.json").read_text())
    extra = {numbers[number] for number in parse_numbers(include)}
    data = json.loads(APPROVED.read_text())
    added = 0
    for item in items:
        key = item["key"]
        if key.isdigit() and (not problems(checks.get(key)) or key in extra):
            data["approved"][key] = {"run": int(run_id), "model": "flux2-klein-4b"}
            if manifest_run:
                data["approved"][key]["manifest_run"] = int(manifest_run)
            added += 1
    data["approved"] = dict(sorted(data["approved"].items()))
    APPROVED.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    print(f"{added} Bilder aus Lauf {run_id} freigegeben ({len(extra)} davon verdächtig, aber gewählt); "
          f"zusammen {len(data['approved'])}")


if __name__ == "__main__":
    if len(sys.argv) < 6 or sys.argv[1] not in ("sheets", "apply"):
        raise SystemExit(__doc__)
    command, folder, check_file, run, output = sys.argv[1:6]
    if command == "sheets":
        sheets(Path(folder), Path(check_file), run, Path(output))
    else:
        include = sys.argv[sys.argv.index("--mit") + 1] if "--mit" in sys.argv else ""
        manifest = sys.argv[sys.argv.index("--manifest-lauf") + 1] if "--manifest-lauf" in sys.argv else ""
        apply(Path(folder), Path(check_file), run, Path(output), include, manifest)
