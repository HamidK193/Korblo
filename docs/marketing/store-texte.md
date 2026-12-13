# Store-Texte (Entwurf)

Stand: 13.12.2026, Marketing. **Entwurf, nichts eingereicht.** Eintragen macht der Chat „Apps & Domain“ nach
Freigabe durch den Betreiber (`docs/KOORDINATION.md`). Die bisherigen Texte in `docs/APP_STORE_RELEASE.md`
(Abschnitt 5) und `docs/STORES.md` („Play-Store-Eintrag“) bleiben gültig, bis dieser Entwurf freigegeben ist.

Was sich gegenüber den bisherigen Texten ändert und warum:

- **Name mit Suchwort.** Der Name ist das stärkste Suchsignal in beiden Stores. „Korblo“ allein sucht niemand.
  Auf dem Homescreen bleibt „Korblo“ (`CFBundleDisplayName` bzw. App-Label).
- **„Korb“ statt „Einkaufsliste“** in der Beschreibung, wie in der App (seit 12.12.2026). „Einkaufsliste“ bleibt
  als Suchwort (Apple: Schlüsselwortfeld; Google: einmal im Text), weil Menschen danach suchen.
- **Neu seit dem letzten Text:** Karte mit Märkten und Umkreis, „Meinen Standort verwenden“, Einkaufsmodus,
  Favoriten. Der alte iPhone-Text sagt noch „Postleitzahl bleibt auf deinem iPhone“; das stimmt seit 1.0.1 (2)
  nicht mehr ganz (die PLZ geht mit der Marktsuche an den Server, `docs/APP_STORE_RELEASE.md`). Neuer Satz unten.
- **Ehrlich:** „beobachtete Preise“, „mit Datum“, „nicht käuflich“, keine Live-Preise, kein „bester“,
  kein „Nr. 1“, keine Prozent-Ersparnis.

## Apple App Store

| Feld | Text | Zeichen |
|---|---|---|
| Name (max. 30) | `Korblo – Lebensmittelpreise` | 27 |
| Untertitel (max. 30) | `Supermarkt-Preisvergleich` | 25 |
| Schlüsselwörter (max. 100) | `einkaufsliste,angebote,sparen,günstig,discounter,lebensmittel,barcode,kassenbon,preisalarm,haushalt` | 99 |
| Werbetext (max. 170, jederzeit änderbar, zählt nicht für die Suche) | `Wo ist dein Einkauf heute am günstigsten? Korblo vergleicht beobachtete Preise der Supermärkte in deiner Nähe – kostenlos, mit Datum an jedem Preis.` | 148 |

Regeln dahinter (Apple, Stand 2026): Name, Untertitel und Schlüsselwörter zählen für die Suche, Werbetext und
Beschreibung nicht. Wörter nicht doppelt in Name, Untertitel und Schlüsselwortfeld; keine Marken- oder
Konkurrenznamen im Schlüsselwortfeld (Richtlinie 2.3.7). Quellen in `docs/MARKETING.md`, Abschnitt 7.

Ausweichname, falls „Korblo – Lebensmittelpreise“ abgelehnt wird oder schon vergeben ist:
`Korblo: Preise vergleichen` (26).

### Beschreibung (max. 4000)

