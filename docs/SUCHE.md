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
