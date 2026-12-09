# Korblo-Kategorien

Stand: 09.12.2026. Quelle der Wahrheit: [`data/categories.json`](../data/categories.json) (Version 2).

## Aufbau

15 Kategorien wie die Gänge im Markt, plus „Sonstiges“ für Reste. Jede hat Unterkategorien
(insgesamt 65). Reihenfolge in der Datei = Reihenfolge in den Apps.

| Kategorie | Unterkategorien |
|---|---|
| Obst & Gemüse | Obst · Gemüse · Salat & Kräuter |
| Brot & Backwaren | Brot · Brötchen & Toast · Knäckebrot & Zwieback · Kuchen & Gebäck |
| Milch, Molkerei & Eier | Milch & Milchgetränke · Joghurt & Quark · Butter & Margarine · Sahne & Schmand · Eier · Pudding & Desserts |
| Käse | Schnittkäse · Frischkäse · Weich- & Hartkäse · Reibekäse |
| Fleisch, Wurst & Fisch | Fleisch & Geflügel · Wurst & Aufschnitt · Fisch & Meeresfrüchte |
| Vegetarisch & vegan | Fleisch- & Wurstersatz · Pflanzendrinks · Tofu, Tempeh & Seitan · Vegane Käse- & Joghurtalternativen |
| Tiefkühl | Pizza & Snacks · Gemüse & Obst · Fertiggerichte · Fisch & Fleisch · Pommes & Kartoffelprodukte · Eis · Weitere Tiefkühlware |
| Fertiges & Feinkost | Fertiggerichte · Salate & Snacks to go · Suppen & Eintöpfe · Feinkost, Dips & Antipasti |
| Kochen & Backen | Nudeln, Reis & Beilagen · Konserven & Hülsenfrüchte · Backzutaten · Öl & Essig · Gewürze & Brühe · Saucen, Senf & Ketchup |
| Frühstück | Müsli & Cerealien · Aufstriche, Honig & Marmelade · Kaffee · Tee & Kakao |
| Süßes & Snacks | Schokolade & Riegel · Bonbons & Fruchtgummi · Kekse & Waffeln · Chips, Nüsse & Trockenobst |
| Getränke | Wasser still · Wasser mit Kohlensäure · Wasser mit Geschmack · Saft & Schorle · Limonade & Softdrinks · Bier · Wein & Sekt · Spirituosen (18+) |
| Drogerie & Haushalt | Körperpflege · Putzen & Haushalt · Nahrungsergänzung |
| Baby | Babynahrung & Pflege |
| Tierfutter | Hund · Katze · Weitere Tiere & Zubehör |

„Baby & Tier“ wurde am 08.12.2026 in „Baby“ und „Tierfutter“ geteilt
(Migration `20261208190000_tierfutter_category.sql`).

Am 09.12.2026 (Migration `20261209140000_products_extra_categories.sql`): „Vorratsschrank“ heißt
„Kochen & Backen“ (Kennung `vorrat` bleibt; die Apps kennen den alten Namen weiter als Alias).
„Wasser“ ist dreigeteilt, „Saft & Smoothies“ heißt „Saft & Schorle“ (Schorlen gehören dazu).

Ersetzt die alten 15 Kategorien. Weggefallen sind „Trockenware“ (Sammelbecken mit einem Viertel
des Katalogs), „Frische“ und „Backen“. Neu sind Käse, Vegetarisch & vegan, Frühstück und
Fertiges & Feinkost. Alkohol hat eigene Unterkategorien.

## Zuordnung

`backend/jobs/category_taxonomy.py` → `classify(tags, name)`, rein und ohne Netzwerk:

1. **Open-Food-Facts-Tags**, exakter Vergleich. Unter allen passenden Regeln gewinnt der
   spezifischste Tag (der hinterste in der OFF-Liste). Sammel-Tags wie
   „plant-based-foods-and-beverages“ zählen nicht als „beverages“.
2. Tiefkühl-Tags halten einen Artikel immer in „Tiefkühl“.
3. Nach einem Tag-Treffer darf der Name die Unterkategorie innerhalb derselben Kategorie
   verfeinern („Gorgonzola“ → Weich- & Hartkäse).
4. Ohne Tag-Treffer: Name ohne Zutaten nach „mit/in/aus“, dann voller Name, dann Tag-Texte.
5. Danach deutsche Komposita über die Wortendung („Blütenhonig“ → Honig, mindestens fünf
   Buchstaben, damit „Schwein“ nicht zu „Wein“ wird).
6. Vegane/vegetarische Namen landen nie unter Fleisch, Käse oder Molkerei.
7. **Obst & Gemüse ist die letzte Wahl.** Obstnamen stecken in Säften, Joghurts, Konserven und
   Tees („albi Banane“, „Mandarinen Dose“, „Teegetränk Zitrone“). Ergibt Schritt 1 oder 4 Obst &
   Gemüse, gewinnt jeder Gegenbeweis: ein anderer Tag, ein anderes Namensmuster (nur Teil vor
   „mit/in/aus“) oder ein Getränke-Tag. Ein Frische-Hinweis („frisch“, „lose“, „Klasse I“,
   „Eisbergsalat“, „Suppengrün“ …) hält den Artikel bei Obst & Gemüse; Kräuter werden nur mit
   Trocken-Hinweis („gerebelt“, „getrocknet“, Tag „dried“) zu Gewürzen.

