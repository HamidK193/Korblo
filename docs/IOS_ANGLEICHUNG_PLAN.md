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
    1. „Angebote vergleichen, bevor du losgehst“ / „Sieh die Angebote der großen Supermärkte und wo
       Butter, Milch und Co. nach den bekannten Preisen am günstigsten sind.“ (seit 13.12.2026, vorher
       „Preise vergleichen …“ mit „in deiner Nähe“; Kernbotschaft in `docs/MARKETING.md`). Darunter die Wortmarke und die Darstellungswahl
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

## Team und Vertrag (12.12.2026)

Der Umbau läuft mit einer Gruppe von Agenten. Jeder Agent hat eigene Dateien. Dieser Abschnitt ist der
gemeinsame Vertrag. Bei Widerspruch gilt: `docs/APP_ABGLEICH.md` („Gemeinsames Konzept je Seite“ und
Entscheidungen vom 12.12.) vor der Android-Vorlage, die Android-Vorlage (`mobile/src`) vor dem alten iPhone-Stand.

### Regeln für alle

- Nur die eigenen Dateien ändern oder anlegen. Kein `git`. Keine geteilten Dateien ändern (Liste unten).
  Braucht ein Paket etwas aus einer geteilten Datei, steht das als „Integrationswunsch“ im Abschlussbericht.
- Es gibt hier keinen Swift-Compiler. Geprüft wird später in der CI mit Xcode 27.2. Deshalb sorgfältig schreiben:
  - Swift 6, `SWIFT_STRICT_CONCURRENCY: complete`, Ziel iOS 17. Keine API neuer als iOS 17 ohne `if #available`.
  - Views sind `@MainActor`. Kein `Task.detached` mit Views oder dem Modell. `PriceListModel` ist `@MainActor @Observable`.
  - `onChange(of:)` nur mit null oder zwei Parametern. `ForEach` nur mit `Identifiable` oder `id:`.
  - Lange `body` in kleine Eigenschaften oder private Unteransichten teilen (sonst bricht die Typprüfung ab).
  - Neue Hilfstypen in einer Datei `private` oder mit dem Namen des Screens beginnen. Vorhandene Typnamen nicht
    neu vergeben (vorher `grep -rn "struct Name" ios/Preisfuchs`).
  - Kein `!` zum Auspacken. Farben in Bedingungen mit gleichem Typ schreiben (`Color.white`, nicht `.white`).
- SwiftUI-nativ bleiben: `NavigationStack`, `.sheet`, `.searchable`, `Menu`, `ShareLink`, `.refreshable`.
- Texte deutsch, mit Umlauten, Anrede du, kurz. Alle Korb-Wörter kommen aus `Wording` (`ios/Preisfuchs/App/Wording.swift`).
  Kein Screen schreibt „Liste“ oder „Korb“ selbst aus. Fehlt ein Wort, steht es als Integrationswunsch im Bericht.
- Produktregeln (AGENTS.md): Am Preis steht nur das Datum, klein unten rechts, immer über `ObservedDate`. Keine
  Quelle am Preis. Kein sichtbares KI-Kennzeichen. Nie „live“ behaupten. Die Rangliste ist nie käuflich,
  Anzeigen heißen „Anzeige“. Keine Region fest voraussetzen.
- Bedienbarkeit: Tippflächen mindestens 44 pt. Jedes Symbol ohne Text hat ein `accessibilityLabel`. Rein
  optische Bilder sind `accessibilityHidden`. Vorhandene `accessibilityIdentifier` bleiben erhalten.

### Grundlage (fertig, nicht ändern)

