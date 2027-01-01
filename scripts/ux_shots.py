#!/usr/bin/env python3
"""Bilder fuer UX v3 (docs/UX_V3_EINFACH.md): Start, Korb und Suche in iPhone-13-Groesse (390 x 844 dp)
und auf einem kleinen Android-Gerät (360 x 740 dp), oben und gescrollt, inklusive Dunkelmodus.

Aufruf: ux_shots.py <universal.apk> <ausgabeordner>. Nutzt die Helfer aus play_screenshots.py.
Ergebnis: <groesse>-<seite>-<n>.png und debug/*.xml (UI-Baeume).
"""
from __future__ import annotations

import sys
import time
from pathlib import Path
from xml.etree import ElementTree as ET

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


def search(out: Path, prefix: str, height: int, query: str = "Milch") -> None:
    tab("Suche")
    if ps.find("Suchwort löschen", exact=True, lowest=False):
        tap_text("Suchwort löschen")
    if query == "Milch":
        shot(out, f"{prefix}-suche-leer")
    if tap_text("Produkt oder Marke suchen", exact=False):
        type_text(query)
        shell("input keyevent 66")
        time.sleep(8)
        hide_keyboard()
    pages(out, f"{prefix}-suche-{query.lower()}", height, 2)


def labels(out: Path, prefix: str) -> list[str]:
    return [label for file in sorted((out / "debug").glob(prefix + "*.xml"))
            for _node, texts, _center in ps.nodes(ET.parse(file).getroot()) for label in texts if label]


def check_start(out: Path, prefix: str) -> list[str]:
    texts = labels(out, prefix)
    misses = []
    if not any("Dein Korb, 4 Artikel" in text for text in texts):
        misses.append(f"{prefix}: vier Artikel im aktiven Korb fehlen")
    if "Oft gekauft" not in texts:
        misses.append(f"{prefix}: Oft gekauft fehlt")
    if any("bei bei" in text for text in texts):
        misses.append(f"{prefix}: Markttext enthält bei bei")
    if any("Die meisten Artikel bei" in text for text in texts) and not any("Teilsumme" in text for text in texts):
        misses.append(f"{prefix}: Markt mit nur einem Teil der Preise ohne Teilsumme")
    return misses


def profile_basket(out: Path) -> list[str]:
    font_scale = shell("settings get system font_scale").strip()
    shell("settings put system font_scale 1.3")
    try:
        ps.restart_app()
        tab("Profil")
        for _ in range(5):
            if tap_text("Körbe verwalten", exact=False, wait=2):
                break
            shell("input swipe 540 1500 540 660 400")
            time.sleep(2)
        else:
            return ["Profil: Körbe verwalten bei großer Schrift nicht erreichbar"]
        shot(out, "klein-grosse-schrift-koerbe-profil")
        if not tap_text("Testkorb", exact=False):
            return ["Profil: zweiter Korb fehlt in der Übersicht"]
        time.sleep(3)
        shot(out, "klein-grosse-schrift-korb-aus-profil")
        texts = labels(out, "klein-grosse-schrift-korb-aus-profil")
        if not any("Korb wechseln: Testkorb" in text for text in texts) or "Dein Korb ist leer" not in texts:
            return ["Nach der Auswahl im Profil ist der leere Testkorb im Korb-Tab nicht sichtbar"]
        if "Körbe verwalten" in texts or not {"Korb teilen", "Mehr zum Korb"}.issubset(texts):
            return ["Korbkopf: Titelwechsel, Teilen und Menü sind nicht die einzigen Kopfaktionen"]
        if not tap_text("Korb wechseln: Testkorb", exact=False):
            return ["Korbwechsel: Auswahltaste am Titel nicht antippbar"]
        shot(out, "klein-grosse-schrift-korbwechsel")
        if not tap_text("Testkorb", exact=False):
            return ["Korbwechsel: Testkorb in der Übersicht fehlt"]
        return []
    finally:
        if font_scale == "null":
            shell("settings delete system font_scale")
        else:
            shell(f"settings put system font_scale {font_scale}")