### Regeln seit 09.12.2026

- **override** (`true`/`"main"`: Namensteil vor „mit/in/aus“, `"full"`: ganzer Name) prüft eindeutige
  Produktwörter und Marken *vor* den OFF-Tags: Balea/Isana/Mizellen → Körperpflege,
  Puddingpulver/Streudekor/Glasur → Backzutaten, Fond/Brühe/„Fix für“ → Gewürze & Brühe,
  Chips (nicht Schoko-Chips) → Chips, Grillkäse → Frischkäse, „Thunfischfilets in Wasser/Öl“ → Fisch.
- **yield**: Sammel-Tags wie `dairies`/`milchprodukte` lassen einem klaren Namen aus Käse, Vegan,
  Kochen & Backen, Süßes, Feinkost oder Frühstück den Vortritt.
- **frozen_subcategories**: Tiefkühlware ohne passenden Tiefkühl-Tag („Weitere Tiefkühlware“)
  wird über den Namen auf Pizza, Gemüse, Fertiggerichte, Fisch & Fleisch, Pommes oder Eis verteilt;
  Namen mit „TK“, „tiefgekühlt“, „Frosta“, „Iglo“ landen in Tiefkühl.
- **Wasser** (`_water` in `category_taxonomy.py`): Saft-Wörter → Saft & Schorle, Limo/Eistee/Cola →
  Softdrinks, Geschmack (Zitrone, Apfel, Beere, Minze, Ingwer, Holunder …) → Wasser mit Geschmack,
  „still“/„naturell“/„ohne Kohlensäure“ → still, „medium“/„classic“/„spritzig“/„sprudel“ → mit
  Kohlensäure, dann OFF-Tags (`still-waters`, `carbonated-waters` …). **Ohne Hinweis gilt
  „Wasser mit Kohlensäure“**: deutsches Mineralwasser ohne Zusatz ist fast immer „Classic“, stille
  Sorten schreiben „still“ oder „naturell“ auf das Etikett. Kosmetik, „Thunfisch in Wasser“,
  Wasserkefir und Wassermelone sind kein Wasser.
- Akzente werden beim Vergleich entfernt („Crème fraîche“ = „Creme fraiche“).

### Mehrere Gänge (`products.extra_categories`)

Ein Artikel hat genau eine Hauptkategorie (`category`/`subcategory`) und optional weitere Gänge in
`extra_categories` (Kategorienamen wie `category`). `extra_categories(result, tags, name)` berechnet
sie aus `extra_rules` in `data/categories.json`:

| Hauptgang | zusätzlich unter |
|---|---|
| Vegane Käse- & Joghurtalternativen | Käse (Käse-Ersatz) bzw. Milch, Molkerei & Eier (Joghurt-/Sahne-Ersatz) |
| Fleisch- & Wurstersatz | Fleisch, Wurst & Fisch |
| Pflanzendrinks | Milch, Molkerei & Eier |
| Vegetarisch & vegan, tiefgekühlt | Tiefkühl |
| Tiefkühl, vegane Burger/Nuggets/Würstchen | Vegetarisch & vegan |
| süße Aufstriche (Nuss-Nougat-Creme …) | Süßes & Snacks |

Die Katalogsuche (`catalog_page`) findet einen Artikel in jedem seiner Gänge, die Zählung in
`public_catalog_categories` zählt ihn dort mit. Unterkategorie-Filter und
`public_catalog_subcategories` bleiben beim Hauptgang.

### Messung 09.12.2026 (Offline-Schätzung)

Grundlage: Katalog-Auszug mit 26.488 Artikeln, **ohne OFF-Tags**. Artikel, deren Live-Zuordnung der
alten Namensregel entspricht, wurden nur über den Namen neu eingeordnet; alle anderen bekamen einen
Ersatz-Tag ihrer Live-Unterkategorie. Die echten Zahlen liefert erst die Vorschau des Jobs
„Recategorize catalog“. Ohne den Wasser-Split wechseln etwa 1.260 Artikel die Unterkategorie.

