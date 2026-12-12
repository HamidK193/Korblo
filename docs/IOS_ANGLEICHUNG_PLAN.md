# Plan: iPhone-App an die Android-App angleichen (Stand 11.12.2026, abends)

Anlass: Der erste TestFlight-Build (1.0 / 261211.2009) sieht anders aus als die Android-App
(Expo Go). Bei ihm fehlen die Startanimation und die Einführung, und die Kopfzeile ist kaputt.
**Die Android-App ist die Vorlage.** Pfade: `mobile/src/…` (Android) und `ios/Preisfuchs/App/…`
(iPhone). Referenzbilder von Android: die Play-Screenshots
(01-einfuehrung … 08-erststart-maerkte).

Ohne Mac prüfen wir nur über die CI: Den Bau übernimmt `ios-checks.yml` (Xcode 27.2), die
Bilder liefern UI-Tests mit Screenshots (Phase 0). Erst wenn beides passt, läuft
`gh workflow run ios-testflight.yml --ref main`.

## Fehler im aktuellen Build (Screenshot vom 11.12., Dunkelmodus)

1. **Kopfzeile verdeckt:** `RootTabView` legt `DataNotice` per `.safeAreaInset(edge: .top)` über
   alle Tabs. Der Text „Preise sind Beobachtungen …“ überdeckt die Wortmarke und den Standort-Knopf.
