# Korblo-Kategorien

Stand: 08.12.2026. Quelle der Wahrheit: [`data/categories.json`](../data/categories.json) (Version 2).

## Aufbau

14 Kategorien wie die Gänge im Markt, plus „Sonstiges“ für Reste. Jede hat Unterkategorien
(insgesamt 61). Reihenfolge in der Datei = Reihenfolge in den Apps.

| Kategorie | Unterkategorien |
|---|---|
| Obst & Gemüse | Obst · Gemüse · Salat & Kräuter |
| Brot & Backwaren | Brot · Brötchen & Toast · Knäckebrot & Zwieback · Kuchen & Gebäck |
| Milch, Molkerei & Eier | Milch & Milchgetränke · Joghurt & Quark · Butter & Margarine · Sahne & Schmand · Eier · Pudding & Desserts |
| Käse | Schnittkäse · Frischkäse · Weich- & Hartkäse · Reibekäse |
| Fleisch, Wurst & Fisch | Fleisch & Geflügel · Wurst & Aufschnitt · Fisch & Meeresfrüchte |
| Vegetarisch & vegan | Fleisch- & Wurstersatz · Pflanzendrinks · Tofu, Tempeh & Seitan · Vegane Käse- & Joghurtalternativen |
| Tiefkühl | Pizza & Snacks · Gemüse & Obst · Fertiggerichte · Fisch & Fleisch · Pommes & Kartoffelprodukte · Eis · Weitere |
| Fertiges & Feinkost | Fertiggerichte · Salate & Snacks to go · Suppen & Eintöpfe · Feinkost, Dips & Antipasti |
| Vorratsschrank | Nudeln, Reis & Beilagen · Konserven & Hülsenfrüchte · Backzutaten · Öl & Essig · Gewürze & Brühe · Saucen, Senf & Ketchup |
| Frühstück | Müsli & Cerealien · Aufstriche, Honig & Marmelade · Kaffee · Tee & Kakao |
| Süßes & Snacks | Schokolade & Riegel · Bonbons & Fruchtgummi · Kekse & Waffeln · Chips, Nüsse & Trockenobst |
| Getränke | Wasser · Saft & Smoothies · Limonade & Softdrinks · Bier · Wein & Sekt · Spirituosen (18+) |
| Drogerie & Haushalt | Körperpflege · Putzen & Haushalt · Nahrungsergänzung |
| Baby & Tier | Baby · Tierbedarf |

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

Messung am 07.12.2026 über alle 26.386 freigegebenen Artikel: „Sonstiges“ 440 (1,7 %, vorher 781).
Stichproben von 60–70 Artikeln: Hauptkategorie etwa 97 %, Unterkategorie etwa 93 % richtig.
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