| Datei | Inhalt |
|---|---|
| `AppColors.swift` | Farben hell und dunkel. Seite `paper`, Kopf `chrome`, Karten `card`, Bildfläche `tile`, kräftiges Butter `butter`, kleines Butter `soft`, Preis und Links `accent`, Aktionsfläche `action`, Ersparnis `savings` auf `savingsSoft`, `danger`, `inverse`/`onInverse`, Pastell, `tint…`. `korbloScreen()`, `korbloTabBar()`. |
| `KorbloTheme.swift` | `Metrics.page` 20, `Metrics.touch` 44, `Metrics.Radius`, `Metrics.Space`, `Metrics.Inset`. `Font.display(21)` und `Font.displayBold(…)` (Fredoka) für Überschriften und Preise. `.korbloText(13, .bold)` für Fließtext. `Path(svg:)`, `LineIcon`, `LineIconShape`. |
| `KorbloComponents.swift` | `SectionHeader`, `Kicker`, `KorbloPill`, `MetaTag`, `CheckCircle`, `IconBadge`, `TintedIcon`, `StoreBadge(retailer:size:)`, `RoundIconButton`, `.buttonStyle(.korbloPrimary / .korbloSecondary / …Compact)`, `KorbloChip`, `KorbloSegmented`, `.korbloCard()`, `KorbloGroup` mit `KorbloRow`, `KorbloEmptyState`. |
| `CategoryStyle.swift` | `CategoryStyle.id/shortLabel/tint/isPlain/orderedIDs/name(forID:)`, `CategoryIcon`, `CategoryCircle`. |
| `ProductTile.swift` | `ProductTile(model:product:width:retailer:)`, `ProductRail(model:products:)`, `ProductGrid(model:products:)`. |
| `ProductImage.swift` | `ProductImage(url:category:size:tile:fill:background:cornerRadius:)`. |
| `PriceProvenance.swift` | `ObservedDate(observation:)` und `ObservedDate(date:)`. |
| `CatalogStates.swift` | `CatalogLoadingView`, `CatalogEmptyView`, `CatalogOfflineView`, `CatalogFeedback`, `DataNotice(model:)` als Karte im Inhalt. |
| `Wording.swift` | Alle Korb-Wörter und Tab-Namen. |
| `LaunchFlags.swift` | `--skip-intro`, `--skip-onboarding`, `--reset-onboarding`, `--appearance=`, `--tab=`. |
| `RootTabView.swift` | Tabs Start · Suche · Angebote · Korb · Profil, Produktseite als großes Blatt über `model.selectedProduct`. |
| `PriceListModel.swift` | Neu: `preferredChains`, `setPreferredChains(_:)`, `recentlyViewedProducts`, `clearRecentlyViewed()`. |

Geteilt und für Agenten gesperrt sind außerdem: `AppEnvironment.swift`, `AccountModel.swift`, alle `…Model.swift`
und `…Store.swift`, `ios/Packages/**`, `ios/project.yml`, Tests und Workflows.

### Pakete und feste Schnittstellen

| Paket | Dateien | Schnittstellen, auf die sich andere verlassen |
|---|---|---|
| 1 Start-Erlebnis | `PreisfuchsApp.swift`, neu `AppRoot.swift`, `BrandIntro.swift`, `WordmarkPaths.swift`, `OnboardingView.swift`, `StoresSettingsScreen.swift`; `LocationSheet.swift` | `AppRoot(model:)`, `LocationSheet()`, `LocationButton(compact:)`, `StoresSettingsScreen(model:)` |
| 2 Start | `HomeScreen.swift`, `SearchField.swift`, neu `HomeHeader.swift`, `HomeCategories.swift`, `HomeSections.swift` | `HomeScreen(model:)` |
| 3 Suche, Angebote, Kategorie, Scanner | `SearchScreen.swift`, `OffersScreen.swift`, `FilterSheet.swift`, `ProductCard.swift`, `ProductCards.swift`, `ProductListRow.swift`, `BarcodeScannerSheet.swift`, neu `CategoryScreen.swift`, `ProductScannerSheet.swift`, `ResultLayout.swift` | `SearchScreen(model:)`, `OffersScreen(model:)`, `CategoryScreen(model:category:)`, `ProductScannerSheet(model:)`, `ProductListRow(model:product:showListAction:)`, `FilterSheet.resultsTitle(count:)` |
| 4 Produkt | `ProductDetailSheet.swift`, `PriceObservationRow.swift`, `PriceDetailsSheet.swift`, `PriceHistorySection.swift`, `PriceAlarmSection.swift`, `PriceAlarmServerForm.swift`, `OtherSizesSection.swift`, `ProductInfoSection.swift`, `ProductImageCredit.swift`, `PriceReportSheet.swift`, `ProductFeedbackSheet.swift` | `ProductDetailSheet(model:product:)`, Kennungen `product.listAction`, `product.close`, Text „Preise je Markt“ |
| 5 Korb und Einkauf | `ListScreen.swift`, `ShoppingScreen.swift`, `FavoritesScreen.swift`, `BasketSummary.swift`, `ListItemSheet.swift`, `MarketComparisonSheet.swift`, `ShoppingModeScreen.swift`, neu `ShoppingDoneScreen.swift` | `ListScreen(model:)` |
| 6 Profil und Konto | `ProfileScreen.swift`, `PlusScreen.swift`, `LoginScreen.swift`, `DataSourcesScreen.swift`, `LegalInformationScreen.swift`, `PriceAlertsScreen.swift`, `ReceiptScanScreen.swift`, `AdSlot.swift`, neu `HelpScreen.swift` | `ProfileScreen(model:)`, `PriceAlertsScreen(model:)` |

