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
PLZ, QUERY = "70173", "Butter"
TABLETS = (("tablet7", "1440x2560", 384), ("tablet10", "1620x2880", 320))  # ~600 dp / ~810 dp breit
BOUNDS = re.compile(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]")
problems: list[str] = []
error_screens: list[str] = []
ERROR_TITLE = "Hier ist etwas schiefgelaufen"


def adb(*args: str, out: bool = False) -> str:
    result = subprocess.run(["adb", *args], capture_output=True, text=not out, check=False)
    if result.returncode != 0:
        print("adb", *args, "->", result.returncode, result.stderr, flush=True)
    return result.stdout


def shell(cmd: str) -> str:
    return adb("shell", cmd)


def raw_dump() -> ET.Element | None:
    for _ in range(3):
        shell("uiautomator dump /sdcard/ui.xml >/dev/null 2>&1")
        raw = adb("exec-out", "cat /sdcard/ui.xml")
        try:
            return ET.fromstring(raw)
        except ET.ParseError:
            time.sleep(1)
    return None


def dismiss_system_dialogs(root: ET.Element | None) -> bool:
    """Schliesst "… isn't responding"-Fenster des langsamen Emulators (Knopf "Wait")."""
    if root is None or not any("isn't responding" in n.get("text", "") or "reagiert nicht" in n.get("text", "")
                               for n in root.iter("node")):
        return False
    for node in root.iter("node"):
        if node.get("text") in ("Wait", "Warten"):
            match = BOUNDS.match(node.get("bounds", ""))
            if match:
                x1, y1, x2, y2 = map(int, match.groups())
                shell(f"input tap {(x1 + x2) // 2} {(y1 + y2) // 2}")
                print("Systemfenster geschlossen", flush=True)
                time.sleep(2)
                return True
    return False


def dump() -> ET.Element | None:
    root = raw_dump()
    for _ in range(3):
        if not dismiss_system_dialogs(root):
            break
        root = raw_dump()
    return root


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
    dump()  # schliesst ggf. ein Systemfenster, bevor das Bild entsteht
    (out / f"{name}.png").write_bytes(adb("exec-out", "screencap -p", out=True))
    root = dump()
    if root is not None:
        (out / "debug" / f"{name}.xml").write_bytes(ET.tostring(root, encoding="utf-8"))
        texts = [n.get("text", "") for n in root.iter("node")]
        if any(ERROR_TITLE in t for t in texts):
            error_screens.append(name)
            print("FEHLERBILDSCHIRM:", name, [t for t in texts if t.startswith("Fehler:")], flush=True)
    print("aufgenommen:", name, flush=True)


def wait_for_network(limit: float = 180) -> None:
    deadline = time.time() + limit
    while time.time() < deadline:
        if "1 received" in shell("ping -c 1 -W 3 korblo.de"):
            print("Netz da", flush=True)
            return
        time.sleep(5)
    problems.append("kein Netz im Emulator")


def refresh_if_offline() -> None:
    # Banner "Keine Verbindung …" nach langsamem Start: einmal "Erneut laden" tippen.
    if find("Keine Verbindung", exact=False, lowest=False):
        tap_text("Erneut laden", wait=5)
        time.sleep(8)


def launch() -> None:
    print(shell(f"am start -W -n {PKG}/.MainActivity"), flush=True)
    time.sleep(15)
    print("pid:", shell(f"pidof {PKG}").strip() or "laeuft nicht", flush=True)


def save_logcat(out: Path) -> None:
    log = adb("logcat", "-d", "-v", "time")
    keep = [l for l in log.splitlines()
            if any(k in l for k in ("AndroidRuntime", "ReactNativeJS", "FATAL", "korblo", "Hermes", "SoLoader", "ActivityManager"))]
    (out / "debug" / "logcat.txt").write_text("\n".join(keep))
    for line in keep:
        if "FATAL" in line or "AndroidRuntime" in line or " E/ReactNativeJS" in line:
            print(line, flush=True)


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


# Der Korb startet leer (seit dem Durchgang 13.12.2026): für Bilder und Rundgang Standardartikel hineinlegen.
SAMPLE_BASKET = ("butter_250", "milk_15", "bananas_1kg", "pasta_500")


def fill_basket() -> None:
    for product_id in SAMPLE_BASKET:
        deeplink(f"produkt/{product_id}")
        if not tap_text("In den Korb legen", wait=10):
            problems.append(f"nicht in den Korb gelegt: {product_id}")
        # Seit 19.12.2026 bleibt die Produktseite nach „In den Korb“ offen und zeigt die Mengenwahl.
        shell("input keyevent 4")
        time.sleep(1.5)
    # Zurueck fuehrt je nach Stapel auf eine vorher gescrollte Startseite oder aus der App. Ein frischer Start
    # zeigt Start immer oben (der Korb ist dann schon gespeichert).
    restart_app()


