# Kassenbon-Scan: Server-Vertrag

Stand 09.12.2026. Plan und Betreiberentscheidungen: `docs/KASSENBON_PLAN.md`.
Server: `supabase/migrations/20261209190000_receipts.sql`. Zeilenregeln zusätzlich in Python
(`backend/jobs/receipt_lines.py`, Tests in `test_receipt_lines.py`). Prüfen: `backend/jobs/review_receipts.py`.

## Ablauf für die Apps

1. Nur **angemeldete** Nutzer (kein anonymer Login). Sonst `login_required`.
2. Texterkennung auf dem Gerät (iPhone Vision, Android ML Kit, Web Tesseract) → Liste von Zeilen.
   **Wichtig:** Eine Bonzeile = ein String, also Name und Preis zusammen (`"MILCH 3,5% 1,19 A"`).
   Erkennungs-Blöcke nach der y-Position zu Zeilen zusammenfügen, links nach rechts, Reihenfolge von oben
   nach unten. Kommt ein Preis trotzdem allein in der nächsten Zeile (`"Gurke"`, `"0,69 A"`), fügt der Server
   die beiden zusammen; kommen alle Namen vor allen Preisen, geht das nicht.
3. `receipt_preview(lines)` → Markt, Datum, Positionen mit bis zu drei Artikelvorschlägen.
4. Nutzer prüft Markt/Filiale, Datum, je Position Artikel (bestätigen, anderen wählen, weglassen).
   Beim Ändern des Artikels die normale Suche (`catalog_page`, `search_articles`) nutzen; nur geprüfte
   Artikel (`public_catalog_articles`) sind erlaubt. Bei Netto zusätzlich die Firma (siehe „Netto: welche Firma?“).
5. Foto hochladen: Bucket `receipt-photos`, Pfad `<auth.uid()>/<neue uuid>.jpg|png|webp`, höchstens 3 MB
   (JPEG, PNG, WebP). Wie bei Preis-Meldungen und Korrekturen. Das Foto ist Pflicht.
6. `submit_receipt({...})` → Bon-ID. Status „offen“ (wird geprüft).
7. Eigene Bons lesen: `receipts` und `receipt_items` (nur eigene Zeilen, siehe unten).

Text für Nutzer: Preise aus Bons sind Beobachtungen mit Kaufdatum, keine Garantie. Das Foto wird nach
der Prüfung gelöscht und die Preise gehen nur in die Korblo-Datenbank.

## Netto: welche Firma?

Betreiberentscheidung 09.12.2026 (`docs/KETTEN.md`, „Netto: zwei Händler, eine Kette“): In der Marktwahl des
Bons gibt es nur **einen** Eintrag „Netto“ (Netto-Logo), keinen eigenen Eintrag „Netto (Stavenhagen)“ mehr. Der
Bon behält aber immer die **genaue Firma**: `retailer_id` ist `netto_md` (Netto Marken-Discount) oder
`netto_dansk` (Netto (Stavenhagen), in der App „Netto mit Hund (Stavenhagen)“), nie `netto`. Preise zählen je
Firma im Umkreis; ein Bon darf nie der falschen Firma zugeordnet werden.

Gleiche Regel in Web, Android und iPhone, geprüft mit
[`data/fixtures/receipt-netto-cases.json`](../data/fixtures/receipt-netto-cases.json) (Python prüft dort die
Server-Erkennung):

1. **Netto vorwählen**, wenn der Server eine Netto-Firma erkennt (`retailer_hint` = `netto_md`/`netto_dansk`)
   oder wenn er gar keine Kette erkennt und die App auf dem Bon „Netto“ findet: eine Zeile nur „Netto“ (auch
   „Netto Filiale …“, „Netto Markt“, „Netto Supermarkt“) oder einen starken Firmenhinweis (unten). Erkennt der
   Server eine andere Kette (z. B. Lidl mit „MWST + NETTO = BRUTTO“), gilt die.
