# Start-RPC `public.start_page` (Plan, 14.12.2026)

Ziel: Die Startseite braucht eine einzige Abfrage statt etwa 20. Heute lädt die Website beim Start alle Preise
(rund 2.000 Zeilen, ~2 MB roh, ~260 KB gzip), dazu Produkte nach ID, Katalogfelder für Bilder, Basics und Filialen.
Bei langsamem 4G erscheint das erste Produktbild nach etwa 10 s (Messung in `CHANGELOG.md`, 14.12.2026).
Die RPC liefert nur, was die Reihen auf Start wirklich zeigen. iPhone, Android und Website rufen sie gleich auf.

Der Plan stammt aus dem Website-Chat. Die RPC baut der Daten-Chat; Schema, Indizes und Tests liegen dort.

## Aufruf

```sql
public.start_page(
  p_lat         double precision,          -- gerundete Mitte der gewählten PLZ, nie die Position des Geräts; Pflicht
  p_lon         double precision,          -- Pflicht
  p_radius_km   integer  default 5,        -- 1 bis 50; die Apps bieten 2, 5, 10, 20 km an
  p_chains      text[]   default null,     -- „Meine Märkte“ als chain_id (z. B. {lidl,aldi_sued}); null = alle
  p_include_app boolean  default false,    -- App-Preise (requires_app) mitzählen, Schalter „App-Rabatte“
  p_limit       integer  default 16        -- je Reihe höchstens so viele Einträge (12 gezeigt + 4 Reserve)
) returns jsonb
language sql stable security invoker
```

- Freigabe: `grant execute … to anon, authenticated`. Die RPC liest nur öffentliche Sichten
  (`current_price_observations`, `public_catalog_articles`, `public_basic_summary`, `public_basic_prices`,
  `basic_images`, `stores`, `retailers`). Sie liefert für Gäste und Angemeldete dasselbe.
- Die PLZ bleibt in den Apps; aus ihr wird wie bisher die Mitte bestimmt. Hat die Datenbank eine Tabelle mit
  PLZ-Mitten, kann später ein Parameter `p_postcode` dazukommen. Er ist nicht nötig für den ersten Schritt.
- Standort nur ungefähr: Die Clients schicken nur die Mitte der gewählten PLZ, auf 2 Nachkommastellen (~1 km)
  gerundet, nie die Position des Geräts (passend zu den Datenschutztexten). Die RPC speichert nichts.
- Ziel: unter 300 ms in der Datenbank, Antwort unter 30 KB gzip. Die 3-s-Grenze für `anon` darf nie erreicht
  werden. Wo nötig, Indizes auf `observed_at`, `(chain_id, observed_at)` und Kategorie.
- Clients dürfen die Antwort 10 Minuten zwischenspeichern, Schlüssel: gerundete Koordinaten, Umkreis, Märkte,
  App-Schalter.

## Märkte in der Nähe

1. Filialen: `stores.is_active` und Abstand zur Mitte ≤ `p_radius_km` (Haversine; vorher grob über
   Breite/Länge eingrenzen wie `web/src/stores.ts`).
2. Ketten in der Nähe: `retailers.chain_id` (bzw. `chain_name`) jeder solchen Filiale. Netto Marken-Discount,
   Netto (Stavenhagen) und Netto Dansk zählen als eine Kette „Netto“ (wie `chain_name`).
3. Gilt `p_chains`, bleiben nur diese Ketten.
4. Ein Preis zählt, wenn seine Kette in der Nähe ist. Hat der Preis eine `store_id`, muss genau diese Filiale im
   Umkreis liegen. Preise ohne Filiale gelten kettenweit (Prospekte).
5. App-Preise (`requires_app`) nur mit `p_include_app = true`. Persönliche Coupons (`is_personalized`) nie.

## Antwort

```json
{
  "generated_at": "2026-12-14T09:30:00Z",
  "chains": [ { "chain_id": "lidl", "chain_name": "Lidl", "nearest_km": 0.7, "stores": 2 } ],
  "rows": {
    "offers":   [ Artikel ],
    "observed": [ Artikel ],
    "basics":   [ Basic ],
    "reduced":  [ Artikel ],
    "categories": [
      { "category": "Obst & Gemüse",          "title": "Obst & Gemüse",   "items": [ Artikel ] },
      { "category": "Milch, Molkerei & Eier", "title": "Molkerei",        "items": [ Artikel ] },
      { "category": "Fleisch, Wurst & Fisch", "title": "Fleisch & Wurst", "items": [ Artikel ] },
      { "category": "Getränke",               "title": "Getränke",        "items": [ Artikel ] }
    ]
  }
}
```

`chains` füllt auch die Logo-Leiste „Märkte in deiner Nähe“ (nach `nearest_km`, die ersten 5 zeigt Start).

### Artikel (Reihen offers, observed, reduced, categories)

Je Artikel genau ein Preis: der günstigste passende Preis in der Nähe.