def restart_app() -> None:
    time.sleep(2)
    shell(f"am force-stop {PKG}")
    time.sleep(2)
    launch()
    deeplink("")


def first_result(query: str) -> tuple[int, int] | None:
    """Mitte der obersten Ergebnis-Karte mit dem Suchwort im Vorlese-Text, unterhalb des Suchfelds.

    Nur antippbare Knoten (Karte oder Zeile), nicht „Preis melden für …“; das Suchfeld liegt im oberen Viertel.
    """
    root = dump()
    height = max((c[1] for _n, _l, c in nodes(root)), default=1920)
    hits = [c for node, labels, c in nodes(root)
            if node.get("clickable") == "true" and c[1] > height // 4
            and any(query.lower() in l.lower() and not l.startswith("Preis melden") for l in labels)]
    return min(hits, key=lambda c: c[1]) if hits else None


def scroll_to_product_element(resource_id: str, labels: tuple[str, ...], *, clickable: bool = False) -> tuple[int, int] | None:
    for _ in range(6):
        elements = list(nodes(dump()))
        if not elements:
            return None
        for node, texts, center in elements:
            if clickable and node.get("clickable") != "true":
                continue
            matches_id = node.get("resource-id", "").rsplit("/", 1)[-1] == resource_id
            if matches_id or any(text.startswith(label) for text in texts for label in labels):
                return center
        _, _, width, height = map(int, max(
            (BOUNDS.fullmatch(node.attrib["bounds"]) for node, _, _ in elements),
            key=lambda bounds: int(bounds[3]) * int(bounds[4]),
        ).groups())
        shell(f"input swipe {width // 2} {height * 3 // 4} {width // 2} {height // 3} 380")
        time.sleep(1)
    return None


def capture_product_details(out: Path) -> None:
    history = scroll_to_product_element("product-price-history", ("Preisverlauf",), clickable=True)
    if not history:
        print("Preisverlauf auf dieser Produktseite nicht verfügbar", flush=True)
        return
    shell(f"input tap {history[0]} {history[1]}")
    if scroll_to_product_element(
        "product-price-history-content",
        ("Preisdiagramm", "Noch zu wenige Preise", "Preisverlauf konnte nicht geladen werden"),
    ):
        shot(out, "04a-preisverlauf")

    alarm = scroll_to_product_element("product-price-alert", ("Preisalarm",), clickable=True)
    if not alarm:
        print("Preisalarm auf dieser Produktseite nicht verfügbar", flush=True)
        return
    shell(f"input tap {alarm[0]} {alarm[1]}")
    time.sleep(2)
    if find("Schließen", exact=True, lowest=False):
        shot(out, "04b-preisalarm")
        tap_text("Schließen", wait=8)


def search_and_open(out: Path, search_name: str, product_name: str, *, capture_details: bool = False) -> None:
    if not tap_text("Suche", lowest=True):
        return
    time.sleep(3)
    if tap_text("Produkt oder Marke suchen", exact=False):
        type_text(QUERY)
        shell("input keyevent 66")
        time.sleep(8)
        hide_keyboard()
    refresh_if_offline()
    shot(out, search_name)
    hit = first_result(QUERY)
    if not hit:
        problems.append(f"kein Suchergebnis zum Oeffnen ({search_name})")
        return
    shell(f"input tap {hit[0]} {hit[1]}")
    time.sleep(8)
    shot(out, product_name)
    if capture_details:
        capture_product_details(out)
    shell("input keyevent 4")
    time.sleep(3)


def set_test_location(lat: float, lon: float) -> None:
    """Feste Testposition fuer gps und network (Android 12+: cmd location), dazu geo fix."""
    shell("cmd location set-location-enabled true")
    for provider in ("gps", "network"):
        shell(f"cmd location providers add-test-provider {provider}")
        shell(f"cmd location providers set-test-provider-enabled {provider} true")
        shell(f"cmd location providers set-test-provider-location {provider} --location {lat},{lon} --accuracy 50")
    adb("emu", "geo", "fix", str(lon), str(lat))


def allow_location_dialog() -> bool:
    """Tippt im Systemdialog der Standortfreigabe auf "Bei Nutzung der App" / "While using the app"."""
    root = raw_dump()
    if root is None:
        return False
    for node in root.iter("node"):
        rid = node.get("resource-id", "")
        text = node.get("text", "")
        if rid.endswith("permission_allow_foreground_only_button") or text in (
                "While using the app", "Bei Nutzung der App", "Allow", "Zulassen"):
            if rid.startswith("com.android.permissioncontroller") or "permission" in rid:
                x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds", ""))[:4])
                shell(f"input tap {(x1 + x2) // 2} {(y1 + y2) // 2}")
                print("Standortfreigabe im Systemdialog erteilt", flush=True)
                return True
    return False