2. **Braune Flächen im Dunkelmodus:** Suchfeld, Kategorie-Chips und Basics-Karten nutzen
   `AppColors.soft` (dunkel #3A3020). Android nutzt `card` (#2C2139); Butter-Flächen gibt es
   nur für die Listen-Karte und die Bestpreis-Karte.
3. **Kein Intro und keine Einführung:** Die App startet sofort in die Tabs.
4. **Andere Startseite:** Statt Text-Chips sollen runde Pastell-Kreise kommen. Es fehlen die
   Kopfzeile „Was kommt heute auf die Liste?“, der Scanner-Knopf und die Listen-Karte. Die
   Produktkarten stehen untereinander statt in einem waagrechten Slider.

## Phase 0: Bilder aus der CI (zuerst, damit jede weitere Phase prüfbar ist)

- UI-Test `ScreenshotTests` in `ios/PreisfuchsUITests/` mit Startargumenten:
  `--demo`, `--skip-intro`, `--reset-onboarding`, `--appearance=dark|light`.
- Er fotografiert Intro, Einführung (3 Folien), Start, Suche, Liste und Profil, und zwar hell
  und dunkel. Die Bilder hängt er als `XCTAttachment` mit `lifetime = .keepAlways` an.
- In `ios-checks.yml` nach dem UI-Test-Job:
  `xcrun xcresulttool export attachments --path <xcresult> --output-path shots`, danach
  `actions/upload-artifact` mit dem Namen `ios-screenshots`.
- Prüfen: Artefakt laden (`gh run download -n ios-screenshots`) und die Bilder neben die
  Android-Bilder legen.

## Phase 1: Grundlagen (Aussehen)

- **Schrift:** Fredoka SemiBold und Bold liegen schon in `ios/Preisfuchs/Resources/Fonts/` (OFL)
  und sind in `ios/project.yml` unter `UIAppFonts` eingetragen. Die PostScript-Namen sind
  `Fredoka-SemiBold` und `Fredoka-Bold`. Neu kommt `KorbloFont.swift`:
  `Font.display(_ size:, relativeTo:)` = `Font.custom("Fredoka-SemiBold", size:, relativeTo:)`.
  Damit werden Überschriften, Preise und die Summe gesetzt, wie `DisplayText` in `mobile/src/components/ui.tsx`.
- **Farben:** In `AppColors` die Android-Farben ergänzen (`mobile/src/constants/theme.ts`):
  - `butter` #FFE7A3 / #4A3C1D
  - `tile` #FFF4DC / dunkel aus theme.ts
  - `chromeLine` #EEDFCB / #3F3250
  - `fieldShadow` #F0DFC4 / dunkel aus theme.ts
  - `ring` #D23A22 / #E0492F
  - Pastelltöne (`category-icon.tsx`, hell / dunkel): mint #E3F6EC / #1F3A2F, butter #FFF0CC / #3D3220,
    peach #F6D2C4 / #45291F, lavender #E3DAF0 / #352A4A, white #FFFFFF / #2C2139.

  Neue Werte kommen in den Kontrast-Test `PaletteContrastTests`.
- **`soft` → `card`:** In `SearchField`, `CategoryStrip` und `BasicCard` (`HomeScreen.swift`)
  sowie beim „Auf der Liste“-Knopf in `ProductCard.swift` `soft` durch `card` ersetzen.
  Butter bleibt nur für die Listen-Karte und den Bestpreis.
- **DataNotice:** In `RootTabView.swift` den `.safeAreaInset` entfernen. `DataNotice` zeigt nur
  noch etwas bei Demo, Offline/Cache, gekürzten Daten oder einem Standorthinweis, sonst
  `EmptyView`. Die Karte sitzt im Inhalt von Start und Suche, wie `OfflineBanner` bei Android.
  Die Zeile „Preise sind Beobachtungen …“ fällt oben weg, denn das Datum steht ohnehin an jedem Preis.
- **Tab-Leiste:** Das Badge mit der Artikelzahl kommt an „Liste“ (`model.shoppingIDs.count`).
  Ungelesene Alarme zeigt die Glocke auf der Startseite (Phase 3). Ausgewählte Symbole werden
  gefüllt (`house.fill` usw.).

## Phase 2: Startanimation und Einführung

- **`BrandIntro.swift`** nach `mobile/src/components/brand-intro.tsx`:
  - Buchstaben: die SVG-Pfade aus `mobile/src/constants/brand-paths.ts`, genauer
    `WORDMARK_LETTERS` (k o r b l), `WORDMARK_VIEWBOX` {-4, -77, 312, 83} und `WORDMARK_RING`
    {cx 267.5, cy -35.5, r 29.75, Strich 13.5}. Die Pfade nutzen nur `M L C Z` (absolut), ein
    kleiner Parser (`SVGPath.swift`) reicht. Die Pfade per Skript nach Swift übernehmen, nicht abtippen.
  - Ablauf:
    - Der Ring startet direkt rechts neben dem „k“ (`startRingCx = k.x + k.width + 1 + ringOuter`)
      und rollt in 760 ms nach rechts (Verzögerung 260 ms, ease-out cubic). Die Gruppe wächst
      dabei von 0,72 auf 1.
    - „o r b l“ springen gestaffelt alle 95 ms auf (Feder, Start nach 340 ms, von +35 % Höhe
      und Skalierung 0,5).
    - Nach 1000 ms erscheint der Claim „Voller Korb, kleiner Preis.“, und der Ring pulsiert auf 1,16.
    - Mindestdauer 1800 ms. Ausgeblendet wird erst, wenn die Preise geladen sind
      (`model.loadedAt != nil || model.errorMessage != nil`), oder nach Tippen. Das Ausblenden
      dauert 380 ms mit Skalierung 1,06.
    - Ab 2600 ms erscheint pulsierend „Preise werden geladen …“.
    - Bei „Bewegung reduzieren“ steht die Wortmarke sofort, Ausblenden nach 700 ms.
  - Einbau: als Overlay in `PreisfuchsApp` über `RootTabView`, Hintergrund `paper`.
    Barrierefreiheit: Label „Korblo. Voller Korb, kleiner Preis.“
- **`OnboardingView.swift`** nach `mobile/src/components/onboarding.tsx`:
  - Folien:
    1. „Preise vergleichen, bevor du losgehst“ / „Sieh auf einen Blick, wo Butter, Milch und Co. in
       deiner Nähe gerade am günstigsten sind.“ Darunter die Wortmarke und die Darstellungswahl
       Automatisch/Hell/Dunkel (bindet an `AppearancePreference.storageKey`) mit „Später änderbar
       unter Profil → Darstellung.“
    2. „Einkauf clever aufteilen“ / „Korblo rechnet aus, ob sich ein Markt reicht oder ob zwei
       Märkte zusammen günstiger sind.“ (`cart.fill`)
    3. „Ehrliche Preise mit Datum“ / „Jeder Preis zeigt, wann er beobachtet wurde. Preise sind
       Beobachtungen, im Markt kann er abweichen.“ (`checkmark.shield.fill`)
  - Bedienung: „Überspringen“, Punkte für die Seiten, „Weiter“. Danach kommt der Schritt Standort
    (Inhalt von `LocationSheet` wiederverwenden). „Deine Märkte“ und das Tutorial folgen erst in Phase 5.
  - `@AppStorage("onboardingDone")`. Die Einführung läuft nach dem Intro und nur beim ersten Start.
    Im Profil kommt „Einrichtung erneut starten“ dazu.

## Phase 3: Startseite wie Android (`mobile/src/app/(tabs)/index.tsx`, `home-sections.tsx`)

Auf der Startseite die Navigationsleiste ausblenden und alles im `ScrollView` neu aufbauen:

1. **Kopf** (`HomeHeader`):
   - Fläche `chrome`, unten Radius 28, Rand `chromeLine`, reicht bis unter die Statusleiste.
   - Wortmarke (Höhe 27), Butter-Pill mit Standort („PLZ · km“ oder „Standort wählen“, öffnet
     `LocationSheet`), Glocke mit rotem Punkt bei ungelesenen Alarmen (führt zu `PriceAlertsScreen`).
   - Fredoka 29: „Was kommt heute\nauf die Liste?“
   - Such-Pill: Fläche `card`, Kapsel, Mindesthöhe 54, Schatten `fieldShadow`, Platzhalter
     „Milch, Nudeln, Kaffee …“. Absenden wechselt zur Suche.
   - Roter runder Scanner-Knopf (`barcode.viewfinder`): öffnet `BarcodeScannerSheet`, setzt die
     GTIN als Suche und wechselt zur Suche. Vorher prüfen, ob die Suche GTINs findet, sonst nachrüsten.
     Die Store-Beschreibung verspricht „Barcode scannen“.
2. **Offline-/Demo-Hinweis** (`DataNotice`, nur wenn nötig).
3. **Listen-Karte** (`HomeBasket`), Fläche `butter`, Radius 26:
   - Leer: „Deine Liste“ / „Suchen ›“ / „Noch ist deine Liste leer“ / „Leg Milch, Brot & Co. auf die
     Liste – Korblo zeigt dir, wo dein Einkauf am günstigsten ist.“
   - Gefüllt: „Deine Liste · N Artikel“ / „Zur Liste ›“, darunter `plan.headline`,
     `plan.storeNames`, `plan.coverageText` und die Summe in Fredoka 36. Die Daten kommen aus
     `model.listPlan` (wie `ListAnswerCard`).
   - Ohne Preise: „Für deine Artikel liegen in deinen Märkten noch keine Preisbeobachtungen vor.“
4. **Kategorien:**
   - Kreise 56 pt in Pastell, Symbol 26, Kurzname darunter (11 pt, extrabold).
   - Kurznamen: Obst, Brot, Molkerei, Käse, Fleisch, Veggie, Tiefkühl, Feinkost, Kochen, Frühstück,
     Süßes, Getränke, Drogerie, Baby, Tierfutter. Farben stehen in `TINTS` (`category-icon.tsx`).
     „Sonstiges“ nicht zeigen.
   - Symbol: SF Symbols reichen fürs Erste. Die Android-Liniensymbole später als Pfade, denn sie
     brauchen Bögen (`a`) im Parser.
   - Tippen: die Suche mit Kategorie wie heute. Eine eigene Kategorie-Seite folgt später.
5. **„Gerade beobachtet“:** waagrechter Slider mit Kacheln 150 pt (`ProductCard` aus
   `mobile/src/components/product-card.tsx` ansehen), „Alle“ rechts.
6. **Basics** (bestehend, Karten auf `card`).
7. **„Angebotsbeobachtungen“:** waagrechter Slider.
8. **„Günstig in deiner Nähe“:** waagrechter Slider (Logik aus `index.tsx` übernehmen).

## Phase 4: Weitere Lücken (Reihenfolge nach Sichtbarkeit)

Volle Liste: Bericht des Explore-Agenten vom 11.12. In Kurzform:

- **Profil:**
  - Kopfkarte mit Konto und 3 Zahlen, rote Plus-Karte (zeigt „Testphase“).
  - Zeilen mit Symbolen in den Gruppen „Einkaufen / App / Über Korblo“, dazu „Einführung ansehen“,
    „Einrichtung erneut starten“ und die Version unten.
- **Produktseite:**
  - Ganze Seite statt Sheet mit 0,6 Höhe, große Bildkarte, Butter-Karte mit dem Bestpreis.
  - Umschalter „In deiner Nähe / Deutschland“, „Günstigere Alternativen“, Teilen und Favorit oben.
- **Suche:** Modus „Nach Markt“, Vorschlags-Chips, Scan-Chip.
- **Angebote:** Markt-Chips mit Logos, Kopf „Beobachtete Angebote · N Artikel“.
- **„Meine Märkte“:** Einrichtung und Einstellungen, Standort auch per Ortsname.
- **Listen:** mehrere Listen, geteilte Liste annehmen, „Einkauf fertig“ mit der Ersparnis.
- **Weitere Seiten:**
  - Benachrichtigungen (Posteingang und Einstellungen)
  - Marktseite mit Karte (MapKit)
  - Familie/Gruppen
  - Hilfe & Feedback, Datenschutz-Einstellungen, Rechtliches als Seiten

## Phase 5: Einführung vollständig

Den Schritt „Deine Märkte (optional)“ mit dem Logo-Raster ergänzen, dazu das Tutorial mit 9 Karten
(`tutorial.tsx`) und den Hinweis „Neu: Kurze Einführung“ auf der Startseite.

## Regeln dabei (AGENTS.md)

- Das Datum steht klein unten rechts am Preis (`03.12.26`), ohne Quelle.
- KI-Bilder tragen kein sichtbares Kennzeichen.
- Nie Live-Genauigkeit behaupten. Die Rangliste ist nicht käuflich.
- Nach jedem Schritt: committen, `git pull --rebase`, auf `main` pushen und CHANGELOG pflegen.
- Neue Texte gleich wie in Android, also wörtlich aus den `.tsx`-Dateien übernehmen.

## Stand App Store Connect (11.12., 21:30)

- **Erledigt und gespeichert:**
  - Untertitel, Kategorien (Shopping / Essen und Trinken), Inhaltsrechte
  - Altersfreigabe 4+
  - Datenschutz-URL und Datenschutz-Etikett (veröffentlicht)
  - Preis kostenlos
- **Eingetragen, aber nicht gespeichert:** Werbetext, Beschreibung, Schlüsselwörter, URLs,
  Copyright, Prüfnotiz, Kontakt und Build 261211.2009 auf der Versionsseite. Zum Speichern
  fehlt die Telefonnummer (Betreiber trägt sie ein).
- **Offen:**
  - Verfügbarkeit (Empfehlung: nur Deutschland)
  - Screenshots vom iPhone 17 Pro Max, **erst mit dem neuen Build**
  - danach den Build tauschen, „manuell veröffentlichen“ wählen und zur Prüfung einreichen
- Die Beschreibung verspricht „Barcode scannen“. Den Scanner auf der Startseite (Phase 3) also
  vor dem Einreichen fertig machen.
