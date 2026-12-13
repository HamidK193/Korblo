# Basics (Produkttypen)

Ein Basic ist ein markenunabhängiger Produkttyp mit Referenzmenge, z. B. „Butter · 250 g“ (`butter_250`).
Jedes Angebot, das die Regel des Typs erfüllt, zählt dazu – Eigenmarke wie Markenartikel. Je Kette gilt das
günstigste passende Angebot, umgerechnet auf die Referenzmenge (Vergleichspreis). Preise bleiben Beobachtungen
(kaufDA-Prospekte, Open Prices) mit Datum, keine garantierten Filialpreise.

- Regeln: `data/product_types.json` (Muster `all`/`none`, Packungsbereich `min`/`max`, `reference`, `query`),
  Zuordnung in `backend/jobs/product_types.py`, Tests in `backend/jobs/test_product_types.py`.
- Jeder Typ ist auch ein Standardprodukt (`data/standard_products.json`, `data/product_rules.json`) mit
  derselben ID: Listen speichern diese ID.
- Datenbank: `product_types`, `products.basic_type`, Ansichten `public_basic_prices` und `public_basic_summary`.
  Neue Typen brauchen eine neue Migration (Standardprodukt + Typzeile), danach `recategorize_products.py
  --apply`, damit vorhandene Katalogprodukte den neuen Typ bekommen.
- Angebote: `kaufda_offers_agent.py` (Mo + Do) fragt je Kette jeden verschiedenen `query`-Begriff einmal ab.
  Neue Typen möglichst mit einem schon vorhandenen Suchbegriff anlegen.
- Plausibilität (`price_checks.py`, seit 09.12.2026): Normalpreise mit 50 % Rabatt oder mehr fallen weg,
  Grundpreise, die nicht zu Preis ÷ Packung passen (> 5 %), ebenfalls; der Angebotspreis bleibt. Zählung je
  Lauf im Bericht unter `price_checks`.
- Kategorie je Typ steht dreimal (Web `basicProducts.ts`, App `basic-categories.ts`, iPhone
  `BasicProduct.swift`); der App-Test prüft die Liste gegen `data/standard_products.json`.

## Stand 11.12.2026: 70 Typen – Markenware ist kein Basic

Betreiberentscheidung 11.12.2026: Was man nach Marke kauft, ist kein Basic. Entfernt wurden Cola
(`cola_125l`), Cola zero/light (`cola_zero_125l`), Fruchtgummi (`gummy_bears_200`), Pils (`beer_05`),
Vollmilchschokolade (`chocolate_100`), Butterkekse (`cookies_200`), Chips (`chips_175`), Eiscreme
(`icecream_500`), Röstkaffee (`coffee_500`), Kaffeebohnen (`coffee_beans_1kg`) und Backkakao (`cocoa_250`).
Migration `20261211160000_markenwaren_keine_basics.sql` löscht die Typzeilen, nimmt den Katalogprodukten den
Typ und blendet die am Typ hängenden kaufDA-Angebote aus; der nächste kaufDA-Lauf legt sie als Markenartikel
neu an. Die Suchbegriffe (Cola, Pils, Kaffee, Kakao, Schokolade, Fruchtgummi, Kekse, Chips, Eis) stehen jetzt in
`data/kaufda_queries.json`. Die KI-Bilder dieser Typen sind gelöscht, ihre Motive aus `BASIC_SUBJECTS`
gestrichen. Neue Typen nur für Ware, die man ohne Markenwahl kauft (Milch, Butter, Eier, Obst …).
Drogerie, Saucen, Tiefkühl und Tierfutter bleiben vorerst Basics (offen).

**kaufDA-Anfragen je Lauf**: 9 Ketten × (66 Typ-Suchbegriffe + 29 breite Begriffe) = **855**.

## Stand 09.12.2026: 81 Typen

### Wasser getrennt

| ID | Name | Regel |
| --- | --- | --- |
| `water_15l` | Mineralwasser still · 1,5 l | Name mit Mineral-/Quellwasser, Wasser oder Sprudel **und** still, naturell, ohne Kohlensäure |
| `water_sparkling_15l` | Mineralwasser mit Kohlensäure · 1,5 l | dasselbe **und** Sprudel, spritzig, classic, medium, mild, perlend |