2. **Firma vorauswählen** aus Hinweisen auf dem ganzen Bon (Vergleichsschreibweise wie in `docs/KETTEN.md`,
   ganze Wörter):

   | Firma | starke Hinweise (zeigen auch „Netto“) | weitere Hinweise (nur bei Netto) |
   |---|---|---|
   | `netto_md` | „Netto Marken…“, „Netto MD“, „Marken-Discount“ (Logo-Zusatz, oft eigene Zeile) | Firmensitz „Maxhütte(-Haidhof)“, „netto-online.de“ |
   | `netto_dansk` | „Netto ApS“, „Netto Stavenhagen“ | Rechtsform „ApS & Co. KG“, „netto.de“, „Salling Group“ |

   Dazu die vom Server erkannte Firma. Genau eine Firma gefunden → vorauswählen. Keine oder beide → nicht raten.
   Der Ort „Stavenhagen“ allein zählt nicht (dort gibt es auch Netto Marken-Discount); „NMD“ ist kein belegter
   Bon-Text und zählt ebenfalls nicht.
3. **Filiale entscheidet:** Ist eine Filiale gewählt, bestimmt ihr Händler (`stores.retailer_id`) die Firma.
   Die Apps bieten bei Netto nur Filialen der gewählten Firma an; ohne gewählte Firma Filialen beider Firmen,
   und die gewählte Filiale setzt die Firma (Android: nächste Filiale je Firma, iPhone: Filialsuche über beide).
   Web hat keine Filialwahl.
4. **Sonst fragen:** „Welcher Netto?“ mit „Netto Marken-Discount“ und „Netto mit Hund (Stavenhagen)“. Bis zur
   Antwort ist „Bon senden“ gesperrt mit dem Hinweis „Bitte wähle aus, welcher Netto es war.“ Die
   vorausgewählte Firma bleibt änderbar.
5. Gesendet wird die Firma als `retailer_id` (und `p_retailer_id` bei einer neuen Vorschau). Der Server bleibt
   unverändert: `receipt_preview` erkennt nur die eindeutigen Köpfe („Netto Marken…“, „Netto MD“, „Netto ApS“,
   „Netto Stavenhagen“), „Netto“ allein bleibt `null`; `submit_receipt` prüft, dass die Filiale zur Firma passt.

## `receipt_preview(p_lines text[], p_retailer_id text default null) → jsonb`

PostgREST: `POST /rest/v1/rpc/receipt_preview` mit `{"p_lines": [...], "p_retailer_id": null}`.

- `p_lines`: 1–200 Zeilen, je höchstens 200 Zeichen. Leere Zeilen sind erlaubt und werden übergangen.
- `p_retailer_id`: optional, eine `retailers.id` (z. B. `lidl`, `aldi_sued`, `rewe`). Gesetzt = Nutzer hat die
  Kette gewählt; sie gilt dann statt der erkannten.
- Liest nur, speichert nichts (der Bon-Text verlässt das Gerät erst hier, nach dem Antippen von „Prüfen“).

Antwort:

```json
{
  "retailer_id": "lidl",
  "retailer_hint": "lidl",
  "purchased_on": "2026-12-09",
  "items": [
    {
      "position": 1,
      "line_text": "Butter 2 x 1,79 3,58 A",
      "name": "Butter",
      "quantity": 2,
      "unit_price": 1.79,
      "total": 3.58,
      "discount": 0.30,
      "discount_text": "Lidl Plus Rabatt",
      "is_weighed": false,
      "candidates": [
        {"article_id": "…", "name": "Butter", "brand_name": "Milbona", "package_size": "250 g",
         "score": 1.0, "source": "alias"},
        {"article_id": "…", "name": "Süßrahmbutter", "brand_name": "Milbona", "package_size": "250 g",
         "score": 0.71, "source": "match"}
      ]
    }
  ],
  "skipped": [
    {"line_text": "Pfandartikel 0,25 EUR 0,25 B *", "reason": "deposit"},
    {"line_text": "zu zahlen 6,28", "reason": "total"}
  ]
}
```

- `retailer_id`: `p_retailer_id`, sonst die erkannte Kette, wenn es sie in `retailers` gibt; sonst `null`.
- `retailer_hint`: erkannte Kette, auch ohne Eintrag in `retailers` (`dm`, `rossmann`, `aldi` = Aldi ohne
  Nord/Süd). Bei `retailer_id = null` den Nutzer die Kette wählen lassen.
  Erkannt: Lidl, Aldi Süd/Nord, REWE, Edeka, Netto (Marken-Discount / Stavenhagen), Penny, Kaufland, Norma,
  dm, Rossmann, Globus, Marktkauf, tegut, famila, nahkauf. „Netto“ ohne Firmenzusatz bleibt `null` (die App fragt,
  siehe „Netto: welche Firma?“).
