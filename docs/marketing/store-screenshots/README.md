# Korblo · Store-Screenshot-Entwurf

Stand 20.12.2026. Die Reihenfolge und Überschriften folgen dem [Koordinationsbeschluss](../../ERSTER_NUTZEN_UND_VERTRAUEN.md#korblo-in-den-stores) aus `4057b54`. Die PNGs sind für die interne Abnahme. Für den veröffentlichten Satz werden die Preisansichten mit frischen Beobachtungen aus dem freigegebenen App-Build aufgenommen.

| Reihenfolge | Motiv | iPhone · 1320 × 2868 | Android · 1080 × 2240 |
| --- | --- | --- | --- |
| 1 | Lebensmittelpreise vergleichen | [PNG](iphone/01-preise.png) | [PNG](android/01-preise.png) |
| 2 | Deinen Einkauf als Korb vergleichen | [PNG](iphone/02-korb.png) | [PNG](android/02-korb.png) |
| 3 | Gemeinsam einkaufen | [PNG](iphone/03-gemeinsam.png) | [PNG](android/03-gemeinsam.png) |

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
