#!/usr/bin/env python3
"""Rundgang durch die ganze Android-App im CI-Emulator, als Grundlage fuer UX- und Tempo-Pruefungen.

Nimmt jede Seite auf (auch Unterseiten, gescrollt, Dunkelmodus, grosse Systemschrift), misst die
Bildrate beim Wechsel der Tabs (dumpsys gfxinfo) und filmt Tabwechsel und Hell/Dunkel-Wechsel.
Aus jedem Film entsteht ein Kontaktbogen (10 Bilder/s), auf dem Haenger und Flackern sichtbar sind.

Aufruf: app_tour.py <universal.apk> <ausgabeordner>. Nutzt die Helfer aus play_screenshots.py.
Ergebnis: PNGs, debug/*.xml (UI-Baeume), perf/*.txt (gfxinfo), video/*.png (Kontaktboegen),
debug/logcat.txt und tour.txt (Protokoll mit Zeiten).
"""
from __future__ import annotations

import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import play_screenshots as ps  # noqa: E402
from play_screenshots import PKG, adb, deeplink, hide_keyboard, shell, shot, tap_text, type_text  # noqa: E402

TABS = ("Start", "Suche", "Angebote", "Korb", "Profil")
SUBPAGES = (
    "einstellungen/standort", "einstellungen/maerkte", "einstellungen/mitteilungen",
    "einstellungen/datenschutz", "einstellungen/datenquellen", "einstellungen/hilfe",
    "einstellungen/rechtliches", "konto", "plus", "benachrichtigungen", "alarme", "familie",
    "listen", "marktvergleich", "einkaufsmodus", "kategorie/fruehstueck", "markt/rewe", "einfuehrung",
    "kassenbon",
)
log_lines: list[str] = []


def note(text: str) -> None:
    line = f"{time.strftime('%H:%M:%S')} {text}"
    log_lines.append(line)
    print(line, flush=True)


def scroll_down() -> None:
    shell("input swipe 540 1500 540 500 400")
    time.sleep(2)


def shot_scrolled(out: Path, name: str, pages: int = 2) -> None:
    shot(out, f"{name}-1")
    for index in range(2, pages + 1):
        scroll_down()
        shot(out, f"{name}-{index}")


# Vorlese-Text einer Filiale in der Liste fuer TalkBack: „Rewe, Königstr. 1, 70173 Stuttgart, 0,3 km“.
BRANCH_LABEL = re.compile(r"^[^,]+, .*\d km$")


# Zeile in „Preise je Markt“ (components/ui.tsx, PriceRanking): „Preis bei Netto“; der Abzug haengt den
# Vorlese-Wert an („Preis bei Netto, 1,79 €, …“), gezaehlt wird nur die Kette.
PRICE_ROW = re.compile(r"^Preis bei ([^,]+)")


def price_row_chains() -> list[str]:
    chains = []
    for _node, labels, _center in ps.nodes(ps.dump()):
        match = next((m for m in map(PRICE_ROW.match, labels) if m), None)
        if match:
            chains.append(match.group(1))
    return chains


def check_basic_chains(out: Path) -> None:
    # Basics je Kette (chain_name, 14.12.2026): Tomaten (je 500 g) zeigt jede Kette einmal, Netto nur einmal,
    # in der Nähe und in ganz Deutschland.
    deeplink("produkt/tomatoes_500")
    time.sleep(10)
    header = ps.find("Preise je Markt", exact=True, lowest=False)
    if header is None:
        note("Tomaten: kein Abschnitt „Preise je Markt“")
        ps.problems.append("Tomaten ohne „Preise je Markt“")
        return
    if header[1] > 500:
        shell(f"input swipe 540 {header[1]} 540 350 800")
        time.sleep(2)
    for scope in ("Nähe", "Deutschland"):
        if scope == "Deutschland":
            toggle = ps.find("Deutschland ·", exact=False, lowest=False)
            if toggle is None:
                break
            shell(f"input tap {toggle[0]} {toggle[1]}")
            time.sleep(2)
        shot(out, f"g1-tomaten-{scope.lower().replace('ä', 'ae')}")
        chains = price_row_chains()
        twice = sorted({chain for chain in chains if chains.count(chain) > 1})
        note(f"Tomaten {scope}: {len(chains)} Ketten ({', '.join(chains)})")
        if twice:
            ps.problems.append(f"Tomaten {scope}: doppelt {', '.join(twice)}")
    back()


