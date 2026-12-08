"""KI-Produktbilder über eine Gratis-GPU auf Kaggle (Prototyp, läuft in GitHub Actions).

1. Manifest bauen: für Markenartikel das beste Open-Food-Facts-Foto als Vorlage, für Basics
   eine neutrale Bildbeschreibung ohne Marke.
2. `kaggle/ai_packshot_kernel.py` mit dem Manifest als privates Kaggle-Script hochladen
   (GPU, Internet für Modell- und Foto-Download) und auf das Ende warten.
3. Ergebnis herunterladen, Kontaktbogen bauen. In die Datenbank wird nichts geschrieben.

Braucht KAGGLE_API_TOKEN und KAGGLE_USERNAME (GitHub-Secrets).
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from pathlib import Path

import requests
from PIL import Image

from packshot_studio import USER_AGENT, photo_candidates

HERE = Path(__file__).resolve().parent
KERNEL_TEMPLATE = HERE / "kaggle" / "ai_packshot_kernel.py"
PRODUCT_TYPES = HERE.parent.parent / "data" / "product_types.json"
MODEL = "flux2-klein-4b"

# Neutrale Motive für Basics: keine Marke, keine Schrift.
BASIC_SUBJECTS = {
    "milk_35": "a plain white 1 litre milk carton with a simple light blue band",
    "milk_15": "a plain white 1 litre milk carton with a simple light green band",
    "butter_250": "a 250 gram block of butter in plain golden foil wrapping",
    "eggs_10": "a closed grey cardboard egg carton with three brown eggs in front of it",
    "bananas_1kg": "a bunch of ripe yellow bananas",
    "tomatoes_500": "a small pile of ripe red vine tomatoes",
    "oats_500": "a plain kraft paper bag of rolled oats with a small heap of oats in front",
    "apples_1kg": "four fresh red and yellow apples",
    "yogurt_500": "a plain white 500 gram yogurt cup without label",
}


def off_product(code: str) -> dict:
    response = requests.get(f"https://world.openfoodfacts.org/api/v2/product/{code}",
                            params={"fields": "code,product_name,brands,quantity,images"},
                            headers=USER_AGENT, timeout=30)
    response.raise_for_status()
    return response.json().get("product") or {}


def build_manifest(gtins: list[str], basics: list[str]) -> dict:
    items = []
    for code in gtins:
        product = off_product(code)
        options = photo_candidates(code, product.get("images") or {})
        if not options:
            print(f"{code}: kein Foto, übersprungen", flush=True)
            continue
        name = " ".join(part for part in (product.get("brands", "").split(",")[0], product.get("product_name"),
                                          product.get("quantity")) if part)
        items.append({"key": code, "kind": "artikel", "name": name, "photo_url": options[0]["url"]})
        time.sleep(0.5)
    types = {entry["id"]: entry["name"] for entry in json.loads(PRODUCT_TYPES.read_text())["types"]}
    for type_id in basics:
        if type_id not in BASIC_SUBJECTS:
            print(f"{type_id}: kein Motiv hinterlegt, übersprungen", flush=True)
            continue
        items.append({"key": type_id, "kind": "basic", "name": types.get(type_id, type_id),
                      "subject": BASIC_SUBJECTS[type_id]})
    return {"model": MODEL, "items": items}


def kaggle(*args: str) -> str:
    result = subprocess.run(["kaggle", *args], capture_output=True, text=True)
    output = (result.stdout + result.stderr).strip()
    if result.returncode != 0:
        raise SystemExit(f"kaggle {' '.join(args[:2])} fehlgeschlagen: {output[-800:]}")
    return output


def push(manifest: dict, user: str, machine: str, work: Path) -> str:
    slug = "korblo-ai-packshots"
    kernel_dir = work / "kernel"
    kernel_dir.mkdir(parents=True, exist_ok=True)
    source = KERNEL_TEMPLATE.read_text()
    marker = "MANIFEST = {}  # wird beim Hochladen ersetzt"
    if marker not in source:
        raise SystemExit("Manifest-Platzhalter im Kernel fehlt")
    payload = json.dumps(manifest, ensure_ascii=False)
    (kernel_dir / "packshots.py").write_text(source.replace(marker, f"MANIFEST = json.loads({payload!r})"))
    metadata = {
        "id": f"{user}/{slug}", "title": slug, "code_file": "packshots.py", "language": "python",
        "kernel_type": "script", "is_private": True, "enable_gpu": True, "enable_internet": True,
        "machine_shape": machine, "dataset_sources": [], "competition_sources": [],
        "kernel_sources": [], "model_sources": [],
    }
    (kernel_dir / "kernel-metadata.json").write_text(json.dumps(metadata, indent=1))
    print(kaggle("kernels", "push", "-p", str(kernel_dir)), flush=True)
    return f"{user}/{slug}"


def wait(kernel_id: str, run_minutes: int, queue_minutes: int = 240) -> str:
    """Wartet auf das Ende des Kaggle-Laufs; liefert "complete", "error" oder "timeout".

    Die Gratis-GPUs haben eine Warteschlange: Wartezeit dort zählt nicht zur Laufzeit.
    """
    queue_deadline = time.monotonic() + queue_minutes * 60
    run_deadline = None
    last = ""
    time.sleep(30)
    while True:
        status = kaggle("kernels", "status", kernel_id).lower()
        if status != last:
            print(time.strftime("%H:%M:%S"), status, flush=True)
            last = status
        if "complete" in status:
            return "complete"
        if "error" in status or "cancel" in status:
            return "error"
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
    if os.getenv("PACKSHOT_MODE") == "fetch":
        # Nur das Ergebnis des letzten Kaggle-Laufs abholen, nichts neu starten.
        kernel_id = f"{user}/korblo-ai-packshots"
        status = kaggle("kernels", "status", kernel_id).lower()
        print(status, flush=True)
        status = "complete" if "complete" in status else "error" if "error" in status else status
    else:
        manifest = build_manifest(split("PACKSHOT_GTINS"), split("PACKSHOT_BASICS"))
        budget = int(os.getenv("KAGGLE_BUDGET_MINUTES", "40"))
        manifest["budget_minutes"] = budget  # Kernel beendet sich danach selbst
        (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
        print(f"{len(manifest['items'])} Bilder werden auf Kaggle erzeugt ({MODEL})", flush=True)
        kernel_id = push(manifest, user, os.getenv("KAGGLE_MACHINE", "NvidiaTeslaT4"), work)
        status = wait(kernel_id, budget + 15)
    print(kaggle("kernels", "output", kernel_id, "-p", str(out)), flush=True)
    for log in out.rglob("*.log"):  # Kaggle-Protokoll, auch bei Fehlern
        print(f"--- {log.name} (Ende) ---\n{log.read_text(errors='replace')[-6000:]}", flush=True)
    report = next(out.rglob("report.json"), None)
    items = json.loads(report.read_text()).get("items", []) if report else []
    contact_sheet(out, {"items": items})
    print(report.read_text() if report else "Kein report.json im Kaggle-Ergebnis")
    if status != "complete":
        raise SystemExit(f"Kaggle-Lauf: {status}")


if __name__ == "__main__":
    main()
