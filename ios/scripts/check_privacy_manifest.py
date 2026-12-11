"""Prüft, ob PrivacyInfo.xcprivacy alle „Required Reason“-APIs nennt, die App und SDKs benutzen.

Apple lehnt Uploads ab (ITMS-91053), wenn eine solche API im Programm steckt, aber im
Datenschutz-Manifest der App fehlt. Werkzeuge dafür laufen nur auf dem Mac; dieses Skript ist
die einfache Linux-Fassung: Es sucht die bekannten Aufrufe im Quelltext.

Aufruf:  python3 ios/scripts/check_privacy_manifest.py [--deps DIR ...]
  ohne --deps:  nur ios/Preisfuchs und ios/Packages/*/Sources
  --deps DIR:   zusätzlich Sources/ der aufgelösten Swift-Pakete in DIR (z. B. .build/checkouts);
                Pakete, die nur für Tests gebraucht werden, stehen in TEST_ONLY.

Fehlt eine Kategorie im Manifest: Exit 1. Liste der APIs:
https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api
"""

from __future__ import annotations

import argparse
import plistlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "Preisfuchs/Resources/PrivacyInfo.xcprivacy"

CATEGORIES = {
    "NSPrivacyAccessedAPICategoryUserDefaults": r"\bUserDefaults\b|@AppStorage\b|NSUserDefaults",
    "NSPrivacyAccessedAPICategoryFileTimestamp": (
        r"\.creationDate\b|\.modificationDate\b|fileModificationDate|contentModificationDateKey|creationDateKey"
        r"|attributesOfItem\b|\bgetattrlist(bulk|at)?\b|\bfgetattrlist\b|\b(f|l)?stat(at)?\("
    ),
    "NSPrivacyAccessedAPICategorySystemBootTime": r"systemUptime|\bmach_absolute_time\b",
    "NSPrivacyAccessedAPICategoryDiskSpace": (
        r"volumeAvailableCapacity|volumeTotalCapacity|systemFreeSize|systemSize\b|\bstatv?fs\("
    ),
    "NSPrivacyAccessedAPICategoryActiveKeyboards": r"activeInputModes",
}

# Werden mit aufgelöst, landen aber nicht in der App (nur Tests der SDKs).
TEST_ONLY = {"swift-snapshot-testing", "Mocker", "swift-custom-dump"}


def declared() -> set[str]:
    data = plistlib.loads(MANIFEST.read_bytes())
    return {entry["NSPrivacyAccessedAPIType"] for entry in data.get("NSPrivacyAccessedAPITypes", [])}


def scan(paths: list[Path]) -> dict[str, list[str]]:
    found: dict[str, list[str]] = {}
    for base in paths:
        for file in sorted(base.rglob("*")):
            if file.suffix not in {".swift", ".m", ".h", ".c", ".mm"} or "Tests" in file.parts:
                continue
            text = file.read_text(errors="ignore")
            for category, pattern in CATEGORIES.items():
                match = re.search(pattern, text)
                if match:
                    line = text.count("\n", 0, match.start()) + 1
                    found.setdefault(category, []).append(f"{file}:{line} ({match.group(0)})")
    return found


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--deps", nargs="*", default=[], type=Path)
    args = parser.parse_args()

    paths = [ROOT / "Preisfuchs", *sorted((ROOT / "Packages").glob("*/Sources"))]
    for deps in args.deps:
        for package in sorted(p for p in deps.iterdir() if p.is_dir()):
            if package.name not in TEST_ONLY and (package / "Sources").is_dir():
                paths.append(package / "Sources")

    have = declared()
    found = scan(paths)
    missing = sorted(set(found) - have)
    print(f"Manifest nennt: {', '.join(sorted(have)) or '–'}")
    for category, hits in sorted(found.items()):
        state = "fehlt im Manifest" if category in missing else "ok"
        print(f"- {category}: {state}")
        for hit in hits[:5]:
            print(f"    {hit}")
        if len(hits) > 5:
            print(f"    … und {len(hits) - 5} weitere")
    unused = sorted(have - set(found))
    if unused:
        print(f"Hinweis: im Manifest, aber nicht gefunden: {', '.join(unused)}")
    if missing:
        print(f"FEHLER: {len(missing)} Kategorie(n) fehlen in {MANIFEST.relative_to(ROOT.parent)}.")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