def quick_shot(out: Path, name: str) -> None:
    (out / f"{name}.png").write_bytes(adb("exec-out", "screencap -p", out=True))


def accessible_labels() -> list[str] | None:
    # Wie TalkBack: nur Elemente, die fuer Bedienungshilfen zaehlen. Der normale Abzug (ps.dump) listet auch
    # Elemente unter importantForAccessibility="no-hide-descendants"; `--compressed` laesst sie weg.
    shell("uiautomator dump --compressed /sdcard/ui-c.xml >/dev/null 2>&1")
    try:
        root = ET.fromstring(adb("exec-out", "cat /sdcard/ui-c.xml"))
    except ET.ParseError:
        return None
    return [label for _n, labels, _c in ps.nodes(root) for label in labels]


def check_map_basket_login(out: Path) -> None:
    # Karte: Kacheln laden lassen. Seit 0.0.12 ist die Karte fuer TalkBack ausgeblendet (MapLibre gibt seine
    # Marker nicht weiter); mit Screenreader steht darunter die Liste „Nächste Filialen“ (im Emulator laeuft
    # kein Screenreader, die Liste erscheint hier also nicht). Geprueft wird, dass die Karte im Baum fuer
    # Bedienungshilfen fehlt, im vollen Abzug aber noch da ist (sonst waere sie gar nicht gezeichnet).
    deeplink("einstellungen/standort")
    time.sleep(12)
    shot(out, "f1-karte")
    full = [label for _n, labels, _c in ps.nodes(ps.dump()) for label in labels]
    accessible = accessible_labels()
    map_label = "created with MapLibre"
    if not any(map_label in label for label in full):
        note("Karte nicht im Abzug (nicht gezeichnet?)")
    elif accessible is None:
        note("Abzug fuer Bedienungshilfen fehlgeschlagen, Karte nicht geprueft")
    elif any(map_label in label for label in accessible):
        note("Karte steht noch im Bedienungshilfen-Baum (MapLibre-Beschreibung)")
        ps.problems.append("Karte nicht fuer TalkBack ausgeblendet")
    else:
        note("Karte fuer TalkBack ausgeblendet")
    if accessible and any(BRANCH_LABEL.match(label) for label in accessible):
        note("Filialen-Liste fuer TalkBack sichtbar")
    back()
    # Korb: „Korb leeren“ über der Liste, danach „Rückgängig“.
    deeplink("")
    time.sleep(4)
    tab("Korb")
    time.sleep(4)
    shot(out, "f3-korb")
    # „Rückgängig“ steht nur 5 s da: Bild sofort (ohne uiautomator-Abfrage wie in shot), dann einmal suchen.
    clear = ps.find("Korb leeren", True, False)
    if clear:
        shell(f"input tap {clear[0]} {clear[1]}")
        time.sleep(0.8)
        quick_shot(out, "f4-korb-geleert")
        undo = ps.find("Rückgängig", False, False)
        if undo:
            shell(f"input tap {undo[0]} {undo[1]}")
            note("Rückgängig getippt")
        else:
            note("kein Rückgängig gefunden")
        time.sleep(3)
        shot(out, "f5-korb-zurueck")
    else:
        note("kein Knopf „Korb leeren“")
    # Anmeldung: „Mit Google fortfahren“ (im Emulator scheitert das Google-Fenster, dann folgt der Browser).
    deeplink("konto")
    time.sleep(4)
    shot(out, "f6-konto")
    if tap_text("Mit Google fortfahren", wait=8):
        time.sleep(10)
        shot(out, "f7-google")
        back()
        time.sleep(4)
        shot(out, "f8-google-zurueck")
    else:
        note("kein Knopf „Mit Google fortfahren“")
    back()