```text
Wo kaufst du heute am günstigsten ein? Korblo zeigt dir die Preise der Supermärkte in deiner Nähe – für einzelne Produkte und für deinen ganzen Einkauf.

So geht's
1. Postleitzahl eingeben oder „Meinen Standort verwenden“ – Korblo nutzt nur den ungefähren Standort.
2. Umkreis wählen. Die Karte zeigt dir die Märkte in der Nähe, etwa Aldi, Lidl, Rewe, Edeka, Kaufland, Penny, Netto und Norma.
3. Produkte suchen oder den Barcode scannen und die Preise der Märkte nebeneinander sehen.

WAS KORBLO KANN
• Preise mehrerer Supermärkte vergleichen
• Deinen Korb füllen und sehen, welcher Markt für den ganzen Einkauf am günstigsten ist
• Einkaufsmodus: im Laden abhaken, was schon im Wagen liegt
• Favoriten für Produkte, die du oft kaufst
• Korb mit Familie oder Mitbewohnern teilen
• Preisalarm, wenn ein Produkt günstiger wird
• Kassenbon fotografieren und Preise beitragen – die Texterkennung läuft auf deinem iPhone
• Falsche Preise mit einem Tipp melden

EHRLICHE PREISE
Jeder Preis ist eine Beobachtung mit Datum. So siehst du immer, wie aktuell eine Angabe ist. Korblo zeigt keine Live-Preise und garantiert keine Filialpreise. Die Reihenfolge der Märkte richtet sich nur nach dem Preis. Sie ist nicht käuflich.

Korblo ist zum Nachschauen da: Du vergleichst in der App und kaufst wie gewohnt im Laden.

DATEN UND DATENSCHUTZ
Korblo nutzt freie Quellen wie Open Prices, Open Food Facts und OpenStreetMap sowie Preise, die Nutzerinnen und Nutzer melden. Für die Marktsuche reicht eine Postleitzahl; dein genauer Standort wird nie abgefragt. Fotos von Kassenbons löschen wir spätestens 30 Tage nach der Prüfung. Suchen und Vergleichen geht ohne Konto; ein Konto brauchst du nur für Preismeldungen, Preisalarme und geteilte Körbe.

KORBLO WÄCHST MIT DIR
Korblo ist neu. In manchen Gegenden gibt es noch wenige Preise. Jeder gemeldete Preis und jeder Kassenbon hilft allen in deiner Nähe.

Fragen und Ideen: support@korblo.de
```

Absatz für die Zeit **nach** der Testphase (erst einfügen, wenn Plus kaufbar ist; Apple verlangt dann in der
Beschreibung Preis, Laufzeit und Links zu Nutzungsbedingungen und Datenschutz):

```text
KORBLO PLUS (OPTIONAL)
Vergleichen, Korb und Preise melden bleiben kostenlos. Korblo Plus ist für Familien und Vielnutzer: mehr Gruppen und Personen, mehr gemeinsame Körbe, unbegrenzte Preisalarme und längerer Preisverlauf. 1,99 € im Monat oder 12,99 € im Jahr, 14 Tage kostenlos testen. Das Abo verlängert sich automatisch und lässt sich jederzeit in den Einstellungen deines Apple-Kontos kündigen.
Nutzungsbedingungen: https://korblo.de/agb/ · Datenschutz: https://korblo.de/datenschutz/
```

(Die Seite `korblo.de/agb/` gibt es noch nicht; Auftrag an die Website, sobald die AGB stehen.)

### Was ist neu (Version 1.0.1)

```text
Willkommen bei Korblo! Die erste Version für alle: Preise vergleichen, Korb füllen, Märkte auf der Karte sehen. Schreib uns, was fehlt: support@korblo.de
```

## Google Play

| Feld | Text | Zeichen |
|---|---|---|
| App-Name (max. 30) | `Korblo – Lebensmittelpreise` | 27 |
| Kurzbeschreibung (max. 80) | `Preise der Supermärkte in deiner Nähe vergleichen – mit Datum an jedem Preis.` | 77 |

Google Play hat kein Schlüsselwortfeld. Es zählen Name, Kurzbeschreibung und Beschreibung, natürlich geschrieben;
Wortlisten und Wiederholungen schaden. Keine Aufforderungen wie „Jetzt laden“, kein „beste“ oder „Nr. 1“.

### Beschreibung (max. 4000)

