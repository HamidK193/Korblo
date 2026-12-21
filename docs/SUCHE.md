# Artikelsuche

## Vollständiger freigegebener Katalog

`POST /rest/v1/rpc/catalog_page` lädt nach Name und Artikel-ID sortierte Seiten.
`term` sucht Worte in Name und Marke oder eine genaue GTIN, Produkt-ID oder
Artikel-ID. Jedes Suchwort muss ein Wort beginnen („cola“ → Cola, Coca-Cola,
Colabier) oder ein zusammengesetztes Wort beenden, mit mindestens drei Zeichen
davor und höchstens -n/-s danach („milch“ → Vollmilch, „tomate“ → Cherrytomaten).
Buchstaben mitten im Wort zählen nicht mehr („cola“ findet weder Chocolate noch
Rucola). Treffer am Wortanfang kommen zuerst, dann die am Wortende, je Stufe
alphabetisch; die Stufe des Cursors berechnet die Funktion selbst. Gleiche Regel
lokal in `SearchWords.swift` (iPhone) und `mobile/src/lib/search-words.ts`
(Android). Seit Migration `20261209180000_search_whole_words.sql`. `categories` akzeptiert die Kategorien aus `public_catalog_categories`.
Mit `page_size` von 1 bis 100 kommt höchstens eine zusätzliche Zeile als Hinweis
auf die Folgeseite zurück. Der letzte angezeigte Eintrag liefert `after_name`
und `after_article` für die nächste Anfrage.

Für eindeutige Warengruppen und Synonyme verwendet `catalog_page` zusätzlich die Katalogklassifikation.
„Schokolade“ findet Artikel aus „Schokolade & Riegel“ auch ohne das Suchwort im Namen, etwa Ferrero Rocher
und Kinder Bueno. Bei breiten Begriffen stehen verschiedene belegte Arten schon in der ersten Gruppe.
Präzise Anfragen wie „Pralinen“, „Tafelschokolade“, „Schokoriegel“ und „Katzen-Ergänzungsfutter“ grenzen sie ein.
„Wasser“ zeigt verschiedene Wasserarten. Bei „Sprudelwasser“ und „Selters“ steht Sprudel vor Medium.

Das optionale Ergebnisfeld `search_kind` enthält `water_still`, `water_medium`, `water_sparkling`,
`water_flavoured`, `cat_wet`, `cat_dry`, `cat_snack`, `cat_supplement`, `chocolate_tablet`,
`chocolate_praline` oder `chocolate_bar`. Sortenoffene und nicht eindeutig klassifizierte Artikel liefern
`null`. Die Art steht neben der Packungsgröße. Bei breiten Suchen nach Schokolade, Wasser und Katzenfutter
leiten die Clients aus den ersten gefilterten Treffern bis zu drei anklickbare Suchvorschläge ab. Ein Tipp
verwendet den präzisen Suchbegriff mit den aktiven Filtern. `subcategory` bleibt die Kategorie fürs Stöbern,
`basic_type` das Feld für Basispreisvergleiche.

`public_catalog_articles` enthält auch freigegebene Artikel ohne Preis.
Die Kategorie stammt aus `products.category`. Preise kommen weiterhin aus
`current_price_observations` und werden über die Artikel-ID zugeordnet.
Bei jedem Preis bleibt das Beobachtungsdatum sichtbar (`03.12.26`, klein unten rechts); die Quelle
steht nicht am Preis, sondern auf der Seite „Datenquellen“.