- `purchased_on`: erstes gültiges Datum `TT.MM.JJ` / `TT.MM.JJJJ`, nicht in der Zukunft; sonst `null`.
  Kann älter als 30 Tage sein, dann lehnt `submit_receipt` ab (vorher Hinweis zeigen).
- `items[]`:
  - `quantity`: Stückzahl (ganzzahlig) oder bei `is_weighed = true` das Gewicht in kg (`0.756`).
  - `unit_price`: Preis je Stück bzw. je kg, **vor** Rabatt.
  - `total`: Zeilenbetrag vor Rabatt (`quantity × unit_price`, gerundet). Bezahlt = `total - discount`.
  - `discount`: Summe der Rabattzeilen direkt nach der Position (positiv), `discount_text` = Text der letzten.
  - `candidates`: höchstens 3, beste zuerst. `source = "alias"` heißt: diese Zeile wurde bei dieser Kette schon
    einmal vom Betreiber bestätigt (`score` 1.0) → vorauswählen. `source = "match"`: Ähnlichkeit von Name
    und Marke (`score` 0.30–0.99, +0.1 bei gleicher Packungsgröße). Vorschlag ab etwa 0.6 vorauswählen,
    darunter nur anbieten. Leere Liste = nichts gefunden, Nutzer sucht selbst oder lässt die Position weg.
- `skipped[].reason`: `total` (Summenzeile; alles danach `after_total`), `deposit` (Pfand, Leergut), `meta`
  (Zahlung, Steuer, Kasse, Kopf/Fuß), `date`, `address`, `header` (Kettenname), `text` (Zeile ohne Preis),
  `discount` (als Abzug übernommen), `discount_unmatched`, `storno` (Position wieder entfernt),
  `storno_unmatched`, `quantity`/`weight` (Mengen- bzw. Gewichtszeile ohne passende Position), `price_only`,
  `no_name`, `price_out_of_range` (ab 200 €). Nur zur Anzeige „nicht übernommen“, nicht zurückschicken.

Erkannte Zeilenformen:

| Form | Beispiel | Ergebnis |
| --- | --- | --- |
| Name Preis [Steuer] | `MILCH 3,5% 1,19 A`, `Kaffee 4,99`, `Cola 1,39 B *` | Position |
| Menge inline | `Joghurt 2 x 0,49 0,98 A` | quantity 2, unit_price 0,49 |
| Mengenzeile davor/danach | `2 x 0,89` + `Zitronen 1,78 A` (oder umgekehrt), `2 Stk x 0,99` | quantity 2 |
| Name, dann Menge mit Betrag | `Mineralwasser` + `6 x 0,19 1,14 A` | quantity 6 |
| Gewicht danach / inline | `Bananen 1,13 A` + `0,756 kg x 1,49 EUR/kg` | is_weighed, quantity 0,756, unit_price 1,49 |
| Rabatt | `Rabatt -0,30`, `Preisvorteil 1,00-`, `Lidl Plus Rabatt -0,30 A` | discount der vorigen Position |
| Storno | `Storno Quark -0,99 A` | entfernt die vorige Position mit gleichem Betrag |
| Pfand/Leergut | `Pfand 0,25 A`, `LEERGUT -0,75 A` | übersprungen, nie als Rabatt |
| Summe und alles danach | `SUMME EUR 4,86`, `zu zahlen 6,28` | übersprungen |

Fehler (Meldungstext der PostgREST-Antwort): `login_required`, `invalid_field:lines`,
`invalid_field:retailer_id`.

## `submit_receipt(p_receipt jsonb) → uuid`

PostgREST: `POST /rest/v1/rpc/submit_receipt` mit `{"p_receipt": {...}}`. Antwort: die Bon-ID (String).

```json
{
  "retailer_id": "lidl",
  "store_id": "8c1d…",
  "purchased_on": "2026-12-09",
  "photo_path": "<auth.uid()>/<uuid>.jpg",
  "items": [
    {"line_text": "Butter 2 x 1,79 3,58 A", "name": "Butter", "quantity": 2, "unit_price": 1.79,
     "discount": 0.30, "discount_text": "Lidl Plus Rabatt", "is_weighed": false, "article_id": "…"},
    {"line_text": "Bananen 1,13 A", "name": "Bananen", "quantity": 0.756, "unit_price": 1.49,
     "is_weighed": true, "article_id": null}
  ]
}
```