| Feld | Typ | Inhalt |
|---|---|---|
| `article_id` | uuid | Katalogartikel (für das Produktblatt) |
| `product_id` | text | Produkt-ID wie in `current_price_observations` (Korb, Favoriten) |
| `name` | text | Anzeigename ohne Firmenform (wie `products.name` nach der Bereinigung vom 14.12.) |
| `brand_name` | text, null | Marke |
| `package_label` | text, null | Packung einheitlich geschrieben („1,25 l“, „4 × 120 g“, „24 × 0,33 l“) |
| `category` | text | Kategorie wie in den Apps |
| `image_thumb_url` | text | Vorschaubild (400 px). Pflicht: ohne Bild kein Eintrag (Start zeigt nur Karten mit Bild) |
| `image_url` | text | großes Bild fürs Produktblatt |
| `image_kind` | text | `packshot`, `ai_packshot` oder `produce` (lose Ware, Bild füllt die Fläche) |
| `price` | numeric | Preis der Packung |
| `regular_price` | numeric, null | Normalpreis, nur wenn größer als `price` |
| `discount_percent` | integer, null | `round((regular_price - price) / regular_price * 100)`, nur mit Normalpreis |
| `offer_type` | text | `regular`, `sale` oder `app_discount` |
| `requires_app` | boolean | App-Preis |
| `app_name` | text, null | z. B. „Lidl Plus“ |
| `unit_price`, `unit` | numeric, text, null | Grundpreis („4,09 € / kg“) |
| `valid_until` | date, null | „Gültig bis“ |
| `observed_at` | timestamptz | Datum am Preis (Pflicht, klein unten rechts) |
| `chain_id`, `chain_name` | text | Kette für Logo und Namen (aus `retailers.chain_name`, Rückfall Händlername) |

Ein Angebot ist ein Preis mit `offer_type` ≠ `regular` oder `regular_price > price` (wie `isOfferPrice` in
`web/src/searchFilters.ts`).

### Basic (Reihe basics, „Günstig in deiner Nähe“)

Nur Basics aus `public_basic_summary` (Preis aus den letzten 30 Tagen) mit Bild in `basic_images`.

| Feld | Typ | Inhalt |
|---|---|---|
| `basic_type`, `basic_name` | text | z. B. `chicken_breast_400`, „Hähnchenbrust · 400 g“ |
| `reference_amount`, `reference_unit` | numeric, text | Bezugsmenge (400, g); Einheit wie im Namen (ml bei Senf) |
| `thumb_url`, `image_url` | text | aus `basic_images` |
| `comparable_price` | numeric | günstigster Preis auf die Bezugsmenge umgerechnet |
| `price`, `package_label` | numeric, text | Preis und Packung genau dieses Angebots |
| `converted` | boolean | Packung weicht von der Bezugsmenge ab → Text „umgerechnet auf 400 g“ |
| `observed_at` | timestamptz | Datum genau dieses Angebots |
| `chain_id`, `chain_name` | text | Kette dieses Angebots |
| `chain_count` | integer | verschiedene `chain_name` mit Preis in der Nähe („6 Märkte“) |
| `position` | integer | Reihenfolge aus `public_basic_summary` |

## Reihen: Auswahl, Sortierung, Höchstzahl

Alle Reihen enthalten nur Artikel mit Preis und Bild. Je Reihe höchstens `p_limit` (16): Start zeigt 12, die
übrigen 4 ersetzen Karten, deren Bild nicht lädt. Ein Artikel steht nur in einer Reihe; die Reihen werden in
dieser Reihenfolge gefüllt.

| Reihe | Auswahl | Sortierung |
|---|---|---|
| `offers` („Angebote in deiner Nähe“, ohne Standort „Angebote“) | Angebote in der Nähe | `observed_at` absteigend, dann `price` aufsteigend |
| `observed` („Gerade beobachtet“) | nur wenn `offers` leer ist: alle Preise in der Nähe; höchstens 6 | Tag von `observed_at` absteigend, am selben Tag Angebote zuerst, dann `price` aufsteigend |
| `basics` („Günstig in deiner Nähe“) | siehe Basic; je Kette nur das günstigste Angebot, dann das günstigste davon | `position` |
| `reduced` („Stark reduziert“, „Nach Rabatt laut Prospekt“) | Angebote mit `discount_percent` > 0, ohne Artikel aus `offers` | `discount_percent` absteigend, dann `observed_at` absteigend |
| `categories` (4 Reihen) | erst Angebote, dann übrige Preise der Kategorie; ohne Artikel aus den Reihen darüber | Angebote vor übrigen, je `observed_at` absteigend, dann `price` aufsteigend |

„Deine Favoriten“ und „Zuletzt angesehen“ kennt nur das Gerät. Sie bleiben vorerst bei den Clients. Wenn sie
auch schneller werden sollen, kommt später eine zweite RPC `start_items(p_product_ids text[], …)` dazu: gleiche
Felder wie Artikel, höchstens 24 IDs.

## Regeln, die gelten bleiben

- Preise sind Beobachtungen mit Datum; nie „live“ behaupten (AGENTS.md).
- Die Rangliste ist nicht käuflich: Die Sortierung oben gilt für alle Ketten gleich, ohne Gewichtung.
- Keine Artikel ohne Preis (Betreiber 14.12.2026).
- Bei abweichender Packung eines Basics nie den umgerechneten Preis bloß neben die echte Packung stellen.

## Einführung

1. Daten-Chat baut die RPC mit pgTAP-Test (Felder, Höchstzahl, kein Artikel ohne Bild oder Preis, Netto nur
   einmal, Laufzeit) und prüft auf einem Branch mit „Database SQL check“.
2. Website stellt Start auf die RPC um; die übrigen Seiten laden die Preise weiter wie bisher, aber erst nach
   dem Zeichnen von Start.
3. iPhone und Android folgen; Abgleich in `docs/APP_ABGLEICH.md`.
