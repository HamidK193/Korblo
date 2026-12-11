#!/usr/bin/env python3
"""Nimmt Store-Screenshots der Android-App im Emulator auf (nur adb, keine Zusatzpakete).

Aufruf (im laufenden Emulator, z. B. aus .github/workflows/android-screenshots.yml):
    python3 scripts/play_screenshots.py <universal.apk> <ausgabeordner>

Legt <ausgabeordner>/NN-name.png an und unter debug/ je Schritt den UI-Baum (uiautomator),
damit sich der Ablauf anpassen laesst, wenn sich Texte in der App aendern. Ein fehlender
Schritt bricht nicht ab; am Ende stehen alle Hinweise im Log.
"""

from __future__ import annotations

import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

PKG = "de.korblo.app"
PLZ, CITY, QUERY = "70173", "Stuttgart", "Butter"
BOUNDS = re.compile(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]")
problems: list[str] = []


def adb(*args: str, out: bool = False) -> str:
    result = subprocess.run(["adb", *args], capture_output=True, text=not out, check=False)
    if result.returncode != 0:
        print("adb", *args, "->", result.returncode, result.stderr, flush=True)
    return result.stdout


def shell(cmd: str) -> str:
    return adb("shell", cmd)


def dump() -> ET.Element | None:
    for _ in range(3):
        shell("uiautomator dump /sdcard/ui.xml >/dev/null 2>&1")
        raw = adb("exec-out", "cat /sdcard/ui.xml")
        try:
            return ET.fromstring(raw)
        except ET.ParseError:
            time.sleep(1)
    return None


def nodes(root: ET.Element | None):
    if root is None:
        return
    for node in root.iter("node"):
        match = BOUNDS.match(node.get("bounds", ""))
        if not match:
            continue
        x1, y1, x2, y2 = map(int, match.groups())
        if x2 <= x1 or y2 <= y1:
            continue
        labels = [node.get(k, "") for k in ("text", "content-desc", "hint")]
        yield node, labels, ((x1 + x2) // 2, (y1 + y2) // 2)


def find(text: str, exact: bool, lowest: bool) -> tuple[int, int] | None:
    hits = []
    for _node, labels, center in nodes(dump()):
        for label in labels:
            if (label == text) if exact else (text.lower() in label.lower()):
                hits.append(center)
                break
    if not hits:
        return None
    return max(hits, key=lambda c: c[1]) if lowest else min(hits, key=lambda c: c[1])


def tap_text(text: str, *, exact: bool = True, lowest: bool = False, wait: float = 20) -> bool:
    deadline = time.time() + wait
    while time.time() < deadline:
        center = find(text, exact, lowest)
        if center:
            shell(f"input tap {center[0]} {center[1]}")
            time.sleep(1.5)
            return True
        time.sleep(2)
    problems.append(f"nicht gefunden: {text!r}")
    print("nicht gefunden:", text, flush=True)
    return False


def type_text(value: str) -> None:
    shell("input text " + value.replace(" ", "%s"))
    time.sleep(0.8)


def hide_keyboard() -> None:
    shell("input keyevent 111")  # ESCAPE schliesst die Tastatur, ohne zurueck zu navigieren
    time.sleep(1)


def deeplink(path: str) -> None:
    shell(f"am start -W -a android.intent.action.VIEW -d korblo://{path} {PKG}")
    time.sleep(5)


def shot(out: Path, name: str) -> None:
    time.sleep(2)
    (out / f"{name}.png").write_bytes(adb("exec-out", "screencap -p", out=True))
    root = dump()
    if root is not None:
        (out / "debug" / f"{name}.xml").write_bytes(ET.tostring(root, encoding="utf-8"))
    print("aufgenommen:", name, flush=True)


def demo_status_bar() -> None:
    # Saubere Statusleiste: 10:00 Uhr, volles WLAN und Akku, keine Benachrichtigungen.
    shell("settings put global sysui_demo_allowed 1")
    for extra in (
        "-e command enter",
        "-e command clock -e hhmm 1000",
        "-e command network -e wifi show -e level 4 -e mobile hide",
        "-e command battery -e level 100 -e plugged false",
        "-e command notifications -e visible false",
    ):
        shell(f"am broadcast -a com.android.systemui.demo {extra}")


def main() -> int:
    apk, out = sys.argv[1], Path(sys.argv[2])
    (out / "debug").mkdir(parents=True, exist_ok=True)

    adb("install", "-r", apk)
    shell(f"pm grant {PKG} android.permission.POST_NOTIFICATIONS")
    demo_status_bar()
    shell(f"monkey -p {PKG} -c android.intent.category.LAUNCHER 1")
    time.sleep(15)

    shot(out, "01-einfuehrung")
    tap_text("Überspringen")
    time.sleep(3)

    # Standort per PLZ (wie ein Nutzer ohne GPS), dann sucht die App Maerkte in der Naehe.
    deeplink("einstellungen/standort")
    if tap_text("PLZ"):
        type_text(PLZ)
    if tap_text("Ort"):
        type_text(CITY)
    hide_keyboard()
    shot(out, "debug-standort")
    tap_text("Speichern", lowest=True)
    time.sleep(20)
    shot(out, "debug-nach-speichern")

    deeplink("")
    time.sleep(8)
    shot(out, "02-start")

    if tap_text("Suche", lowest=True):
        time.sleep(3)
        if tap_text("Produkt oder Marke suchen", exact=False):
            type_text(QUERY)
            shell("input keyevent 66")
            time.sleep(8)
            hide_keyboard()
        shot(out, "03-suche")
        # Erstes Ergebnis unterhalb des Suchfelds oeffnen.
        hits = [c for _n, labels, c in nodes(dump())
                if any(QUERY.lower() in l.lower() for l in labels) and c[1] > 500]
        if hits:
            x, y = min(hits, key=lambda c: c[1])
            shell(f"input tap {x} {y}")
            time.sleep(8)
            shot(out, "04-produkt")
            shell("input keyevent 4")
            time.sleep(3)
        else:
            problems.append("kein Suchergebnis zum Oeffnen")

    if tap_text("Angebote", lowest=True):
        time.sleep(8)
        shot(out, "05-angebote")
    if tap_text("Liste", lowest=True):
        time.sleep(6)
        shot(out, "06-liste")
    if tap_text("Profil", lowest=True):
        time.sleep(4)
        shot(out, "07-profil")

    print("Hinweise:", problems or "keine", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