def saved_basket(out: Path) -> list[str]:
    # Der gefüllte Standardkorb heißt „Wocheneinkauf“. Ein zweiter Korb macht ihn auf Start auswählbar.
    deeplink("listen")
    if not tap_text("Neuer Korb"):
        return ["Korbverwaltung: Neuer Korb fehlt"]
    if not tap_text("Name des Korbs", exact=False):
        return ["Korbverwaltung: Namensfeld fehlt"]
    type_text("Testkorb")
    hide_keyboard()
    if not tap_text("Korb anlegen"):
        return ["Korbverwaltung: Anlageknopf fehlt"]
    failures = profile_basket(out)
    if failures:
        return failures
    deeplink("")
    # Der Start-Tab kann seine Position vom Rundgang behalten. Erst den Korbabschnitt sichtbar machen.
    for _ in range(5):
        if ps.find("Dein Korb", exact=True, lowest=False):
            break
        shell("input swipe 540 430 540 1810 400")
        time.sleep(2)
    if not ps.find("Dein Korb", exact=True, lowest=False):
        shot(out, "klein-dunkel-startposition")
        return ["Start: Der Korbabschnitt ist vor der Prüfung nicht sichtbar"]
    shot(out, "klein-dunkel-gespeicherte-koerbe")
    if not tap_text("Wocheneinkauf", exact=False):
        return ["Start: gespeicherter Wocheneinkauf fehlt"]
    shot(out, "klein-dunkel-wochenkorb")
    if not tap_text("Einkaufen", exact=False):
        return ["Wochenkorb: Einkaufen fehlt"]
    shot(out, "klein-dunkel-einkaufsmodus")
    if not any("0 von 4 erledigt" in text for text in labels(out, "klein-dunkel-einkaufsmodus")):
        return ["Einkaufsmodus: Umfang des gespeicherten Wocheneinkaufs stimmt nicht"]
    return shopping_copy(out)


def shopping_copy(out: Path) -> list[str]:
    deeplink("listen")
    action = "Für Einkauf kopieren, Wocheneinkauf"
    shot(out, "klein-dunkel-korbverwaltung")
    # Ältere Bundles bleiben für Vorher/Nachher-Läufe verwendbar.
    if not ps.find(action, exact=True, lowest=False):
        ps.problems.append("Dieser Build bietet die Kopieraktion noch nicht an")
        return []
    if not tap_text(action) or not tap_text("Einkaufen", exact=False):
        return ["Die Einkaufskopie lässt sich nicht im Einkaufsmodus öffnen"]

    def unchecked():
        return next((center for node, _, center in ps.nodes(ps.dump())
                     if node.get("checkable") == "true" and node.get("checked") == "false"), None)

    for _ in range(4):
        center = unchecked()
        if not center:
            shell("input swipe 540 1550 540 820 400")
            time.sleep(2)
            center = unchecked()
        if not center:
            return ["In der Kopie lassen sich nicht alle vier Artikel abhaken"]
        shell(f"input tap {center[0]} {center[1]}")
        time.sleep(1)

    if not tap_text("Einkauf abschließen", exact=False):
        return ["Der Einkauf aus der Kopie lässt sich nicht abschließen"]
    shot(out, "klein-dunkel-kopie-einkauf-fertig")
    if "Einkauf erledigt!" not in labels(out, "klein-dunkel-kopie-einkauf-fertig"):
        return ["Die Kopie hat keinen abgeschlossenen Einkauf erzeugt"]

    deeplink("listen")
    if not tap_text(action) or not tap_text("Einkaufen", exact=False):
        return ["Der Ursprungskorb lässt sich nach dem Einkauf nicht erneut kopieren"]
    shot(out, "klein-dunkel-kopie-erneut")
    if not any("0 von 4 erledigt" in text for text in labels(out, "klein-dunkel-kopie-erneut")):
        return ["Die zweite Kopie des Ursprungskorbs enthält nicht vier Artikel ohne Haken"]
    return []


def basket_only(out: Path) -> list[str]:
    _, width, height, dpi = SIZES[1]
    shell("cmd uimode night yes")
    set_size(width, height, dpi)
    ps.fill_basket()
    return saved_basket(out)