```text
Wo kaufst du heute am günstigsten ein? Korblo ist ein Preisvergleich für Lebensmittel: Du siehst die Preise der Supermärkte in deiner Nähe – für einzelne Produkte und für deinen ganzen Einkauf.

SO GEHT'S
1. Postleitzahl eingeben oder „Meinen Standort verwenden“ – Korblo nutzt nur den ungefähren Standort.
2. Umkreis wählen. Die Karte zeigt dir die Supermärkte in der Nähe, etwa Aldi, Lidl, Rewe, Edeka, Kaufland, Penny, Netto und Norma.
3. Produkte suchen oder den Barcode scannen und die Preise nebeneinander sehen.

WAS KORBLO KANN
• Supermarktpreise vergleichen, Produkt für Produkt
• Deinen Korb füllen – wie eine Einkaufsliste – und sehen, welcher Markt für den ganzen Einkauf am günstigsten ist
• Einkaufsmodus: im Laden abhaken, was schon im Wagen liegt
• Favoriten für Produkte, die du oft kaufst
• Korb mit Familie oder Mitbewohnern teilen
• Preisalarm, wenn ein Produkt günstiger wird
• Kassenbon fotografieren und Preise beitragen – die Texterkennung läuft auf deinem Handy
• Falsche Preise mit einem Tipp melden

EHRLICHE PREISE
Jeder Preis ist eine Beobachtung mit Datum. So siehst du immer, wie aktuell eine Angabe ist. Korblo zeigt keine Live-Preise und garantiert keine Filialpreise. Die Reihenfolge der Märkte richtet sich nur nach dem Preis. Sie ist nicht käuflich.

Korblo ist zum Nachschauen da: Du vergleichst in der App und kaufst wie gewohnt im Laden.

DATEN UND DATENSCHUTZ
Korblo nutzt freie Quellen wie Open Prices, Open Food Facts und OpenStreetMap sowie Preise, die Nutzerinnen und Nutzer melden. Dein Standort wird nur ungefähr verwendet. Fotos von Kassenbons löschen wir spätestens 30 Tage nach der Prüfung. Suchen und Vergleichen geht ohne Konto.

KORBLO WÄCHST MIT DIR
Korblo ist neu. In manchen Gegenden gibt es noch wenige Preise. Jeder gemeldete Preis und jeder Kassenbon hilft allen in deiner Nähe beim Sparen.

Fragen und Ideen: support@korblo.de
```

Plus-Absatz wie oben, mit „in deinem Google-Play-Konto kündigen“.

## Screenshots (Inhalt, Wunsch an „Apps & Domain“)

Die ersten drei Bilder entscheiden: In der Suche sieht man meist nur sie. Jedes Bild bekommt oben eine kurze
Zeile (Fredoka, Aubergine auf Butter `#FFE7A3` bzw. Seite `#FAF7F2`, `docs/BRANDING.md`). Gleiche Reihenfolge
und Zeilen in beiden Stores; Apple 6,9 Zoll (1320 × 2868), Google Handy (mind. 1080 px breit).

| # | Bildschirm | Zeile oben |
|---|---|---|
| 1 | Korb mit 6–8 Basics, oben der günstigste Markt für den ganzen Einkauf | **Wo ist dein Einkauf am günstigsten?** |
| 2 | Produkt (z. B. Butter 250 g) mit Preisen je Markt, Datum unten rechts sichtbar | **Preise der Märkte nebeneinander – mit Datum** |
| 3 | Karte mit Märkten und Umkreis | **Alle Supermärkte in deiner Nähe** |
| 4 | Suche „Milch“ mit Treffern | **Suchen oder Barcode scannen** |
| 5 | Einkaufsmodus mit abgehakten Artikeln | **Im Laden einfach abhaken** |
| 6 | Kassenbon-Scan oder „Preis melden“ | **Preise teilen, allen helfen** |

Bedingungen: echte Daten aus einer Gegend mit vielen Preisen (gleiche PLZ für alle Bilder), Datum am Preis lesbar
und nicht älter als eine Woche, keine Anzeige, kein „Plus“-Hinweis auf den ersten drei Bildern, Produktbilder
nur fertige (nach `ki-packshot`-Regeln geprüfte). Die vier Play-Bilder vom 11.12.2026 (`docs/brand/play/screenshots/handy/`)
stammen aus Build 6 und zeigen noch keine Karte; sie bleiben bis zum neuen Satz.

Vorstellungsgrafik Google Play (1024 × 500): die vorhandene `docs/brand/play/korblo-play-feature-1024x500.jpg`
reicht zum Start.
