"""Minutenbilanz und Release-Archiv für unabhängig erzeugte Studiofotos.

Die Eingabe enthält nur Ergebnisse eines Laufs. Originalvorlagen bleiben lokal.
Freigabe erfolgt je Artikel nach Sichtprüfung, bevor das Archiv erstellt wird.
"""
from __future__ import annotations

import argparse
import io
import json
import math
import os
import re
import ssl
import zipfile
from contextlib import closing
from http.client import HTTPException, HTTPSConnection
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from uuid import UUID

from PIL import Image, ImageOps


def load_batch(path: Path) -> dict:
    batch = json.loads(path.read_text(encoding="utf-8"))
    if not re.fullmatch(r"studio-[a-z0-9-]+", batch["run"]):
        raise ValueError("Laufkennung muss mit studio- beginnen")
    ids = set()
    for item in batch["items"]:
        article_id = UUID(item["article_id"])
        if article_id in ids or str(article_id) != item["article_id"]:
            raise ValueError(f"Doppelte oder ungültige Artikel-ID: {article_id}")
        ids.add(article_id)
        seconds = item.get("generated_seconds")
        if seconds is not None and (not math.isfinite(seconds) or seconds < 0):
            raise ValueError(f"Ungültige Erzeugungsdauer für {article_id}")
        if item.get("decision") not in (None, "approved", "rejected"):
            raise ValueError(f"Unbekannte Entscheidung für {article_id}")
        if item.get("decision") == "approved" and (seconds is None or not item.get("file")):
            raise ValueError(f"Freigabe ohne Bilddatei oder Laufzeit: {article_id}")
    return batch


def minute_report(batch: dict) -> list[dict]:
    times = [item["generated_seconds"] for item in batch["items"] if item.get("generated_seconds") is not None]
    checkpoints = max(1, math.ceil(max(times, default=0) / 60))
    report = []
    previous = 0
    for minute in range(1, checkpoints + 1):
        total = sum(seconds <= minute * 60 for seconds in times)
        report.append({"minute": minute, "neu": total - previous, "erzeugt_gesamt": total})
        previous = total
    return report


def build_archive(batch: dict, directory: Path) -> tuple[Path, dict]:
    approved = [item for item in batch["items"] if item.get("decision") == "approved"]
    if not approved:
        raise ValueError("Keine freigegebenen Bilder")
    destination = directory / f"packshots-{batch['run']}.zip"
    entries = {}
    with io.BytesIO() as data:
        with zipfile.ZipFile(data, "w") as archive:
            for item in approved:
                path = (directory / item["file"]).resolve()
                if path.parent != directory.resolve():
                    raise ValueError(f"Bilddatei muss neben der Laufdatei liegen: {path.name}")
                name = "eigen_" + UUID(item["article_id"]).hex
                with Image.open(path) as source, io.BytesIO() as output:
                    image = ImageOps.exif_transpose(source).convert("RGB")
                    if min(image.size) < 400:
                        raise ValueError(f"Studiofoto ist zu klein: {path.name}")
                    image.save(output, format="JPEG", quality=94, optimize=True)
                    archive.writestr(f"{name}-ki.jpg", output.getvalue())
                entries[name] = {"article_id": item["article_id"], "run": batch["run"], "model": "imagegen"}
        destination.write_bytes(data.getvalue())
    return destination, entries


def live_images(batch: dict, base: str, key: str) -> list[dict]:
    approved = {item["article_id"]: item for item in batch["items"] if item.get("decision") == "approved"}
    if not approved:
        return []
    origin = urlsplit(base.rstrip("/"))
    if (origin.scheme != "https" or not origin.hostname or origin.username is not None
            or origin.path or origin.query or origin.fragment):
        raise ValueError("SUPABASE_URL muss eine HTTPS-Adresse ohne Pfad oder Zugangsdaten sein")
    params = urlencode({"article_id": f"in.({','.join(approved)})",
                        "select": "article_id,image_url,image_thumb_url"})
    checks = []
    # Der Standardkontext prüft Zertifikat und Hostnamen, die Verbindung folgt keinen Weiterleitungen.
    tls = ssl.create_default_context()
    # nosemgrep: python.lang.security.audit.httpsconnection-detected.httpsconnection-detected
    connection = HTTPSConnection(origin.netloc, timeout=15, context=tls)
    with closing(connection):
        connection.request("GET", f"/rest/v1/public_catalog_articles?{params}", headers={"apikey": key})
        with connection.getresponse() as response:
            if response.status != 200:
                raise RuntimeError(f"Katalogabfrage fehlgeschlagen (HTTP {response.status})")
            rows = {row["article_id"]: row for row in json.load(response)}
        for article_id, item in approved.items():
            row = rows.get(article_id, {})
            prefix = f"/storage/v1/object/public/packshots/ki/neutral-eigen_{UUID(article_id).hex}-r{batch['run']}"
            expected = {"image_url": prefix + ".jpg", "image_thumb_url": prefix + "-400.jpg"}
            published = all(row.get(field) == f"https://{origin.netloc}{path}" for field, path in expected.items())
            if published:
                try:
                    for path in expected.values():
                        connection.request("HEAD", path)
                        with connection.getresponse() as response:
                            if response.status != 200 or response.headers.get_content_type() != "image/jpeg":
                                published = False
                except (OSError, HTTPException):
                    connection.close()
                    published = False
            checks.append({"article_id": article_id, "name": item["name"], "live": published})
    return checks


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("report", "bundle", "live"))
    parser.add_argument("batch", type=Path)
    args = parser.parse_args()
    batch = load_batch(args.batch)
    if args.command == "report":
        print(json.dumps(minute_report(batch), ensure_ascii=False))
    elif args.command == "live":
        checks = live_images(batch, os.environ["SUPABASE_URL"], os.environ["SUPABASE_ANON_KEY"])
        print(json.dumps(checks, ensure_ascii=False, indent=2))
        if not all(check["live"] for check in checks):
            raise SystemExit(1)
    else:
        archive, entries = build_archive(batch, args.batch.parent)
        (args.batch.parent / f"{batch['run']}-approved.json").write_text(
            json.dumps(entries, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        print(archive)


if __name__ == "__main__":
    main()