def basket_strategies(out: Path) -> list[str]:
    # Die zweite Einkaufskopie ist geöffnet. Ihre Wahl darf geändert werden.
    shell("input keyevent 4")
    time.sleep(2)
    modes = (("Ein Laden", "ein-laden"), ("Günstigster Preis je Artikel", "preis-je-artikel"))
    visible = {label for _, texts, _ in ps.nodes(ps.dump()) for label in texts}
    if not all(label in visible for label, _ in modes):
        ps.problems.append("Einkaufsstrategien in der Einkaufskopie nicht sichtbar")
        return []

    misses = []
    for label, target in modes:
        if not tap_text(label, wait=8):
            misses.append(f"Einkaufsstrategie {label} nicht antippbar")
            continue
        name = f"klein-dunkel-korb-{target}"
        shot(out, name)
        tree = out / "debug" / f"{name}.xml"
        selected = tree.exists() and any(
            label in texts and node.get("selected") == "true"
            for node, texts, _ in ps.nodes(ET.parse(tree).getroot())
        )
        if not selected:
            misses.append(f"Einkaufsstrategie {label} nach dem Tippen nicht ausgewählt")
    return misses


def quantity_page(out: Path, name: str) -> list[str]:
    """Mengenwahl auf der Produktseite: Butter liegt nach fill_basket einmal im Korb, „+“ macht 2, „−“ wieder 1."""
    deeplink(f"produkt/{ps.SAMPLE_BASKET[0]}")
    shot(out, f"{name}-produkt-menge-1")
    misses = []
    if not any("1 im Korb" in text for text in labels(out, f"{name}-produkt-menge-1")):
        misses.append("Produktseite zeigt nach dem Hineinlegen keine Mengenwahl „1 im Korb“")
    elif tap_text("Menge erhöhen", wait=8):
        shot(out, f"{name}-produkt-menge-2")
        if not any("2 im Korb" in text for text in labels(out, f"{name}-produkt-menge-2")):
            misses.append("„Menge erhöhen“ ergibt nicht „2 im Korb“")
        tap_text("Menge verringern", wait=8)
    else:
        misses.append("„Menge erhöhen“ auf der Produktseite nicht gefunden")
    ps.restart_app()
    return misses


def basket_share(out: Path) -> list[str]:
    if not tap_text("Korb teilen", exact=True):
        return ["Korb: Teilen-Knopf fehlt"]
    time.sleep(2)
    name = "android-korb-teilen-store"
    shot(out, name)
    texts = set(labels(out, name))
    shell("input keyevent 4")
    time.sleep(2)
    return [f"Korb teilen: {label} fehlt im Bildschirm"
            for label in ("Korb teilen", "Gemeinsam bearbeiten", "Als Kopie senden") if label not in texts]


def tour(out: Path) -> list[str]:
    (name, width, height, dpi) = SIZES[0]
    set_size(width, height, dpi)
    # Hinweis „Kurze Einführung“ schließen, damit die Bilder den Alltag zeigen (erscheint nur einmal).
    tap_text("Nicht jetzt", wait=6)
    time.sleep(2)
    pages(out, f"{name}-start-leer", height, 3)
    search(out, name, height)
    tab("Korb")
    shot(out, f"{name}-korb-leer")
    failures = []
    if "Körbe verwalten" in labels(out, f"{name}-korb-leer"):
        failures.append("Gastkorb: redundanter Verwaltungsknopf im Korbkopf")
    if tap_text("Korb wechseln:", exact=False):
        shot(out, f"{name}-koerbe-gast")
        if not tap_text("Einladungscode eingeben", exact=True, wait=5):
            return ["Gastkorb: Einladungscode in der Übersicht nicht erreichbar"]
        if not ps.find("Anmelden", exact=True, lowest=False):
            return ["Gastkorb: Anmeldung zum Beitreten fehlt"]
        shell("input keyevent 4")
        time.sleep(1)
        shell("input keyevent 4")
        time.sleep(1)
    else:
        failures.append("Gastkorb: Korbname mit Titelwechsel fehlt")
    ps.fill_basket()
    failures += quantity_page(out, name)
    time.sleep(4)
    pages(out, f"{name}-start", height, 3)
    failures += check_start(out, f"{name}-start-")
    tab("Korb")
    failures += basket_share(out)
    pages(out, f"{name}-korb", height, 2)

    (name, width, height, dpi) = SIZES[1]
    set_size(width, height, dpi)
    pages(out, f"{name}-start", height, 2)
    failures += check_start(out, f"{name}-start-")
    # Raster mit Eckknopf (docs/UX_V3_EINFACH.md, „Produktkarte und Produktseite“).
    tab("Angebote")
    pages(out, f"{name}-angebote", height, 2)
    tab("Korb")
    pages(out, f"{name}-korb", height, 2)
    search(out, name, height)

    shell("cmd uimode night yes")
    set_size(width, height, dpi)
    pages(out, f"{name}-dunkel-start", height, 2)
    failures += check_start(out, f"{name}-dunkel-start-")
    tab("Korb")
    pages(out, f"{name}-dunkel-korb", height, 2)
    search(out, f"{name}-dunkel", height, "Wasser")
    search(out, f"{name}-dunkel", height, "Katzenfutter")
    basket_failures = saved_basket(out)
    failures += basket_failures
    if not basket_failures:
        failures += basket_strategies(out)
    failures += check_sign_in_and_theme(out)
    return failures