Die Bildfelder enthalten ausschließlich freigegebene Bilder der exakten GTIN
mit Herkunft, Lizenz und Attribution. Ein neues Frontfoto setzt die bisherige
Freigabe zurück. Bei fehlendem Packshot zeigen App und Web ein Kategoriesymbol.
Die Migration `20261206134441_public_catalog_browsing.sql` wurde auf Supabase
eingespielt. `supabase/tests/public_catalog.test.sql` prüft die Anbindung als
anonyme Leserolle. [OFF zu Frontfotos](https://openfoodfacts.github.io/openfoodfacts-server/api/how-to-download-images/)

## Deutsch, Englisch und Türkisch

Im Online-Katalog ordnet `catalog_page` bekannte Suchbegriffe unabhängig von der Oberflächensprache
derselben Warengruppe oder Produktart zu. Bei gleichen Filtern ergeben „Wasser“, `water` und `su`
die gleiche Trefferreihenfolge. Das gilt auch für „Milch“, `milk` und `süt` sowie für „Schokolade“,
`chocolate`, `çikolata` und `cikolata`.

Bei unterstützten Kombinationen berücksichtigt die Suche zusätzlich Marke oder Packungsgröße.
`Milka çikolata` sucht nach Schokolade der Marke Milka. `1 l süt` sucht nach Milch in einer
1-Liter-Packung und berücksichtigt auch die Angabe `1000 ml`. Weitere Begriffe laufen durch die
bestehende Wortsuche. [`catalog_search_sprachen.test.sql`](../supabase/tests/catalog_search_sprachen.test.sql)
prüft die Zuordnung, Trefferreihenfolge, Seitennavigation und exakte Suche nach Barcode oder Artikel-ID.

## Filter, Sortierung und Umkreis (alle drei Apps)

Stand 09.12.2026. Gleiche Namen und Regeln in der iPhone-App, der Android-App und im Web. Code:
iPhone `CatalogFilters.swift` und `LocationPreference.swift` (PreisfuchsDomain), Android
`mobile/src/lib/search-filters.ts`, Web `web/src/searchFilters.ts` und `web/src/productSort.ts`.
Bei jeder Sortierung zählt der gezeigte (günstigste) Preis; Artikel ohne Preis stehen hinten.

**Umkreis:** 2 / 5 / 10 / 15 / 25 km, Standard 5 km, überall als Auswahl (iPhone: Segmente,
Android: Chips, Web: Segmente im Standort-Panel und Auswahl im Profil). Gespeicherte Werte außerhalb
dieser Stufen (iPhone früher Schieber 1–100 km, Web früher bis 30 km) gelten als nächste Stufe, bei
Gleichstand die kleinere (30 → 25, 20 → 15, 1 → 2); 0, negative oder unlesbare Werte ergeben 5 km.

**Sortierung** (in dieser Reihenfolge angeboten, Standard „Empfohlen“):

| Name | Regel |
|---|---|
| Empfohlen | Reihenfolge der Suche (Treffer am Wortanfang vor Wortende, sonst Katalogreihenfolge). Das Web zieht bei gleicher Relevanz frische Preise (bis 30 Tage) vor ältere. |
| Preis | Günstigster Packungspreis zuerst. |
| Grundpreis | Preis je kg, l oder Stück, nur innerhalb derselben Einheit: je Einheit eine Gruppe, die größte zuerst; Artikel ohne Grundpreis nach allen Gruppen. |
| Rabatt | Größter Abstand zum Streichpreis (regulärer Preis über dem Preis) zuerst, Preise ohne Rabatt danach. |
| Neueste | Zuletzt beobachtete Preise zuerst. |
| Entfernung | Nächste Filiale des Markts mit dem gezeigten Preis zuerst (Regel unten). Nur mit Standort (PLZ oder GPS) und geladenen Filialen angeboten; fällt der Standort weg, gilt wieder „Empfohlen“. |

**Filter:**

| Name | Bedeutung | iPhone | Android | Web |
|---|---|---|---|---|
| Nur Basics | Produkttypen aller Marken, günstigster Preis je Menge | ✓ | ✓ | ✓ |
| Nur Angebote | Ein Preis in den gewählten Märkten ist von der Quelle als Aktion oder App-Preis markiert (`offer_type` nicht „regular“) oder hat einen Streichpreis | ✓ | ✓ | ✓ |
| Bio | Bio-Siegel aus den Produktdaten (`labels_tags` enthält `en:organic`, aus `public_catalog_articles`) **oder** „Bio“ als ganzes Wort in Name oder Marke („Bio-Milch“, „REWE Bio“ ja; „Biotin“, „Biomilch“, „Bioland“ nein) | ✓ | ✓ | ✓ |
| Märkte | Welche Märkte zählen | Schalter je Kette mit Preisen | Chips der aktiven Märkte | „Meine Märkte“, dauerhaft gespeichert (wie Android) |
| Eigenmarke | Nur Artikel mit Markenart `private_label` (Spalte `brand_type` der Preise bzw. Artikel) | ✓ | ✓ | ✓ |
| Höchstens 14 Tage alt | Nur Beobachtungen, deren Kalendertag (deutsche Zeit) höchstens 14 Tage vor heute liegt; ältere fallen weg, bevor der gezeigte Preis bestimmt wird | ✓ | ✓ | ✓ |

Nur im Web: „Nur in meinem Umkreis“, „Auch Artikel ohne Preis“, „App-Rabatte“ und „Persönliche Coupons“.

**Entfernung eines Artikels** (Sortierung „Entfernung“, Stand 09.12.2026): Es zählt der gezeigte Preis, also
der günstigste nach Umkreis und Filtern. Seine Entfernung ist die der nächsten Filiale im Umkreis, die zu
diesem Preis passt, nach derselben Regel wie „Umkreis je Händler“ (docs/KETTEN.md): gleiche Kette; bei Netto
mit bekanntem Händler nur Filialen dieses Händlers, bei „Netto“ ohne Zusatz jede Netto-Filiale. Kleinere
Entfernung zuerst; gleich weit: günstigerer Preis zuerst; sonst die Reihenfolge von „Empfohlen“. Artikel ohne
Preis oder ohne passende Filiale stehen hinten.

**Gemeinsame Testfälle:** [`data/fixtures/search-cases.json`](../data/fixtures/search-cases.json) für Bio,
Eigenmarke, „Höchstens 14 Tage alt“ und „Entfernung“. Die Fälle nennen in `expected` nur Artikel mit gezeigtem
Preis, in der erwarteten Reihenfolge; Artikel ohne Preis stehen überall hinten und zählen dort nicht.
`nearbyStores` sind Händlernamen der Filialen mit Entfernung (`null` = kein Standort: alle Märkte zählen,
„Entfernung“ wird nicht angeboten, es gilt „Empfohlen“).

## „Vergleichbar: … ab …“ bei Artikeln ohne Preis

Katalogartikel ohne eigenen Preis nennen den günstigsten Vergleichspreis ihres Basics-Typs. Preis und
Datum stammen aus derselben Zeile von `public_basic_prices`: der mit dem kleinsten `comparable_price`
je `basic_type` (bei gleichem Preis die neuere), nicht aus `newest_observed_at` der Übersicht. Das
Datum steht klein rechts als `03.12.26`. Ohne geladene Basics-Angebote bleibt die Zeile weg (kein
Preis ohne Datum).

## Suche mit Tippfehlertoleranz

`POST /rest/v1/rpc/search_articles` mit Projekt-API-Key und JSON:
`{"q":"Milch OR Vollmilch","max_results":30}`. Öffentlich für `anon` und `authenticated`.

Die Antwort ist ein Array verifizierter Katalogartikel, absteigend nach `rank`:

- `article_id` (UUID), `product_id`, `gtin`, `name`, `brand_name` identifizieren den Artikel.
- `best_price` (EUR) und `best_price_observed_at` gehören zum günstigsten sichtbaren Angebot.
- `offer_count` zählt aktuelle Beobachtungen einschließlich getrennter Standorte und Konditionen.
- Ohne Preis: `best_price` und Zeitpunkt `null`, Anzahl `0`.
- `image_url` stammt aus OFF und ist nur bei `image_reviewed=true` gesetzt.
- `rank` ist ein relativer Suchwert: deutscher Volltextrang + Namensähnlichkeit + Preisbonus 0,05.

Die Eingabe wird außen von Leerzeichen befreit; erlaubt sind 2–80 Zeichen danach.
`null`, leer, zu kurz oder zu lang ergibt `[]`. Kein Abschneiden langer Suchbegriffe.
`max_results` wird auf 1–50 begrenzt; fehlend oder `null` bedeutet 30. Keine Seitennavigation.
Name hat Volltextgewicht A, Marke B; deutsche Wortstämme und Websearch-Syntax werden unterstützt.
Tippfehler: Wortähnlichkeit über Namens-Trigramme (pg_trgm `<%`, Schwelle 0,6, indexiert).
Findet das nichts, folgt ein langsamerer Durchlauf mit Schwelle 0,5 (rund 175 ms), der auch
einen fehlenden Buchstaben in kurzen Wörtern findet („abrham“ → „Abraham“).
Keine zusätzliche unaccent-Extension; Umschriften wie „ae“ werden nicht automatisch gleichgesetzt.

Apps sollen die RPC nach kurzer Eingabepause abfragen und veraltete Antworten verwerfen.
Synonyme bleiben zunächst clientseitig: Begriffe als `Milch OR Vollmilch` zusammenfassen,
Mehrwortbegriffe mit doppelten Anführungszeichen gruppieren und auf insgesamt 80 Zeichen achten.
Keine parallelen Einzelaufrufe je Synonym und kein vollständiger Katalogdownload für die Suche.
Die Suche liefert keine Preisquelle oder Rabattbedingungen: Details über `article_id` nachladen,
dort Datum und Bedingungen sichtbar zeigen. Der Bestpreis ist deutschlandweit, ohne Radius.
Preise sind Beobachtungen, keine Live-Garantie; die aktuelle Preisview bestimmt Gültigkeit und Alter.

Die Funktion läuft als Aufrufer mit leerem Suchpfad; bestehende Rechte und RLS bleiben maßgeblich.
Keine neue Spalte: ein GIN-Ausdrucksindex über Name/Marke (deutsch) und ein GIN-Trigrammindex
auf `lower(name)` tragen die Suche. Gemessen: 240 ms für „Milch“ (viele Treffer, 28.000 Artikel).
Migrationen 20261129192136 und 20261129192317 sind angewendet; die Assertions in
`supabase/tests/article_search.test.sql` lesen nur.
