# Korblo – Screen-Plan (alle Seiten)

Stand 06.12.2026, Tabs, Begriffe und Preisanzeige nachgezogen am 09.12.2026. Sitemap aus dem
Google-Stitch-Konzept „Preisfuchs Grocery Comparison App“ (Codename). Farben, Schrift, Zeichen und Begriffe
nach `docs/BRANDING.md`. Die Suchzeile steht am Start oben.
Kompakte Listen und die Darstellung von Mengen und Summen verbinden die wichtigsten Ansichten.
[Instacart-Warenkorb bei Mobbin](https://mobbin.com/explore/screens/2460223f-204a-4a16-b49b-bc281aa908da),
[Gopuff-Warenkorb bei Mobbin](https://mobbin.com/explore/screens/d1284564-8954-4599-8e22-f6af5fc8d371)

## Grundregeln fuer alle Screens

- Jeder Preis zeigt nur das Beobachtungsdatum (`03.12.26`) klein unten rechts. Die Quelle steht nicht am Preis,
  sondern auf der Seite „Datenquellen“ (Betreiberentscheidung 08.12.2026).
- Keine Woerter wie "Live", "Echtzeit", "Verifiziert"; Preise sind Beobachtungen.
- Ein einziger Standort (PLZ + Radius), ueberall gleich.
- Deutschlandweit: keine BW-Badges oder BW-Claims; "72070 Tuebingen" ist nur ein Beispiel-Standort.
- Marktlogos ab 48 pt. Produktfotos zeigen die passende Packung. Bei einer Bildlücke erscheint ein Kategoriesymbol.
- App ist ohne Konto nutzbar; Konto ist optional (nur fuer Sync zwischen Geraeten).
- Tab-Bar: Start · Suche · Angebote · Liste · Profil. Favoriten liegen im Tab Liste.

## Uebersicht (Sitemap)

```
Onboarding ─ Splash → Intro (3) → Standort → Lieblingsmaerkte → Mitteilungen
Start ─┬─ Kategorien ─ Kategorie-Detail
       └─ Mitteilungen (Glocke)
Angebote ─ Alle Angebote ─ Markt-Detail ─ Maerkte-Karte
Suche ─┬─ Suchergebnisse ─ Filter & Sortierung (Sheet)
       ├─ Barcode-Scanner ─ Scan-Ergebnis
       └─ Kein Treffer / Produkt vorschlagen
Produkt ─┬─ Produktdetail ─ Preisverlauf (gross)
         ├─ Preisalarm setzen (Sheet)
         ├─ "Woher kommt dieser Preis?" (Sheet)
         ├─ Preis melden / korrigieren
         └─ Kassenbon scannen ─ Bon prüfen ─ Danke
Liste ─┬─ Einkaufsliste (aktiv) ─ Leerer Zustand
       ├─ Marktvergleich & Aufteilen
       ├─ Einkaufsmodus (im Markt abhaken)
       ├─ Meine Listen (mehrere) ─ Liste teilen
       ├─ Einkauf abgeschlossen / Ersparnis
       └─ Favoriten & Preisalarme ─ Alarm bearbeiten
Profil ─┬─ Profil-Uebersicht (Ersparnis-Statistik)
        ├─ Standort & Radius
        ├─ Meine Maerkte
        ├─ Mitteilungen-Einstellungen
        ├─ Darstellung (Automatisch/Hell/Dunkel, Schriftgroesse)
        ├─ Konto (optional: Anmelden, Sync, Daten loeschen)
        ├─ Datenquellen & Transparenz
        ├─ Hilfe & FAQ / Feedback
        └─ Rechtliches (Impressum, Datenschutz, Lizenzen)
Systemzustaende ─ Laden (Skeleton) · Offline · Fehler · Leere Zustaende
```

## Screens im Detail

### A. Onboarding
1. **Splash** – Preisschild-Zeichen auf hellem Grund.
2. **Intro 1–3** (Swipe) – Preise vergleichen · Liste guenstig aufteilen · Ehrliche Preise mit Datum.
3. **Standort** – PLZ-Eingabe, "Meinen Standort verwenden", Radius-Stufen 2 / 5 / 10 / 15 / 25 km (Standard 5 km, siehe `docs/SUCHE.md`), Vorschau Anzahl Maerkte.
4. **Lieblingsmaerkte** – Raster mit Marktlogos + Entfernung, Mehrfachauswahl.
5. **Mitteilungen** – Nutzen erklaeren (Preisalarme, Wochenangebote), "Erlauben" / "Spaeter".

### B. Start
6. **Start v2** – (fertig) Suche-Hero, Maerkte-Reihe, Angebots-Slider, Listen-Karte, Kategorien, Gerade guenstig.
7. **Alle Angebote** – Filter-Chips nach Markt, Wochenwechsel („Diese Woche“ / „Nächste Woche“ mit Datum, z. B. 5.–11. Oktober; nie „KW“), Raster 2-spaltig, Sortierung (Rabatt, Preis).
8. **Kategorien-Uebersicht** – alle Kategorien mit Unterkategorien.
9. **Kategorie-Detail** – Unterkategorie-Chips, Produktliste mit guenstigstem Preis + Markt, Sortierung Grundpreis.
10. **Markt-Detail** – Logo, Filiale, Adresse, Oeffnungszeiten, Entfernung, "Route", Angebote dieses Markts, Quelle.
11. **Maerkte-Karte** – Karte (OpenStreetMap-Stil) mit Pins, Liste unten als Bottom-Sheet.
12. **Mitteilungen** (Glocke) – Inbox: ausgeloeste Preisalarme, neue Wochenangebote, gelesen/ungelesen.

### C. Suche
13. **Suche (leer)** – Verlauf, beliebt in deiner Naehe, Kategorien-Shortcuts.
14. **Suchergebnisse** – Treffer mit Bild, Groesse, Grundpreis, guenstigster Markt, Anzahl Maerkte, "+" bzw. „Auf die Liste“.
    Artikel mit Preis stehen immer zuerst; Katalogartikel ohne Preis folgen alphabetisch mit „Noch kein Preis“,
    „Vergleichbar: <Basics-Typ> ab <Preis> je <Menge>“ (öffnet den Typ) und „Preis melden“. Web: bei einer Suche
    unter „Preise vergleichen“ zusätzlich der Abschnitt „Im Katalog, noch ohne Preis“ (nicht bei „Nur Basics“ und
    nicht in der Markt-Ansicht); ohne Suchbegriff bleibt er weg.
15. **Filter & Sortierung (Sheet)** – Maerkte, Kategorie, Bio, Nur Angebote, Eigenmarke/Marke, Höchstens 14 Tage alt, Sortierung Empfohlen/Preis/Grundpreis/Rabatt/Neueste/Entfernung (Stand 09.12.2026 in `docs/SUCHE.md`).
    Schalter **„Nur Basics“** (Standard aus): nur Produkttypen aller Marken mit einem Preis je Menge statt einzelner
    Artikel; auch direkt in der Suche bzw. bei „Preise vergleichen“ (Web). Details und Typenliste: `docs/BASICS.md`.
16. **Barcode-Scanner** – (fertig) Kamera-Sucher, EAN manuell.
17. **Scan-Ergebnis** – Produkt erkannt → Preisvergleich kompakt, „Auf die Liste“, "Alarm setzen".
18. **Kein Treffer** – freundlicher Leerzustand, Vorschlaege, "Produkt vorschlagen".

### D. Produkt
19. **Produktdetail** – (fertig) Preis-Rangliste mit Datum je Preis, Preisindikator, Verlauf.
    Abschnitt **„Andere Größen“** (alle drei Apps): dasselbe Produkt (`family_key`) in anderen Packungen mit
    Größe, günstigstem aktuellem Preis, Grundpreis und Datum; sortiert nach Grundpreis, Größen ohne Preis zuletzt
    („Noch kein Preis“). Antippen öffnet die Größe (Web: nur Größen, die als Produkt mit Preisen geladen sind).
    Dubletten (gleiche Familie und Größe, anderer Barcode) zeigen Katalog und Suche als eine Zeile.
20. **Preisverlauf gross** – Zeitraum 4W/8W/6M, pro Markt umschaltbar, Tiefst-/Hoechstpreis.
21. **Preisalarm setzen (Sheet)** – Wunschpreis-Stepper, Maerkte waehlen, Push an/aus.
22. **Woher kommt dieser Preis? (Sheet)** – Quelle, Datum, Gueltigkeit, Hinweis "Beobachtung, kein garantierter Preis".
23. **Preis melden** – Preis falsch / Produkt nicht verfuegbar / neuer Preis, optional Foto vom Preisschild.
24. **Kassenbon scannen** (alle drei Apps, 09.12.2026; Vertrag `docs/KASSENBON.md`, Plan `docs/KASSENBON_PLAN.md`).
    Nur angemeldet. Foto aufnehmen oder wählen → Texterkennung auf dem Gerät (iPhone: Apple Vision, Android: ML Kit,
    Web: Tesseract im Browser) → „N Zeilen erkannt“ und „Bon prüfen“ (erst dann geht der Text an Korblo,
    `receipt_preview`). **Bon prüfen:** Kette (Pflicht; Kettenkacheln, weitere erkannte Ketten; „Diese Kette ist bei
    Korblo noch nicht dabei“ z. B. bei dm), Filiale (optional, „Andere Filiale / weiß nicht“), Kaufdatum (höchstens
    30 Tage alt), je Position Bon-Name, Menge (Stück oder kg), Einzelpreis und Rabatt; Artikelvorschlag vorausgewählt
    ab Score 0,6 oder bei bestätigter Zuordnung, ändern über andere Vorschläge oder die Katalogsuche, „Ohne Artikel –
    wird nicht übernommen“, weglassen; aufklappbar „Nicht übernommen (n)“. Hinweis: Preise werden geprüft, bevor sie
    erscheinen; das Foto ist nur Beleg und wird nach der Prüfung gelöscht. **Senden:** Foto-Upload
    (`receipt-photos`, JPEG ≤ 3 MB), `submit_receipt`, Danke-Seite „Danke! Wir prüfen deinen Bon. Die Preise
    erscheinen nach der Prüfung.“
    - Web: Dialog, erreichbar über „Ganzen Kassenbon scannen“ in „Preis melden“ und „Kassenbon scannen“ im
      Produktblatt. Tesseract lädt beim ersten Scan von jsDelivr (feste Versionen). Ohne Filialwahl (nur Kette).
    - Android: Route `/kassenbon` (Modal), Link „Ganzen Kassenbon scannen“ in „Preis melden“. In Expo Go und im Web
      nur der Hinweis „Kassenbon-Scan geht in der installierten App“.
    - iPhone: Sheet `ReceiptScanScreen` über „Ganzen Kassenbon scannen“ im Produktblatt. Aufnahme mit Apples
      Dokumentscanner (bis zu 3 Teile, gerade gerückt) oder Foto wählen; Filiale per Ort/PLZ-Suche in der Kette.

### E. Liste (Tab)
24. **Einkaufsliste** – (fertig) gruppiert nach Kategorie, Mengen, Abhaken.
25. **Leere Liste** – Korbsymbol, „Erste Artikel hinzufügen“, Vorschläge.
26. **Marktvergleich & Aufteilen** – Gesamtsumme pro Markt, fehlende Artikel je Markt, "Alles bei einem Markt" vs. "Auf 2 Maerkte aufteilen", Ersparnis, Route.
27. **Einkaufsmodus** – grosse Abhak-Zeilen, sortiert nach Gang, Fortschritt, Bildschirm bleibt an.
28. **Meine Listen** – mehrere Listen (Wocheneinkauf, Party, WG), neue Liste, Teilen.
29. **Liste teilen** – Link / QR-Code, Mitglieder.
30. **Einkauf abgeschlossen** – Zusammenfassung, geschaetzte Ersparnis (als Schaetzung gekennzeichnet).

### E2. Familie & Gruppen (gemeinsame Listen)
45. **Login-Sheet** – erscheint erst beim Teilen/Sync: "Mit Apple", "Mit Google", "Mit E-Mail".
46. **Haushalt / Gruppe** – Name ("Familie Mueller"), Mitglieder mit Avatar und Rolle (Admin/Mitglied), Einladen, gemeinsame Listen.
47. **Gruppe erstellen** – Typ (Familie, WG, Freunde), Name, Emoji/Farbe, Mitglieder einladen.
48. **Einladung annehmen** – "Anna laedt dich in Familie Mueller ein", Vorschau der Listen, Beitreten.
49. **Gemeinsame Liste** – Artikel mit Avatar "hinzugefuegt von", wer kauft wo ein ("Ich gehe zu Lidl"), abgehakt von, synchronisiert-Hinweis mit Uhrzeit.
50. **Aktivitaet** – Verlauf: wer hat was hinzugefuegt/abgehakt, Push "Papa hat 3 Artikel abgehakt".

### F. Favoriten (im Tab Liste, kein eigener Tab mehr)
31. **Favoriten & Preisalarme** – (fertig) Tabs Aktiv / Ausgeloest / Verlauf.
32. **Alarm bearbeiten** – Wunschpreis aendern, pausieren, loeschen.

### G. Profil
33. **Profil-Uebersicht** – Avatar/Name optional, Ersparnis-Statistik (Monat), Menue-Liste aller Einstellungen.
34. **Standort & Radius** – wie Onboarding, mit Kartenvorschau.
35. **Meine Maerkte** – Maerkte an/aus, Reihenfolge.
36. **Mitteilungen-Einstellungen** – Preisalarme, Wochenangebote, Ruhezeiten.
37. **Darstellung** – Automatisch/Hell/Dunkel, Grundpreis immer anzeigen.
38. **Konto (optional)** – Anmelden mit Apple/E-Mail, Sync, Daten exportieren, Konto/Daten loeschen.
39. **Datenquellen & Transparenz** – Open Prices, Open Food Facts, Prospekte, OSM; letzte Aktualisierung pro Quelle; Haftungshinweis.
40. **Hilfe & FAQ / Feedback** – haeufige Fragen, Feedback-Formular.
41. **Rechtliches** – Impressum, Datenschutz, Lizenzen (ODbL etc.).

### H. Systemzustaende
42. **Laden** – Skeleton-Karten.
43. **Offline** – zuletzt geladene Daten mit Datum, "Erneut versuchen".
44. **Fehler** – sachliche Meldung mit passendem Symbol und Aktion zur Wiederholung.

## Stitch-Generierung (Reihenfolge)

| Block | Screens |
|---|---|
| 1 | Onboarding 1–5 |
| 2 | Alle Angebote, Kategorien, Kategorie-Detail, Markt-Detail, Maerkte-Karte, Mitteilungen |
| 3 | Suche leer, Suchergebnisse, Filter-Sheet, Scan-Ergebnis, Kein Treffer |
| 4 | Preisverlauf gross, Preisalarm-Sheet, Quelle-Sheet, Preis melden |
| 5 | Leere Liste, Marktvergleich, Einkaufsmodus, Meine Listen, Liste teilen, Einkauf abgeschlossen |
| 6 | Alarm bearbeiten, Profil-Uebersicht, Standort, Meine Maerkte, Mitteilungen, Darstellung |
| 7 | Konto, Datenquellen, Hilfe, Rechtliches, Laden/Offline/Fehler |
| 8 | Monetarisierung: Datenschutz-Einwilligung, Plus-Paywall, Plus verwalten, Start mit Anzeige, Suchergebnisse mit Anzeige, Produktdetail mit Partnerlink (siehe `MONETARISIERUNG.md`) |
| 9 | Konsistenz-Runde ueber alle Screens |
| 10 | Mobbin-Referenzen (Gopuff, Glovo, Wolt): Start v2, Produktdetail als Bottom-Sheet, Kategorie-Detail, Suchergebnisse, Filter-Sheet, Markt-Detail, Plus-Paywall |
| 11 | Login mit Google, Familie & Gruppen (Screens 45–50) |

Login-Anbieter: Apple, Google, E-Mail. Login ist nur fuer Sync/Teilen noetig.