Danach prüfen drei Agenten die Pakete paarweise (Übersetzbarkeit, Vorlage, Bedienbarkeit, Regeln), ein Agent
passt UI-Tests und die Bilder aus der CI an. Zum Schluss: CI-Schleife bis grün, Bilder mit Android vergleichen,
auf `main` mischen, TestFlight-Build.

### Stand 12.12.2026, abends

Alle sechs Pakete sind umgesetzt und auf `main`. Statt der drei Prüf-Agenten lief die echte Übersetzung in der CI
(`ios-checks.yml`: Kit-Tests, App-Build mit Unit-Tests, Oberflächentests). Die Oberflächentests legen Bilder aller
Seiten in Hell und Dunkel, der Start-Animation, der Einführung und einen Durchlauf mit echten Daten als Artefakt
`ios-screenshots` ab. Offen bleiben der Bildvergleich Seite für Seite mit Android, der Feinschliff daraus
und mehrere Körbe (siehe `docs/APP_ABGLEICH.md`, „Offene Punkte“). Die Markt-Logos kommen seit dem späten Abend
aus der Datenbank (`chain_logos`), ersatzweise steht ein Kürzel in Kettenfarbe.

## UX v3 und mehrere Körbe (18.12.2026)

- Start, Korb und Suche nach [UX v3](UX_V3_EINFACH.md) sind seit `cd54991` auf `main`.
  Die iPhone-Suche übernimmt seit `3891004` die Reihenfolge von `catalog_page`.
  Preis-, Standort- und Nutzerfilter gelten auf den Server-Treffern. Während des Ladens oder
  bei einem Fehler bleibt die lokale Suche bedienbar. Die Ergebnisse sind je Gruppe auf sechs
  begrenzt, bis „Mehr zeigen“ gewählt wird.
- „Körbe verwalten“ im Korb-Menü öffnet, erstellt, benennt und löscht persönliche Körbe.
  Beim ersten Start nach dem Update werden die Artikel, Mengen, Haken und die Marktwahl des
  bisherigen Korbs übernommen. Start zeigt maximal zwei benannte Körbe, einschließlich des
  aktiven Korbs. Bei fehlenden Preisbeobachtungen steht „Teilsumme“.
- Die iPhone-App gleicht angemeldete Körbe über `shared_lists` und `shared_list_items` ab,
  dieselben Tabellen wie Android und Web. Katalogartikel werden per UUID und Basics per
  Typ-ID gespeichert. Der Abgleich läuft beim Anmelden und im Vordergrund regelmäßig.
  Änderungen auf dem Gerät bleiben bei einem Verbindungsfehler erhalten. Die Serverrechte
  gelten für geteilte Körbe. Nach entzogenem Gruppenzugriff bleibt eine lokale Kopie verfügbar.
- Die Abnahme verwendet `SavedBasketTests`, `SucheUXv3Tests`, `BasketUXTests` und
  `ProductTypeSearchTests`. In GitHub Actions „iOS checks“ mit `simulator=iPhone 13` starten.
  PNGs und XCTest-Ergebnisse werden als Artefakte des Laufes hochgeladen.
