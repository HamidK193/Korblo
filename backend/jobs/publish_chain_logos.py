"""Markt-Logos aus data/chain_logos/ in den öffentlichen Bucket „logos“ legen und chain_logos füllen.

Website, Android- und iPhone-App laden Markt-Logos nur aus der Datenbank (Betreiberentscheidung
12.12.2026). Quelle der Wahrheit ist der Ordner data/chain_logos/: je Kette eine quadratische Datei
<kette>.png (auch .jpg oder .webp, kein SVG), mindestens 132 px Kante, Kennung wie in data/chains.json.
Der Dateiname im Bucket trägt einen Fingerabdruck des Inhalts; ein geändertes Logo bekommt so eine neue
Adresse und die alte bleibt für Geräte mit gespeicherter Liste erreichbar. Fehlt eine Datei, verliert
die Kette ihren Eintrag (die Apps zeigen dann das Kürzel in Kettenfarbe).
"""

from __future__ import annotations

import hashlib
import json
import os
from datetime import datetime, timezone
from pathlib import Path

import requests
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
FOLDER = ROOT / "data" / "chain_logos"
CHAINS = ROOT / "data" / "chains.json"
BUCKET = "logos"
TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp"}
MIN_SIDE = 132


def headers(key: str, **extra: str) -> dict:
    return {"apikey": key, "Authorization": f"Bearer {key}", **extra}


def known_chains() -> set[str]:
    return {chain["id"] for chain in json.loads(CHAINS.read_text(encoding="utf-8"))["chains"]}


def storage_path(chain_id: str, content: bytes, suffix: str) -> str:
    return f"{chain_id}-{hashlib.sha256(content).hexdigest()[:10]}{suffix}"


def logo_files(folder: Path, known: set[str]) -> dict[str, Path]:
    """Je Kette die Logo-Datei; bricht bei unbekannter Kette, falschem Format oder Maß ab."""
    result: dict[str, Path] = {}
    for file in sorted(folder.iterdir()):
        if file.name.startswith("."):
            continue
        chain_id, suffix = file.stem, file.suffix.lower()
        if suffix not in TYPES:
            raise SystemExit(f"{file.name}: nur PNG, JPEG oder WebP")
        if chain_id not in known:
            raise SystemExit(f"{file.name}: Kette fehlt in data/chains.json")
        if chain_id in result:
            raise SystemExit(f"{file.name}: zweites Logo für {chain_id}")
        with Image.open(file) as image:
            width, height = image.size
        if width != height or width < MIN_SIDE:
            raise SystemExit(f"{file.name}: {width} × {height} px, gebraucht quadratisch ab {MIN_SIDE} px")
        result[chain_id] = file
    return result


def main() -> None:
    base, key = os.environ["SUPABASE_URL"].rstrip("/"), os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    files = logo_files(FOLDER, known_chains())
    rest = f"{base}/rest/v1/chain_logos"
    response = requests.get(rest, params={"select": "chain_id,logo_url"}, headers=headers(key), timeout=60)
    response.raise_for_status()
    live = {row["chain_id"]: row["logo_url"] for row in response.json()}

    changed = []
    for chain_id, file in files.items():
        content, suffix = file.read_bytes(), file.suffix.lower()
        path = storage_path(chain_id, content, suffix)
        url = f"{base}/storage/v1/object/public/{BUCKET}/{path}"
        if live.get(chain_id) == url:
            continue
        requests.post(f"{base}/storage/v1/object/{BUCKET}/{path}", data=content, timeout=60,
                      headers=headers(key, **{"Content-Type": TYPES[suffix], "x-upsert": "true",
                                              "Cache-Control": "max-age=31536000"})).raise_for_status()
        changed.append({"chain_id": chain_id, "logo_url": url,
                        "updated_at": datetime.now(timezone.utc).isoformat()})
    if changed:
        requests.post(rest, params={"on_conflict": "chain_id"}, json=changed, timeout=60,
                      headers=headers(key, Prefer="resolution=merge-duplicates,return=minimal")).raise_for_status()
    removed = sorted(set(live) - set(files))
    if removed:
        requests.delete(rest, params={"chain_id": f"in.({','.join(removed)})"}, timeout=60,
                        headers=headers(key, Prefer="return=minimal")).raise_for_status()
    print(f"Markt-Logos: {len(files)} Ketten, {len(changed)} neu oder geändert, {len(removed)} entfernt.")


if __name__ == "__main__":
    main()