- **Medium zählt als „mit Kohlensäure“**: gleiche Flaschen, gleiche Preise, nur weniger Kohlensäure. Ein
  eigener Typ hätte je Kette meist nur ein bis zwei Angebote und keinen anderen Preis gezeigt.
- Ohne erkennbare Sorte („Gerolsteiner Mineralwasser“) zählt ein Angebot zu keinem Typ. Sammelangebote mit
  beiden Sorten („still oder medium“) zählen zu still – beide Sorten gibt es dort zum selben Preis.
- Ausgeschlossen: Wasser mit Geschmack oder Frucht (auch „Wassermelone“), Tafelwasser, Heilwasser,
  Kokoswasser, Babywasser, Kosmetik (Mizellen-, Gesichts-, Thermalwasser), destilliertes Wasser, Zubehör.
  Packung 1–1,5 l (Einzelflasche), Vergleich je 1,5 l.
- **Alte Listen**: `water_15l` bleibt als ID erhalten und bedeutet jetzt „still“. Listen in App, Website,
  iPhone und Cloud-Listen speichern nur die ID; sie zeigen danach Preise für stilles Wasser, ohne Umzug.
  Die Migration `20261209130000_basics_water_split.sql` ordnet vorhandene Zuordnungen neu (kaufDA-Angebote
  ohne Sorte werden ausgeblendet; der nächste kaufDA-Lauf ordnet alles nach den neuen Regeln).

### Neu für den Wocheneinkauf

| ID | Name | Suchbegriff (kaufDA) |
| --- | --- | --- |
| `margarine_500` | Margarine · 500 g | Margarine |
| `cheese_block_400` | Gouda am Stück (je 400 g), auch Theke ab 100 g | Gouda (geteilt) |
| `cream_cheese_200` | Frischkäse natur (je 200 g) | Frischkäse |
| `coffee_beans_1kg` | Kaffee ganze Bohne (je kg) | Kaffee (geteilt) |
| `water_sparkling_15l` | Mineralwasser mit Kohlensäure · 1,5 l | Mineralwasser (geteilt) |
| `apple_juice_1l` | Apfelsaft · 1 l (1–1,5 l) | Apfelsaft |
| `cola_zero_125l` | Cola zero oder light (je Liter) | Cola (geteilt) |
| `dishwasher_tabs_40` | Spülmaschinentabs (je 40 Stück) | Spülmaschinentabs |
| `toothpaste_75` | Zahnpasta (je 75 ml) | Zahnpasta |
| `shower_gel_250` | Duschgel (je 250 ml) | Duschgel |
| `shampoo_300` | Shampoo (je 300 ml) | Shampoo |

Schon vorhanden: Sahne, Toastbrot, Gouda in Scheiben, Kaffee gemahlen. Bewusst **nicht** aufgenommen, weil
die Artikel zu verschieden sind, um einen Preis je Menge fair zu vergleichen: Tee (Sorten), Müllbeutel
(Liter und Stückzahl), Babywindeln (Größen, Größe fehlt oft im Angebotsnamen), Aufbackbrötchen (Sorten,
Gewicht je Stück), Eistee (Sorten). Kandidaten für später, wenn Platz im Anfragebudget ist.

**kaufDA-Anfragen je Lauf**: 9 Ketten × (75 Typ-Suchbegriffe + 20 breite Begriffe aus
`data/kaufda_queries.json`) = **855** (vorher 9 × 75 = 675), Grenze `KAUFDA_MAX_REQUESTS` = 950. Ein Test
(`test_product_types.py`) hält die Zahl unter 90 % der Grenze und verbietet doppelte Begriffe. Ein neuer
Typ-Begriff braucht also Platz: Zusatzbegriff streichen oder Grenze (höchstens maßvoll) anheben.
Seit 13.12.2026: 16 Zusatzbegriffe für Basics ohne frischen Prospektpreis (Fettarme Milch, Speisequark, Weizenmehl,
Salatgurke, Karotten, Geschirrspültabs …) → 9 × 111 = **999** Anfragen, Grenze maßvoll auf **1150** angehoben, Pause
je Anfrage unverändert 1,5 s. Lose Ware mit „je kg“ / „je Stück“ gilt als 1 kg bzw. 1 Stück (vorher verworfen).