def tab(name: str) -> bool:
    return tap_text(name, exact=False, lowest=True, wait=8)


def back() -> None:
    shell("input keyevent 4")
    time.sleep(2)


def record(out: Path, name: str, seconds: int, action) -> None:
    """Filmt `seconds` Sekunden, waehrend `action()` laeuft, und legt einen Kontaktbogen an."""
    remote = f"/sdcard/{name}.mp4"
    proc = subprocess.Popen(["adb", "shell", f"screenrecord --time-limit {seconds} --size 540x960 {remote}"])
    time.sleep(1)
    action()
    proc.wait(timeout=seconds + 20)
    time.sleep(1)
    video = out / "video"
    video.mkdir(exist_ok=True)
    local = video / f"{name}.mp4"
    adb("pull", remote, str(local))
    # 10 Bilder je Sekunde, je Zeile 10 Bilder: eine Zeile = eine Sekunde.
    rows = max(1, seconds)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(local), "-vf",
                    f"fps=10,scale=180:-1,tile=10x{rows}", "-frames:v", "1", str(video / f"{name}.png")], check=False)
    note(f"Film {name}: {seconds} s, Kontaktbogen video/{name}.png (eine Zeile = 1 s, 10 Bilder)")


def gfxinfo(out: Path, name: str, action) -> None:
    shell(f"dumpsys gfxinfo {PKG} reset")
    action()
    text = shell(f"dumpsys gfxinfo {PKG}")
    perf = out / "perf"
    perf.mkdir(exist_ok=True)
    (perf / f"{name}.txt").write_text(text)
    summary = [l.strip() for l in text.splitlines()
               if any(k in l for k in ("Total frames", "Janky frames", "percentile", "Slow UI", "Slow bitmap", "Frame deadline"))]
    note(f"gfxinfo {name}: " + " | ".join(summary[:8]))


def timed_tab_switches() -> None:
    for name in TABS * 2:
        started = time.time()
        tab(name)
        note(f"Tab {name}: Tippen bis erkannt {time.time() - started:.1f} s (inkl. ~1-2 s uiautomator)")