- „Für Einkauf kopieren“ übernimmt Artikel und Mengen ohne Haken in einen aktiven Korb mit
  dem Namenszusatz „(Einkauf)“. Der gespeicherte Korb bleibt nach dem Abschluss verfügbar.
  Der Test `testCopyPreservesSavedBasketAfterShopping` schließt den Einkauf in der Kopie ab und öffnet
  denselben gespeicherten Korb ein zweites Mal.
- In Textsuchtreffern ergänzt das optionale Serverfeld `search_kind` die Packungszeile um
  die belegte Art. Die Tests prüfen die bekannten Wasser- und Katzenfutterarten, die Packung
  sowie die bisherige Darstellung bei fehlender Angabe, Kategorie und genauer GTIN.

Der abschließende [iPhone-13-Lauf](https://github.com/HamidK193/Korblo/actions/runs/50316090405)
bestand 111 App-Unit-Tests und drei UI-Tests. Dazu gehören die Wiederverwendung des Montagskorbs
nach dem Einkaufsabschluss sowie die Live-Suche mit belegten Produktarten und Packungsgrößen.
[Vorher-Bilder](https://github.com/HamidK193/Korblo/actions/runs/50111720409/artifacts/17145920305) ·
[Aktuelle Screenshots](https://github.com/HamidK193/Korblo/actions/runs/50316090405/artifacts/17236658222)

TestFlight `1.0.1 (8)` aus `3239a07` ist seit dem 18.12.2026 für „Freunde & Familie“ verfügbar.
[Upload und Verteilung](https://github.com/HamidK193/Korblo/actions/runs/50321806384) ·
[Bestätigter Beta-Status](https://github.com/HamidK193/Korblo/actions/runs/50325441034)

## Kompaktes Standortblatt (18.12.2026)

Unter der Karte steht die aufklappbare Filialzahl mit den Ketten. Bei 75382 und 5 km sind es
12 Filialen aus 7 Ketten. Die Filialliste zeigt vorhandene Anschriften und Entfernungen.
Die Karte öffnet die Details einer angetippten Filiale und behält ihre Gruppen sowie den
Apple-Kartenhinweis. [iPhone-13-Abnahme](https://github.com/HamidK193/Korblo/actions/runs/50345233523) ·
[Screenshots](https://github.com/HamidK193/Korblo/actions/runs/50345233523/artifacts/17250138376)

TestFlight `1.0.1 (9)` aus `a7482b5` ist für „Freunde & Familie“ verfügbar.
[Upload](https://github.com/HamidK193/Korblo/actions/runs/50349662272) ·
[Gruppenzuordnung und Beta-Freigabe](https://github.com/HamidK193/Korblo/actions/runs/50351573412)

## Suchvorschläge zu Produktarten (18.12.2026)

Bei „Schokolade“, „Schokolade & Riegel“, „Wasser“ und „Katzenfutter“ stehen nach der ersten
Treffergruppe bis zu drei Vorschläge. Sie stammen aus dem Serverfeld `search_kind` der dort
sichtbaren Artikel. Ein Tipp übernimmt den präzisen Suchbegriff, etwa „Pralinen“ oder
„Katzen-Nassfutter“. Die Filter gelten weiter. Die ursprüngliche Eingabe bleibt unter
„Zuletzt gesucht“ erreichbar.

Die [Abnahme auf dem iPhone 13](https://github.com/HamidK193/Korblo/actions/runs/50365234551)
bestand 113 App-Unit-Tests und drei UI-Tests. Der Live-Pfad prüfte das Antippen eines
Vorschlags für Schokolade, Wasser und Katzenfutter. Die [Screenshots in Hell und Dunkel](https://github.com/HamidK193/Korblo/actions/runs/50365234551/artifacts/17259291103)
zeigen die Vorschläge und das Ergebnis der präzisierten Suche.

TestFlight `1.0.1 (10)` aus `654a782` enthält `4f5f417`. Apple hat am 18.12.2026 die
Gruppenzuordnung zu „Freunde & Familie“, `APPROVED` und `IN_BETA_TESTING` bestätigt.
[Upload und deutscher Testhinweis](https://github.com/HamidK193/Korblo/actions/runs/50369336557) ·
[Bestätigter Beta-Status](https://github.com/HamidK193/Korblo/actions/runs/50371095126)