**Angebote ohne Typ** (seit 09.12.2026): Was keine Typ-Regel erfüllt, aber eine Packung hat, wird ein
normaler Katalogartikel (Details `docs/KATALOG_IMPORT.md`, Abschnitt kaufDA). Basics und
`comparison_key` `type:<id>` bleiben davon unberührt.

`match_type` trennt „mit/in/aus/und“ weiter als Zutaten ab, aber nicht „All in 1“, „2 in 1“ und „in Scheiben“
(sonst fielen „Somat All in 1 Tabs“ und „Gouda in Scheiben“ heraus).

## Bilder

KI-Bilder der Basics kommen aus der Bild-Pipeline (`BASIC_SUBJECTS` und `BASIC_LABELS` in
`backend/jobs/ai_packshots.py`) und liegen **nur in der Datenbank** (Betreiberentscheidung 11.12.2026): Tabelle
`basic_images` (je Typ Detailbild 800 px und Kartenbild 400 px im Bucket `packshots`). Website, Android- und
iPhone-App bringen keine eigenen Bilder mehr mit und laden die Liste beim Start.

Ein neues oder getauschtes Bild freigeben: geprüftes `<typ>-ki.jpg` eines PC-Laufs mit
`local_packshots.py release NAME ORDNER --gtins-file F` ins Release `packshots-pc-NAME` legen, dann in
`data/basic_images.json` unter `approved` den Typ mit `{"run": "pc-NAME", "model": …}` eintragen. Der Workflow
„Publish AI packshots“ lädt es hoch; ein entfernter Eintrag nimmt das Bild samt Dateien wieder heraus. Die bis
11.12.2026 eingebauten Bilder liegen im Release `packshots-basics-20261211` (`"run": "basics-20261211"`).

Seit 12.12.2026 geht ein neues Basics-Bild nur live, wenn es die Blindbewertung (unabhängige Prüfer ohne
Wissen über die Herkunft, K.-o.-Kriterien und Noten K1–K9) und die Schriftprüfung klar besteht und besser
ist als das bisherige Bild. Grenzfälle bleiben offline. **Zurückrollen:** Alte Releases werden nie gelöscht;
den früheren Eintrag aus der Git-Geschichte von `data/basic_images.json` wieder eintragen und pushen, dann
lädt der Workflow das alte Bild erneut hoch. Auf Kaggle erzeugte Basics behalten alle Fassungen
(`out/varianten/`), damit die Prüfer die beste wählen können.

Motive für neue oder geänderte Typen stehen in `data/basic_image_subjects_todo.json`. Bis ein Bild freigegeben
ist, zeigen alle Apps die Schrift-Kachel bzw. das Kategoriesymbol.

## Schalter „Nur Basics“

Wer nur Basics vergleicht, sieht je Produkttyp einen Preis (alle Marken zusammen) statt einzelner Artikel.
Standard ist **aus** (alle Produkte).

| App | Ort | Verhalten |
| --- | --- | --- |
| Web | „Preise vergleichen“, erster Schalter vor „Nur in meinem Umkreis“ | Nur Produkte mit Typ-ID; lädt dafür die Angebote aller Basics. Wahl wird im Browser gemerkt. Pure Funktion `onlyBasicProducts` in `web/src/basicProducts.ts`. |
| Android (Expo) | Suche: Knopf „Nur Basics“ neben „Filter“ und im Filter-Sheet unter „Eigenschaften“ | Liste aus `public_basic_summary` nach Suchwort und Kategorie (`searchBasics` in `mobile/src/lib/basics.ts`), Preise je Kette über `useBasicOffers`. Ohne Basics-Daten (Demo) die Standardprodukte mit Typ-ID. |
| iPhone | Suche: Schalter „Nur Basics“ oben in der Liste und im Filter-Sheet unter „Produkte“ | `CatalogFilters.basicsOnly`; zeigt die passenden Typen (`BasicProduct.matches`), ein Tipp öffnet den Typ wie auf der Startseite. „Filter zurücksetzen“ schaltet ihn aus. |