def main() -> int:
    apk, out = sys.argv[1], Path(sys.argv[2])
    (out / "debug").mkdir(parents=True, exist_ok=True)

    print(adb("install", "-r", apk), flush=True)
    adb("logcat", "-c")
    shell(f"pm grant {PKG} android.permission.POST_NOTIFICATIONS")
    # Der Launcher haengt im CI-Emulator oft ("isn't responding"); die App startet per am start.
    shell("pm disable-user --user 0 com.google.android.apps.nexuslauncher")
    demo_status_bar()
    wait_for_network()
    launch()
    shot(out, "01-einfuehrung")
    if not shell(f"pidof {PKG}").strip():
        save_logcat(out)
        print("App laeuft nicht; Abbruch nach Logcat.", flush=True)
        return 1
    tap_text("Überspringen")
    time.sleep(3)

    # Standort per PLZ (wie ein Nutzer ohne GPS): ein Feld „PLZ oder Ort“, dann „Märkte suchen“.
    # Die App speichert jede erfolgreiche Suche sofort. Der Emulator hat keinen Geocoder, die App
    # nimmt dann den Mittelpunkt der Filialen dieser PLZ (Supabase) - genau dieser Ersatzweg wird so geprueft.
    deeplink("einstellungen/standort")
    if tap_text("PLZ oder Ort", exact=False):
        type_text(PLZ)
    hide_keyboard()
    shot(out, "debug-standort")
    tap_text("Märkte suchen", lowest=True)
    time.sleep(20)
    shot(out, "debug-nach-speichern")

    deeplink("")
    time.sleep(8)
    refresh_if_offline()
    shot(out, "02-start")

    search_and_open(out, "03-suche", "04-produkt", capture_details=True)
    fill_basket()
    for tab, name in (("Angebote", "05-angebote"), ("Korb", "06-liste"), ("Profil", "07-profil")):
        if tap_text(tab, exact=False, lowest=True):
            time.sleep(6)
            shot(out, name)

    # Tablets: dasselbe Geraet mit groesserer logischer Anzeige (9:16, wie Play es verlangt).
    for name, size, dpi in TABLETS:
        shell(f"wm size {size}")
        shell(f"wm density {dpi}")
        shell(f"am force-stop {PKG}")
        time.sleep(2)
        launch()
        refresh_if_offline()
        shot(out, f"{name}-01-start")
        search_and_open(out, f"{name}-02-suche", f"{name}-03-produkt")
        if tap_text("Korb", exact=False, lowest=True):
            time.sleep(6)
            shot(out, f"{name}-04-liste")
    shell("wm size reset")
    shell("wm density reset")

    # Erster Start mit Standortfreigabe (wie bei Testern): Testposition Stuttgart ueber Test-Anbieter
    # (gps und network), Onboarding bis zur Marktauswahl. Die Freigabe wird wie auf dem Handy im
    # Systemdialog erteilt (die App geht dabei kurz in den Hintergrund). Rueckwaerts-Geocoding darf
    # scheitern, die Marktsuche braucht nur Koordinaten.
    shell(f"pm clear {PKG}")
    shell(f"pm grant {PKG} android.permission.POST_NOTIFICATIONS")
    set_test_location(48.7758, 9.1829)
    launch()
    asked = False
    for _ in range(8):
        if allow_location_dialog():
            time.sleep(3)
            continue
        if find("Deine Märkte", exact=False, lowest=False) or find("Suche Märkte", exact=False, lowest=False):
            break
        if find("Wo kaufst du ein", exact=False, lowest=False):
            # Die Freigabe kommt erst auf Knopfdruck (wie auf dem Handy), danach der Systemdialog.
            if not asked and tap_text("Meinen Standort verwenden", exact=False, lowest=True, wait=5):
                asked = True
            time.sleep(4)
            continue
        if not (tap_text("Los geht", exact=False, lowest=True, wait=3)
                or tap_text("Weiter", exact=False, lowest=True, wait=8)):
            break
        time.sleep(2)
    time.sleep(30)
    shot(out, "08-erststart-maerkte")
    if tap_text("Weiter (", exact=False, lowest=True, wait=8):
        time.sleep(8)
        shot(out, "09-erststart-danach")

    alive = bool(shell(f"pidof {PKG}").strip())
    save_logcat(out)
    print("Hinweise:", problems or "keine", flush=True)
    if not alive:
        print("App laeuft am Ende nicht mehr (Absturz?), siehe debug/logcat.txt.", flush=True)
        return 1
    if error_screens:
        print("Fehlerbildschirm in:", error_screens, flush=True)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