- `retailer_id`: optional, `retailers.id`. `store_id`: optional, `stores.id`; muss zur Kette passen. Fehlt die
  Kette, wird sie aus der Filiale genommen. Ohne Kette kann der Betreiber den Bon nur ablehnen, also die
  Kette in der App möglichst erzwingen. Bei Netto immer die Firma (`netto_md` oder `netto_dansk`), nie `netto`.
- `purchased_on`: `JJJJ-MM-TT`, nicht nach heute und höchstens 30 Tage alt (deutsche Zeit).
- `photo_path`: Pflicht, eigener Ordner, Datei muss schon im Bucket liegen, je Foto nur ein Bon.
- `items`: 1–100. Die Reihenfolge im Array wird die Position (1…n); `position` aus der Vorschau wird ignoriert.
  - `name`: Pflicht, 1–200 Zeichen (Text aus der Vorschau, nicht der Katalogname: daraus lernt der Server
    die Zuordnung Bon-Text → Artikel).
  - `line_text`: optional (sonst `name`), höchstens 200 Zeichen.
  - `quantity`: Zahl > 0 und ≤ 100, ohne `is_weighed` ganzzahlig, höchstens 3 Nachkommastellen. Standard 1.
  - `unit_price`: Zahl > 0 und < 200, höchstens 2 Nachkommastellen (Preis vor Rabatt).
  - `discount`: optional, ≥ 0, 2 Nachkommastellen, kleiner als `quantity × unit_price`.
  - `discount_text`: optional, höchstens 200 Zeichen. `is_weighed`: optional, Boolean.
  - `article_id`: optional; wenn gesetzt, ein geprüfter Katalogartikel. Positionen ohne Artikel dürfen
    mitgeschickt werden (Beleg vollständig), werden aber bei der Prüfung abgelehnt.
- Grenzen: 10 Bons je Nutzer und Tag. Derselbe Bon (gleicher Tag, gleiche Kette, gleiche Anzahl Positionen und
  gleiche Summe) wird nur einmal angenommen.

Fehler: `login_required`, `rate_limited`, `duplicate`, `photo_required`, `photo_missing`,
`invalid_field:receipt|retailer_id|store_id|purchased_on|photo_path|items`,
`invalid_field:items.<n>` und `invalid_field:items.<n>.<feld>` (n = Stelle im Array ab 1, Feld z. B.
`unit_price`, `quantity`, `discount`, `article_id`, `name`).

## Eigene Bons lesen

RLS: jeder sieht nur seine eigenen Bons und Positionen; schreiben nur über `submit_receipt`.

- `receipts`: `id, user_id, retailer_id, store_id, purchased_on, has_photo, status, created_at, reviewed_at`
  (`status`: `open` = wird geprüft, `accepted`, `rejected`). Nicht lesbar: `photo_path`, `review_note`.
- `receipt_items`: `id, receipt_id, position, line_text, name, quantity, unit_price, is_weighed, discount,
  discount_text, article_id, status`.

Nur die genannten Spalten im `select` anfordern (kein `*`), sonst antwortet PostgREST mit einem
Rechtefehler.

## Prüfung und Preisbeobachtungen (Betreiber)

`python backend/jobs/review_receipts.py list | show <id> | photo <id> | accept <id> [--note] | reject <id> --note | summary`
(ruft `public.review_receipt` und `public.receipt_review_items`, beide nur `service_role`).

Bei „angenommen“ wird jede offene Position mit geprüftem Artikel zu einer Zeile in `price_observations`:
Quelle `Kassenbon`, Lizenz `Preisfuchs (eigene Nutzermeldungen)`, `source_ref` = Positions-ID,
`observed_at` = Kaufdatum 12:00 (UTC, nie in der Zukunft), Filiale und Region des Bons, `confidence` 0.75,
öffentlich. Preis = Regalpreis vor Rabatt als Normalpreis (`offer_type = regular`); Rabatte auf dem Bon sind oft
App- oder persönliche Coupons und werden nicht übernommen (Betreiberentscheidung 09.12.2026). Wiegeware: Kilopreis, als Packungspreis nur bei einem 1-kg-Artikel,
sonst `price_basis = kg` (erscheint dann nicht in `current_price_observations`). Danach merkt sich
`receipt_aliases` die Zuordnung Bon-Text → Artikel je Kette. Positionen ohne Artikel werden abgelehnt.
Das Foto löscht `report_photo_cleanup.py` 30 Tage nach der Prüfung (nicht eingereichte Fotos nach 48 Stunden).
