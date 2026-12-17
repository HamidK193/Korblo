#!/usr/bin/env python3
"""Bilder fuer UX v3 (docs/UX_V3_EINFACH.md): Start, Korb und Suche in iPhone-13-Groesse (390 x 844 dp)
und auf einem kleinen Android-Geraet (360 x 740 dp), jeweils oben und gescrollt.

Aufruf: ux_shots.py <universal.apk> <ausgabeordner>. Nutzt die Helfer aus play_screenshots.py.
Ergebnis: <groesse>-<seite>-<n>.png und debug/*.xml (UI-Baeume).
"""
from __future__ import annotations

import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import play_screenshots as ps  # noqa: E402
from play_screenshots import PKG, adb, deeplink, hide_keyboard, shell, shot, tap_text, type_text  # noqa: E402

# Name, Bildschirm in Pixeln, Dichte: 1080 / (443 / 160) = 390 dp, 2338 / 2,77 = 844 dp (iPhone 13);
# 1080 x 2220 bei 480 dpi = 360 x 740 dp (kleines Android-Geraet).
SIZES = (("iphone13", 1080, 2338, 443), ("klein", 1080, 2220, 480))


def set_size(width: int, height: int, dpi: int) -> None:
    shell(f"wm size {width}x{height}")
    shell(f"wm density {dpi}")
    shell(f"am force-stop {PKG}")
    time.sleep(2)
    ps.launch()
    deeplink("")
    time.sleep(6)
    ps.refresh_if_offline()


def pages(out: Path, name: str, height: int, count: int) -> None:
    shot(out, f"{name}-1")
    for index in range(2, count + 1):
        shell(f"input swipe 540 {height * 3 // 4} 540 {height // 4} 400")
        time.sleep(2)
        shot(out, f"{name}-{index}")


def tab(name: str) -> None:
    if not tap_text(name, exact=False, lowest=True, wait=8):
        ps.problems.append(f"Tab {name} nicht gefunden")
    time.sleep(4)


def search(out: Path, prefix: str, height: int) -> None:
    tab("Suche")
    shot(out, f"{prefix}-suche-leer")
    if tap_text("Produkt oder Marke suchen", exact=False):
        type_text("Milch")
        shell("input keyevent 66")
        time.sleep(6)
        hide_keyboard()
    pages(out, f"{prefix}-suche-milch", height, 2)


def main() -> int:
    apk, out = sys.argv[1], Path(sys.argv[2])
    (out / "debug").mkdir(parents=True, exist_ok=True)
    print(adb("install", "-r", apk), flush=True)
    adb("logcat", "-c")
    shell(f"pm grant {PKG} android.permission.POST_NOTIFICATIONS")
    shell("pm disable-user --user 0 com.google.android.apps.nexuslauncher")
    ps.demo_status_bar()
    ps.wait_for_network()

    # Einführung überspringen, Standort per PLZ wie in play_screenshots.py.
    ps.launch()
    tap_text("Überspringen")
    time.sleep(3)
    deeplink("einstellungen/standort")
    if tap_text("PLZ oder Ort", exact=False):
        type_text(ps.PLZ)
    hide_keyboard()
    tap_text("Märkte suchen", lowest=True)
    time.sleep(20)

    (name, width, height, dpi) = SIZES[0]
    set_size(width, height, dpi)
    # Hinweis „Kurze Einführung“ schließen, damit die Bilder den Alltag zeigen (erscheint nur einmal).
    tap_text("Nicht jetzt", wait=6)
    time.sleep(2)
    pages(out, f"{name}-start-leer", height, 3)
    search(out, name, height)
    tab("Korb")
    shot(out, f"{name}-korb-leer")
    ps.fill_basket()
    time.sleep(4)
    pages(out, f"{name}-start", height, 3)
    tab("Korb")
    pages(out, f"{name}-korb", height, 2)

    (name, width, height, dpi) = SIZES[1]
    set_size(width, height, dpi)
    pages(out, f"{name}-start", height, 2)
    tab("Korb")
    pages(out, f"{name}-korb", height, 2)
    search(out, name, height)

    shell("wm size reset")
    shell("wm density reset")
    ps.save_logcat(out)
    (out / "ux.txt").write_text("Hinweise: " + repr(ps.problems) + "\nFehlerbildschirme: " + repr(ps.error_screens))
    print("Hinweise:", ps.problems or "keine", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