def wait_for_locale_text(text: str, *, checked: bool = False, timeout: int = 15) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        for node, texts, _center in ps.nodes(ps.dump()):
            if text in texts and (not checked or node.get("checked") == "true"):
                return True
        time.sleep(1)
    return False


def select_language(out: Path, option: str, title: str, screenshot: str, *, selected_label: str | None = None) -> bool:
    changed = (tap_text(option, wait=12) and wait_for_locale_text(title)
               and wait_for_locale_text(selected_label or option, checked=True))
    shot(out, screenshot if changed else f"{screenshot}-fehler")
    return changed


def check_sign_in_and_theme(out: Path) -> list[str]:
    """Kleines Gerät bei dunkler Systemvorgabe. Keine Zugangsdaten eingeben."""
    deeplink("konto")
    if not tap_text("Mit E-Mail fortfahren", wait=12):
        return ["Anmeldung: E-Mail fehlt"]
    hide_keyboard()
    if not tap_text("Mit Passwort anmelden", wait=8):
        return ["Anmeldung: Passwortoption fehlt"]
    shot(out, "klein-passwort")
    if not tap_text("Mit E-Mail-Code anmelden", wait=8) or not wait_for_locale_text("Code per E-Mail senden"):
        return ["Anmeldung: Wechsel zurück zum E-Mail-Code fehlgeschlagen"]
    deeplink("profil")
    for option in ("Dunkel", "Hell", "Automatisch"):
        for _ in range(5):
            if ps.find(option, exact=True, lowest=False):
                break
            shell("input swipe 540 1500 540 875 400")
            time.sleep(1)
        if not tap_text(option, wait=6):
            return [f"Darstellung: {option} fehlt"]
        shot(out, f"klein-profil-{option.lower()}")
    return []


def check_language_preview(out: Path) -> list[str]:
    deeplink("")
    if not tap_text("Profil", lowest=True, wait=12):
        shot(out, "sprache-profil-fehler")
        return ["Sprachvorschau: Gastprofil lässt sich nicht öffnen"]
    for _ in range(5):
        center = ps.find("Sprache", exact=True, lowest=False)
        if center:
            shot(out, "sprache-profil")
            shell(f"input tap {center[0]} {center[1]}")
            break
        shell("input swipe 540 1500 540 660 400")
        time.sleep(2)
    else:
        shot(out, "sprache-profil-fehler")
        return ["Sprachvorschau: die Sprachzeile fehlt im Gastprofil"]

    if not wait_for_locale_text("English"):
        shot(out, "sprache-oeffnen-fehler")
        return ["Sprachvorschau: Tipp im Gastprofil öffnet die Sprachseite nicht"]
    for option, title, screenshot in (
        ("Deutsch", "Sprache", "sprache-deutsch"),
        ("English", "Language", "sprache-englisch"),
        ("Türkçe", "Dil", "sprache-tuerkisch"),
    ):
        if not select_language(out, option, title, screenshot):
            return [f"Sprachvorschau: {option} lässt sich nicht auswählen"]

    ps.restart_app()
    deeplink("einstellungen/sprache")
    if not wait_for_locale_text("Sistem") or not wait_for_locale_text("Türkçe", checked=True):
        shot(out, "sprache-neustart-fehler")
        return ["Sprachvorschau: Türkisch bleibt nach dem Neustart nicht ausgewählt"]
    if not select_language(out, "Sistem", "Sprache", "sprache-system", selected_label="System"):
        return ["Sprachvorschau: Systemwahl liefert kein Deutsch"]
    deeplink("")
    print("Sprachvorschau: Gastprofil, Deutsch, Englisch, Türkisch, Neustart und Systemwahl geprüft.", flush=True)
    return []


