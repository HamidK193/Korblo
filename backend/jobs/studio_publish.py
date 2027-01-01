"""Reine Studio-Pushes veröffentlichen nur geänderte Freigaben, ohne Speicherbereinigung."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time

import requests

from publish_packshots import BUCKET, download_run, headers, keyed_row, own_images, upload


def refresh(base, key):
    for delay in (0, 5, 15):
        if delay:
            time.sleep(delay)
        response = requests.post(f"{base}/rest/v1/rpc/catalog_search_refresh_images", json={},
                                 headers=headers(key), timeout=60)
        if response.status_code not in (500, 502, 503, 504):
            break
        print(f"Suchindex HTTP {response.status_code}", flush=True)
    response.raise_for_status()
    print(f"Suchindex: {response.json()} Bildkennzeichen aktualisiert")


def publish_changes(base, key, temp):
    old = json.loads(subprocess.check_output(["git", "show", "HEAD^:data/eigene_bilder.json"]))["approved"]
    current = own_images()
    if old.keys() - current.keys():
        raise SystemExit("Zurückgezogene Freigaben erfordern einen getrennten Abgleich")
    rows, links = [], []
    for name, entry in current.items():
        if old.get(name) == entry:
            continue
        article = entry["article_id"]
        if name != "eigen_" + article.replace("-", ""):
            raise ValueError(f"Abweichender Artikelschlüssel: {name}")
        run = str(entry["run"])
        source = download_run(run, temp) / f"{name}-ki.jpg"
        stem = f"ki/neutral-{name}-r{run}"
        paths = {"full": stem + ".jpg", "thumb": stem + "-400.jpg"}
        upload(base, key, source, paths)
        rows.append(keyed_row("key", name, entry, f"{base}/storage/v1/object/public/{BUCKET}/",
                              paths, ("source_gtin",)))
        links.append(dict(article_id=article, gtin=None, photo_gtin=None, neutral_key=name, reason="eigenes_bild"))
    for table, field, data in [("neutral_packshots", "key", rows), ("article_packshot_links", "article_id", links)]:
        if data:
            requests.post(f"{base}/rest/v1/{table}", params={"on_conflict": field}, json=data, timeout=60,
                          headers=headers(key, Prefer="resolution=merge-duplicates,return=minimal")).raise_for_status()
    print(f"{len(rows)} Studiofotos veröffentlicht", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--index-only", action="store_true")
    base = os.environ["SUPABASE_URL"].rstrip("/")
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    if not parser.parse_args().index_only:
        with tempfile.TemporaryDirectory() as folder:
            publish_changes(base, key, Path(folder))
    refresh(base, key)