def main() -> int:
    apk, out = sys.argv[1], Path(sys.argv[2])
    (out / "debug").mkdir(parents=True, exist_ok=True)
    print(adb("install", "-r", apk), flush=True)
    adb("logcat", "-c")
    shell(f"pm grant {PKG} android.permission.POST_NOTIFICATIONS")
    shell("pm disable-user --user 0 com.google.android.apps.nexuslauncher")
    ps.demo_status_bar()
    ps.wait_for_network()

    # 1. Erster Start: Startanimation filmen, dann Einfuehrung Seite fuer Seite.
    record(out, "start-app", 12, ps.launch)
    shot(out, "a01-intro-1")
    # Die Einführung hat keinen Hell/Dunkel-Schalter mehr; Dunkelmodus prüft Schritt 5 im Profil.
    for index in (2, 3):
        tap_text("Weiter", lowest=True, wait=5)
        shot(out, f"a0{index + 2}-intro-{index}")
    tap_text("Los geht", exact=False, lowest=True, wait=5)
    time.sleep(3)
    shot(out, "a06-standort")
    if tap_text("PLZ oder Ort", exact=False):
        type_text(ps.PLZ)
    hide_keyboard()
    tap_text("Märkte suchen", lowest=True)
    time.sleep(20)
    shot_scrolled(out, "a07-maerkte", 2)
    tap_text("Weiter (", exact=False, lowest=True, wait=8)
    time.sleep(3)
    shot(out, "a08-einfuehrung-angebot")
    tap_text("Kurze Einführung ansehen", wait=5)
    for index in range(1, 4):
        time.sleep(2)
        shot(out, f"a09-tutorial-{index}")
        tap_text("Weiter", lowest=True, wait=5)
    # Einführung über „Überspringen“ schließen (Zurück würde die App verlassen und das Onboarding
    # beim nächsten Start von vorn beginnen lassen).
    tap_text("Überspringen", wait=5)
    time.sleep(3)
    # Erste Einführungsseite: bis 0.0.9 „Preise vergleichen …“, ab 0.0.10 „Angebote vergleichen …“.
    if ps.find("vergleichen, bevor du losgehst", exact=False, lowest=False):
        note("Onboarding beginnt erneut von vorn - überspringe es")
        tap_text("Überspringen", wait=5)
    deeplink("")
    time.sleep(8)
    ps.refresh_if_offline()

    # 2. Tabs: jede Seite oben und gescrollt.
    shot_scrolled(out, "b1-start", 4)
    tab("Suche")
    time.sleep(3)
    shot(out, "b2-suche-leer")
    if tap_text("Produkt oder Marke suchen", exact=False):
        type_text("Milch")
        shell("input keyevent 66")
        time.sleep(6)
        hide_keyboard()
    shot_scrolled(out, "b2-suche-milch", 3)
    if tap_text("Filter", exact=False, wait=5):
        time.sleep(2)
        shot_scrolled(out, "b2-suche-filter", 2)
        back()
    # Erstes Ergebnis ueber den Text der ersten Karte oeffnen (vorher feste Stelle, traf oft daneben).
    hit = ps.first_result("Milch")
    if hit:
        shell(f"input tap {hit[0]} {hit[1]}")
    else:
        note("kein Suchergebnis zum Oeffnen gefunden")
    time.sleep(6)
    shot_scrolled(out, "b3-produkt", 4)
    back()
    tab("Angebote")
    time.sleep(5)
    shot_scrolled(out, "b4-angebote", 4)
    ps.fill_basket()
    tab("Korb")
    time.sleep(4)
    shot_scrolled(out, "b5-liste", 3)
    tab("Profil")
    time.sleep(3)
    shot_scrolled(out, "b6-profil", 4)

    # 3. Tempo: Tabwechsel messen und filmen.
    gfxinfo(out, "tabwechsel", timed_tab_switches)
    record(out, "tabwechsel", 15, lambda: [tab(name) or time.sleep(1.5) for name in TABS])

    # 4. Alle Unterseiten.
    for index, path in enumerate(SUBPAGES, start=1):
        deeplink(path)
        time.sleep(3)
        shot_scrolled(out, f"c{index:02d}-{path.replace('/', '-')}", 2)
        back()

    # 4b. Karte (MapLibre/OpenFreeMap seit 0.0.10), „Korb leeren“ mit „Rückgängig“, Google-Anmeldung.
    check_map_basket_login(out)
    check_basic_chains(out)

    # 5. Hell/Dunkel im Profil wechseln (filmen), dann Hauptseiten im Dunkelmodus.
    deeplink("")
    time.sleep(4)
    tab("Profil")
    time.sleep(2)
    for _ in range(3):
        scroll_down()
    record(out, "profil-dunkel-wechsel", 8, lambda: tap_text("Dunkel", wait=5))
    for name in TABS:
        tab(name)
        time.sleep(4)
        shot(out, f"d-dunkel-{name.lower()}")

    # 6. Grosse Systemschrift und Anzeige (wie manche Handys): Hauptseiten erneut.
    shell("settings put system font_scale 1.3")
    shell("wm density 480")
    shell(f"am force-stop {PKG}")
    ps.launch()
    for name in TABS:
        tab(name)
        time.sleep(4)
        shot(out, f"e-gross-{name.lower()}")
    shell("settings put system font_scale 1.0")
    shell("wm density reset")

    ps.save_logcat(out)
    (out / "tour.txt").write_text("\n".join(log_lines + ["", "Hinweise: " + repr(ps.problems),
                                                          "Fehlerbildschirme: " + repr(ps.error_screens)]))
    print("Hinweise:", ps.problems or "keine", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