| Unterkategorie | vorher | nachher |
|---|---:|---:|
| Sonstiges | 437 | ~146 |
| Getränke / Wasser → still · mit Kohlensäure · mit Geschmack | 143 | ~38 · ~82 · ~60 |
| Getränke / Saft & Schorle | 698 | ~755 |
| Getränke / Limonade & Softdrinks | 1.063 | ~965 |
| Milch / Joghurt & Quark | 608 | ~755 |
| Milch / Pudding & Desserts | 496 | ~365 |
| Tiefkühl / Weitere Tiefkühlware | 287 | ~119 |
| Tiefkühl / Gemüse & Obst · Fertiggerichte · Fisch & Fleisch | 134 · 53 · 59 | ~220 · ~115 · ~108 |
| Fleisch / Fleisch & Geflügel → Wurst & Aufschnitt | 657 · 1.043 | ~582 · ~1.111 |
| Kochen & Backen / Konserven · Backzutaten · Gewürze & Brühe | 1.584 · 541 · 587 | ~1.666 · ~594 · ~619 |
| Süßes / Chips, Nüsse & Trockenobst | 1.310 | ~1.351 |
| Drogerie / Körperpflege · Nahrungsergänzung | 238 · 168 | ~320 · ~180 |
| Baby / Babynahrung & Pflege | 150 | ~170 |
| Obst & Gemüse (gesamt) | 1.041 | ~983 |

Weitere Gänge (Schätzung, nur über den Namen): 742 Artikel, davon zusätzlich unter Molkerei 302,
Fleisch 295, Süßes 87, Käse 58, Vegetarisch & vegan 4. Mit OFF-Tags werden es mehr.

### Bekannte Restfehler

- Regelreihenfolge bei Mischnamen: „Ciabatta Peperoni“ → Konserven, „Leinsamen
  Roggenvollkornbrot“ → Backzutaten, „Pesto Spinat-Fetakäse“ → Käse.
- Falsche OFF-Tags gewinnen weiter (z. B. Kräuterbonbons mit Tiefkühl-Tag).
- Wortendungen treffen selten daneben („Hydorade“ → Fisch).
- Sauerrahm-Snacks und -Dips ohne weiteres Produktwort bleiben in „Sonstiges“.
- Der Rest von „Sonstiges“ ist überwiegend Non-Food oder Einträge ohne verwertbaren Namen.
- Wasser ohne Hinweis gilt als „mit Kohlensäure“; stille Wasser ohne „still/naturell“ im Namen
  und ohne OFF-Tag landen dort falsch.

### Frühere Messungen

Messung am 07.12.2026 über alle 26.386 freigegebenen Artikel: „Sonstiges“ 440 (1,7 %, vorher 781).
Stichproben von 60–70 Artikeln: Hauptkategorie etwa 97 %, Unterkategorie etwa 93 % richtig.
Messung am 08.12.2026 über alle 29.833 Produkte: Obst & Gemüse 1.231 statt 1.775; die übrigen
gehen vor allem zu Konserven, Gewürzen, Feinkost-Salaten, Aufstrichen und Getränken.
Die Website übernimmt die Kategorie aus der Datenbank; Stichwörter im Angebotsnamen verfeinern
nur noch die Produktart innerhalb dieser Kategorie (`web/src/supabase.ts`).
Regeln ändern: `data/categories.json` bearbeiten, `python3 -m unittest test_category_taxonomy`
in `backend/jobs` ausführen, dann neu zuordnen.

## Datenbank und Umstellung

1. Migration [`20261208090000_korblo_categories_v2.sql`](../supabase/migrations/20261208090000_korblo_categories_v2.sql)
   einspielen (Supabase SQL-Editor oder CLI): Spalte `products.subcategory`, Tabelle
   `catalog_categories`, Views `public_catalog_categories` (mit `position`) und
   `public_catalog_subcategories`, Filter `subcategories` in `catalog_page`.
2. GitHub-Action **Recategorize catalog** zuerst ohne „apply“ starten (Vorschau im Job-Summary),
   dann mit „apply“. Kuratierte Standardprodukte (`data/standard_products.json`) bleiben unberührt.
3. Bis zur Migration lassen die Import-Jobs die Spalte `subcategory` weg
   (`agent_common.drop_missing_columns`), damit nichts abbricht.
4. Migration [`20261209140000_products_extra_categories.sql`](../supabase/migrations/20261209140000_products_extra_categories.sql):
   Spalte `products.extra_categories text[] not null default '{}'`; „Vorratsschrank“ → „Kochen &
   Backen“ und „Saft & Smoothies“ → „Saft & Schorle“ in `catalog_categories`, `products` und
   `retailer_offers`; Getränke-Unterkategorien neu (Positionen 0–7), bestehendes „Wasser“ grob per
   Namensmuster auf still/Kohlensäure/Geschmack verteilt; Standardprodukte `water_15l` (still) und
   `water_sparkling_15l`; grobe Erstbefüllung von `extra_categories`;
   `public_catalog_articles` mit `extra_categories` als letzter Spalte; `public_catalog_categories`
   und `catalog_page` berücksichtigen Haupt- und weitere Gänge.
5. Danach **Recategorize catalog** wieder erst als Vorschau, dann mit „apply“: Der Job schreibt
   `category`, `subcategory` und `extra_categories` genau nach den neuen Regeln. Ohne die Spalte
   lässt er `extra_categories` weg; die Import-Jobs ebenso.
