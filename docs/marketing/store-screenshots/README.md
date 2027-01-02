# Korblo · Store-Screenshot-Entwurf

Stand 20.12.2026. Die Reihenfolge und Überschriften folgen dem [Koordinationsbeschluss](../../ERSTER_NUTZEN_UND_VERTRAUEN.md#korblo-in-den-stores) aus `4057b54`. Die PNGs sind für die interne Abnahme. Für den veröffentlichten Satz werden die Preisansichten mit frischen Beobachtungen aus dem freigegebenen App-Build aufgenommen.

| Reihenfolge | Motiv | iPhone · 1320 × 2868 | Android · 1080 × 2240 |
| --- | --- | --- | --- |
| 1 | Lebensmittelpreise vergleichen | [PNG](iphone/01-preise.png) | [PNG](android/01-preise.png) |
| 2 | Deinen Einkauf als Korb vergleichen | [PNG](iphone/02-korb.png) | [PNG](android/02-korb.png) |
| 3 | Gemeinsam einkaufen | [PNG](iphone/03-gemeinsam.png) | [PNG](android/03-gemeinsam.png) |

## Gestaltete iPhone-Sechserserie für Version 1.0.1 (20)

Die bestätigte Gestaltung vom 21.12.2026 verbindet sechs Bilder durch ein durchgehendes Band,
abwechselnd geneigte iPhone-Rahmen und vergrößerte App-Details. Die archivierten Originale und
ihre Vorlage liegen auf dem NAS unter `Projekte/Korblo/Medien/Store-Bilder-Originale-20261221-iPhone-Sechserserie/`.
Die separaten, aktuellen Barilla-Sätze zur Sichtfreigabe liegen unter
`Projekte/Korblo/Exporte/Korblo_iPhone_App-Store_DE_Build-20_Sechserserie_20270102/`.

| iPhone-Variante | Format | Native Quellen |
| --- | --- | --- |
| 17 Pro | 1206 × 2622, 6 RGB-PNGs | Lauf 53186261200 (01–03), Lauf 53237507333 (04–06) |
| 17 Pro Max | 1320 × 2868, 6 RGB-PNGs | Lauf 53186261200 (01–03), Lauf 53239341822 (04–06) |

Reihenfolge der Bilder ist Preise, Korb, Gemeinsam einkaufen, Produktsuche, Grundpreis und
Einkaufsmodus. Die App-Ansichten stammen aus nativen Aufnahmen. Die vorstehenden Details sind
Ausschnitte dieser Aufnahmen. Für das Teilen-Motiv liegen Korb und Teilen-Blatt aus aufeinanderfolgenden
Schritten übereinander. Die Quellbelege und die Kontaktbögen liegen im Exportordner.
[Aufnahmelauf 17 Pro](https://github.com/HamidK193/Korblo/actions/runs/53237507333) ·
[Aufnahmelauf 17 Pro Max](https://github.com/HamidK193/Korblo/actions/runs/53239341822)

### iPhone Duo außen

Im selben NAS-Export liegt die Galerie unter `iPhone-Duo-Aussen_1398x2034/`.
Die sechs RGB-PNGs ohne Alpha zeigen das native Außendisplay mit Seitennavigation.
`Vorschau-iPhone-Duo-Aussen.png` zeigt alle Motive in Reihenfolge.

Motiv 05 verbindet das native Produktdetail mit der nativen Suchkarte desselben Barilla-Artikels
auf dem Duo. Die Karte verdeckt die hintere Händlerzeile. Penny, 0,79 €, 1,58 €/kg und das
Beobachtungsdatum 31.12.26 sind vollständig lesbar. Die große Packung und die Korbaktion
bleiben sichtbar. `Quellbeleg-iPhone-Duo-Aussen.json` nennt beide nativen Aufnahmen.
Der Aufnahmeschritt für die Außenpose war erfolgreich und lieferte Artefakt 18442705977.
Der anschließende Lauf der übrigen UI-Tests ist fehlgeschlagen.
[Duo-Aufnahmelauf](https://github.com/HamidK193/Korblo/actions/runs/53238881708)

### iPad Pro 13 Zoll (M5)

Der vollständige Satz liegt im selben NAS-Export unter `iPad-Pro-13-M5_2064x2752/`.
Die sechs RGB-PNGs ohne Alpha verwenden einen neutralen Tabletrahmen und vollständige
native iPad-Aufnahmen. `Vorschau-iPad-Pro-13-M5.png` zeigt alle Motive in Reihenfolge.
Die Aufnahme für 01 stammt aus Lauf 53235595351. Die Motive 02, 03 und 06 stammen aus
Lauf 53242401391, Artefakt 18442778455. Sie zeigen denselben Gastkorb mit drei Artikeln,
ca. 8,07 €, beiden Teilen-Aktionen und einem abgehakten Artikel im Einkaufsmodus.
Die Motive 04 und 05 dokumentieren den Aufnahmestand vor der Korrektur der Suchnavigation
aus Lauf 53238012205. `Quellbeleg-iPad-Pro-13-M5.json` nennt die Originaldateien und Ausschnitte.
[Nativer iPad-Korblauf](https://github.com/HamidK193/Korblo/actions/runs/53242401391)

## Früherer iPhone-Dreiersatz für Version 1.0.1 (20)

Am 02.01.2027 mit denselben Headlines, Markenfarben und Rahmen aus `a96152f` vorbereitet.
Der Betreiber hat für die Store-Seite stattdessen die Gestaltung der zusammenhängenden Sechserserie gewählt.

NAS-Export `Projekte/Korblo/Exporte/Korblo_iPhone_App-Store_DE_Build-20_1206x2622/`.
Die Upload-Reihenfolge ist `01-preise.png`, `02-korb.png`, `03-gemeinsam.png`.
Alle Dateien sind RGB-PNGs ohne Alpha und messen 1206 × 2622 Pixel im Hochformat.
[Apple-Vorgaben für iPhone Dynamic Island mittel](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)

Die vollständigen App-Ansichten stammen aus `Medien/App-Store-20270101/53186261200/iPhone 17 Pro/`
und sind im Export proportional skaliert. Der iOS-Quellbaum des Prüflaufs (`b49761b`) stimmt
mit dem des Builds 20 (`78990fa`) überein. [Aufnahmen](https://github.com/HamidK193/Korblo/actions/runs/53186261200) · [TestFlight-Build](https://github.com/HamidK193/Korblo/actions/runs/53190035914)

Bei 240 und 320 Pixeln Motivbreite wurden Überschriften, Kernaussagen und Aktionen geprüft.
Die Preise sind Beobachtungen vom 31.12.26. Der Korb zeigt ca. 6,26 € für vier von vier Artikeln
mit Preis. Das Teilen-Blatt enthält beide Aktionen und keine persönlichen Daten. Das
schwarze Mowi-„Special Edition“-Pack entspricht der Händlerabbildung für „Mowi Essential
Räucherlachs“ (100 g, 1,99 €). [EDEKA-Angebotsbeleg](https://www.edeka.de/maerkte/403583/angebote/)

## Quellen und Sichtprüfung

Die Quellpfade beziehen sich auf `artifacts/koordination-ux/` im Hauptordner. Der Pfad für Android 03 beginnt direkt im Hauptordner. Die App-Aufnahmen bleiben vollständig und werden proportional skaliert. Außen stehen die [Korblo-Wortmarke, Fredoka und die Markenfarben](../../BRANDING.md).

| Entwurf | Aufnahme | Sichtbefund |
| --- | --- | --- |
| iPhone 01 | `iphone-kacheln/Kacheln-Angebote-light-2.png` | Unter anderem Chio Tortillas und Coca-Cola mit Preis, Edeka und Datum `17.12.26`. |
| iPhone 02 | `iphone-eckknopf/run1/Korb-Ein-Laden-Teilsumme.png` | „Ein Laden“, Rewe mit „Teilsumme (2 von 3 Artikeln)“, Datum `06.05.26` und sichtbarer Demo-Hinweis. Diese frühere Aufnahme zeigt „Preisvergleich“ einzeilig, während der Titel im jüngeren Lauf ungünstig umbricht. |
| iPhone 03 | `iphone-gemeinsam/Korb-teilen-Blatt-light.png` | „Korb teilen“, „Gemeinsam bearbeiten“ und „Als Kopie senden“. Sichtbar ist der Testkorb „Teilen light“. Die Ansicht zeigt keine persönlichen Daten oder Einladungscodes. |
| Android 01 | `android-angebote-karten/klein-angebote-1.png` | Pepsi und Mowi-Räucherlachs mit Preis, Edeka und Datum `17.12.26`. Der Prüflauf meldet „kein Netz im Emulator“. Die gewählte Aufnahme zeigt Angebotskarten. |
| Android 02 | `android-angebote-karten/klein-korb-1.png` | „Ein Laden“, Penny mit „Teilsumme (1 von 4 Artikeln)“, Datum `03.12.26` und Hinweis auf fehlende Preise. |
| Android 03 | `artifacts/tiktok-erstnutzen/android/android-korb-teilen-store.png` | „Korb teilen“ für 4 Artikel. „Gemeinsam bearbeiten“ und „Als Kopie senden“ sind bei 240 und 320 Pixeln lesbar. Die Ansicht zeigt keine persönlichen Daten. [Prüflauf 50648756693](https://github.com/HamidK193/Korblo/actions/runs/50648756693) |

Die PNGs wurden in voller Größe sowie als Vorschau bei 240 und 320 Pixeln Motivbreite geprüft. Bei 240 Pixeln bleiben die Überschriften, Hauptpreise und Teilen-Aktionen erkennbar. Die Datumsziffern und Angaben zur Abdeckung sind dort sehr klein und lassen sich bei 320 Pixeln besser lesen. Die Preisangaben und Datumsziffern stammen aus den jeweiligen App-Aufnahmen.

Für Motiv 2 wird je Plattform ein frischer Korbvergleich mit sichtbarer Preisabdeckung und Beobachtungsdatum benötigt. Der iPhone-Testkorb „Teilen light“ kann für den freigegebenen Satz einen neutralen Namen wie „Wocheneinkauf“ erhalten.

## Erneut rendern

Das Skript verwendet Python ab 3.10, Pillow und CairoSVG. Bei einem neuen Prüflauf die ausgewählten Aufnahmen in `SOURCES` aktualisieren. Die fertigen PNGs liegen in den Unterordnern `iphone/` und `android/`.

```bash
python3 docs/marketing/store-screenshots/render.py \
  /pfad/zum/hauptordner/artifacts/koordination-ux \
  docs/marketing/store-screenshots \
  --android-teilen /pfad/zum/hauptordner/artifacts/tiktok-erstnutzen/android/android-korb-teilen-store.png
```