def check_localized_journey(out: Path) -> list[str]:
    deeplink("einstellungen/sprache")
    if not tap_text("English", wait=12) or not wait_for_locale_text("Language"):
        shot(out, "sprache-englisch-rundgang-fehler")
        return ["Sprachvorschau: Englisch für den Einkaufsrundgang fehlt"]
    failures = []
    for path, name, expected in (
        ("marktvergleich", "sprache-englisch-marktvergleich", "Where is your basket cheapest?"),
        ("einkaufsmodus", "sprache-englisch-einkaufen", "of 4 done"),
        ("kategorie/obst-gemuese", "sprache-englisch-kategorie", "Fruit & vegetables"),
    ):
        deeplink(path)
        shot(out, name)
        if not any(expected in label for label in labels(out, name)):
            failures.append(f"Sprachvorschau: {path} zeigt {expected!r} nicht")

    deeplink("einstellungen/sprache")
    if not tap_text("Türkçe", wait=12) or not wait_for_locale_text("Dil"):
        shot(out, "sprache-tuerkisch-rundgang-fehler")
        return failures + ["Sprachvorschau: Türkisch für die Marktansicht fehlt"]
    deeplink("markt/lidl")
    shot(out, "sprache-tuerkisch-markt")
    if "Lidl marketinde gözlemlenenler" not in labels(out, "sprache-tuerkisch-markt"):
        failures.append("Sprachvorschau: der Markt zeigt keine türkische Überschrift")

    deeplink("einstellungen/sprache")
    if not tap_text("Sistem", wait=12) or not wait_for_locale_text("System", checked=True):
        failures.append("Sprachvorschau: Systemwahl ist nach dem Rundgang nicht wieder aktiv")
    return failures


def main() -> int:
    apk, out = sys.argv[1], Path(sys.argv[2])
    (out / "debug").mkdir(parents=True, exist_ok=True)
    print(adb("install", "-r", apk), flush=True)
    language_preview = "--language-preview" in sys.argv[3:]
    if language_preview:
        shell(f"cmd locale set-app-locales {PKG} --user 0 --locales de-DE")
        if "de-DE" not in shell(f"cmd locale get-app-locales {PKG} --user 0"):
            raise RuntimeError("Die deutsche Ausgangssprache konnte im Emulator nicht gesetzt werden")
    adb("logcat", "-c")
    shell(f"pm grant {PKG} android.permission.POST_NOTIFICATIONS")
    shell("pm disable-user --user 0 com.google.android.apps.nexuslauncher")
    ps.demo_status_bar()
    ps.wait_for_network(limit=30 if "--basket-only" in sys.argv[3:] else 180)

    # Die Sprachwahl zuerst aus dem Gastprofil prüfen, bevor der längere Einkaufsrundgang beginnt.
    ps.launch()
    tap_text("Überspringen")
    time.sleep(3)
    failures = check_language_preview(out) if language_preview else []
    if not failures:
        deeplink("einstellungen/standort")
        if tap_text("PLZ oder Ort", exact=False):
            type_text(ps.PLZ)
        hide_keyboard()
        tap_text("Märkte suchen", lowest=True)
        time.sleep(20)

        failures = basket_only(out) if "--basket-only" in sys.argv[3:] else tour(out)
        if language_preview and not failures:
            failures += check_localized_journey(out)

    shell("cmd uimode night auto")
    shell("wm size reset")
    shell("wm density reset")
    ps.save_logcat(out)
    logcat = (out / "debug" / "logcat.txt").read_text()
    if any("E/AndroidRuntime" in line and f"Process: {PKG}, PID:" in line for line in logcat.splitlines()):
        failures.append("Korblo-App-Absturz in Logcat")
    (out / "ux.txt").write_text(
        f"Hinweise: {ps.problems!r}\nFehlerbildschirme: {ps.error_screens!r}\nAbnahmefehler: {failures!r}\n")
    print("Hinweise:", ps.problems or "keine", flush=True)
    print("Abnahmefehler:", failures or "keine", flush=True)
    return int(bool(failures or ps.error_screens))


if __name__ == "__main__":
    sys.exit(main())
