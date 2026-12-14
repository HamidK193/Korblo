# Korblo-Ketten

Stand: 09.12.2026. Quelle der Wahrheit: [`data/chains.json`](../data/chains.json) (Version 2).
Web, Android und iPhone erkennen Ketten nach derselben Tabelle und denselben Regeln.

## Aufbau der Tabelle

Je Kette ein Eintrag:

| Feld | Bedeutung |
|---|---|
| `id` | Kennung in den Apps. Für die Standardketten historisch: `aldi` ist **Aldi Süd**, `netto` ist **Netto** (beide Netto-Händler, siehe unten; gespeicherte Marktwahl, Logos und Märkte hängen daran). Sonst gleich `retailerId`. |
| `name` | Anzeigename („Netto“, „Aldi Süd“). |
| `retailerId`, `retailerName` | Kennung und Name in der Supabase-Tabelle `retailers` (so heißen die Händler in den Preisbeobachtungen). Fehlen bei einer Kette mit `members`. |
| `standard` | `true`: Standardkette im Preisvergleich (Liste, Marktvergleich, Basics, Umkreis). |
| `aliases` | Wortfolgen, an denen ein Händlername erkannt wird, in Vergleichsschreibweise (siehe unten). Bei einer Kette mit `members` die Namen ohne bestimmten Händler (`netto`). |
| `wholeNameOnly` | `true`: nur der ganze Name zählt („Müller“ ja, „Feinkost Müller“ nein). Für Namen, die auch Familiennamen oder Wörter sind (Müller, basic). |
| `wikidata` | OpenStreetMap `brand:wikidata` der Kette (für Filialen aus OpenStreetMap). |
| `members` | Nur Netto: mehrere Händler (Firmen) unter einer Kette, je Händler `retailerId`, `retailerName`, `aliases`, `wikidata`. Jeder Händler hat eigene Preise und eigene Filialen. |

Die Reihenfolge der Standardketten ist die Reihenfolge in den Apps und entscheidet bei Gleichstand
im Einkaufsplan (docs/LISTE_PLAN.md): Lidl, Aldi Nord, Aldi Süd, Rewe, Edeka, Kaufland, Penny, Netto, Norma, Combi.

## Erkennung eines Händlernamens

1. **Vergleichsschreibweise:** klein, ä→ae, ö→oe, ü→ue, ß→ss, Akzente weg, alles außer a–z und 0–9
   wird zu einem Leerzeichen („Netto Marken-Discount“ → `netto marken discount`, „ALDI SÜD“ → `aldi sued`).
   Gleiche Regel wie `normalize` in `backend/jobs/osm_stores_agent.py`.
2. **Ganze Wörter:** Eine Wortfolge aus `aliases` zählt nur als ganze Wörter („Normal Markt“ ist nicht Norma,
   „Rewe Center“ ist nicht „E center“).
3. **Längste Wortfolge gewinnt**, die Wortfolgen der Händler einer Kette mit `members` eingeschlossen
   (`netto stavenhagen` vor `netto`); bei gleicher Länge die Kette weiter vorn. Ergebnis: die Kette und, wenn
   die Wortfolge zu einem Händler gehört, dieser Händler (`netto` / `netto_dansk`). „Netto“ allein ergibt die
   Kette ohne bestimmten Händler.
4. Erkennt der Name eine **andere bekannte Kette** (dm, Rossmann, Globus …), ist er keine
   Standardkette und bleibt im Preisvergleich außen vor.

### „Aldi“ und „Netto“ ohne Zusatz

**Regel:** „Aldi“ allein gehört zu **keiner** Kette, „Netto“ allein gehört zu **Netto** (ohne bestimmten Händler).

- Aldi Nord und Aldi Süd sind zwei Ketten mit eigenen Preisen, eigenem Logo und etwa gleich vielen Filialen
  (2.219 bzw. 2.007 aktive Filialen in `stores`, 09.12.2026). „Aldi“ wird deshalb nie still zu Aldi Süd.
- Netto Marken-Discount und Netto mit dem Hunde-Logo (Sitz Stavenhagen) sind seit dem 09.12.2026 eine Kette
  „Netto“ (Betreiberentscheidung). „Netto“ allein ist damit nicht mehr offen. Welcher Händler gemeint ist, bleibt
  offen; im Umkreis zählt so ein Preis, sobald irgendeine Netto-Filiale nah ist (siehe „Umkreis je Händler“).
- Die Kassenbon-Erkennung (`receipt_lines.py`) behandelt „Netto“ allein noch als offen (eigene Zuordnung,
  siehe „Noch nicht an der Tabelle“).

In den echten Daten kommt keiner der beiden Namen ohne Zusatz vor: Preisbeobachtungen tragen den Namen aus
`retailers` (Stand 09.12.2026 in `current_price_observations`: Netto Marken-Discount 257, Rewe 198,
Netto (Stavenhagen) 120, Edeka 119, Lidl 104, Kaufland 36, Penny 26, dm 24 + dm-drogerie markt 7, Norma 10,
Aldi Nord 7, Aldi Süd 3, dazu einzelne andere Händler; in `public_basic_prices` dieselben Ketten).
Namen ohne Zusatz können aus Nutzermeldungen oder Open-Food-Facts-Angaben stammen.

### Filialen aus OpenStreetMap

Zuerst `brand:wikidata` (siehe `wikidata`, bei Netto je Händler), dann `brand`, `name`, `operator` nach der
Regel oben (`marketForOsmTags` in `mobile/src/data/stores.ts`, `retailerNameForOsmTags` in `web/src/chains.ts`,
wie `detect_retailer` im Backend). „Aldi“ allein ergibt keine Filiale. Wie im
Backend gilt eine Filiale mit Marke „Netto“ ohne Wikidata als Netto Marken-Discount; so stimmt der
Overpass-Ersatz der App mit den Filialen in `stores` überein.

## Netto: zwei Händler, eine Kette

Betreiberentscheidung 09.12.2026: Netto (Stavenhagen) (Hunde-Logo, `netto_dansk`, Wikidata Q552652) gehört
zur Standardkette **Netto** wie Netto Marken-Discount (`netto_md`, Q879858). Web, Android und iPhone zeigen
beide als „Netto“ mit dem Netto-Logo: eine Marktwahl, ein Eintrag in Liste, Marktvergleich, Basics und Filtern.
Gespeicherte Wahl bleibt gültig: `netto` bleibt `netto`; eine gespeicherte Händler-Kennung (`netto_dansk`,
`netto_md`) führt zu `netto`.

Die beiden Firmen haben aber **eigene Preise und eigene Filialen** (Netto (Stavenhagen) nur im Nordosten).
Die Daten bleiben je Händler getrennt (`retailers`, `stores`, Preisbeobachtungen); erst die Apps fassen sie
zusammen. Hat Netto für einen Artikel mehrere Preise im Umkreis, zählt der günstigste; Zeile, Artikelname
und Datum stammen aus genau dieser Beobachtung (W12).

### Umkreis je Händler

Gleiche Regel auf allen drei Plattformen, geprüft mit `data/fixtures/list-plan-cases.json`:

1. **Märkte im Umkreis** sind Schlüssel: je Filiale im Umkreis die Kette (`netto`) und, wenn die Kette
   `members` hat und der Händler der Filiale bekannt ist, zusätzlich `kette:händler` (`netto:netto_dansk`).
   Eine Filiale nur als „Netto“ (Händler offen) ergibt nur `netto`.
2. **Ein Preis zählt** mit Standort nur, wenn seine Kette eine Standardkette ist und
   - sein Händler bekannt ist und `kette:händler` im Umkreis liegt (ein Preis von Netto (Stavenhagen) nur mit
     einer Filiale von Netto (Stavenhagen) im Umkreis, einer von Netto Marken-Discount nur mit einer
     Netto-Marken-Discount-Filiale), oder
   - sein Händler offen ist („Netto“ ohne Zusatz) und irgendeine Filiale der Kette im Umkreis liegt.
3. **Ohne Standort** (ganz Deutschland) zählen alle Preise beider Händler.
4. „Neueste Beobachtung je Markt“ gilt je Händler (ein neuer Preis von Netto Marken-Discount verdrängt keinen
   von Netto (Stavenhagen)); danach zählt je Kette der günstigste Preis.

Für Ketten ohne `members` ändert sich nichts: Schlüssel ist die Kette.

| Plattform | Märkte im Umkreis | Preis zählt |
|---|---|---|
| Web | Filialen der PLZ-Suche (`StoreInfo.retailer`), Händler über `chainMemberForRetailer` | `nearestChainStore(kette, filialen, händler)` in `getDisplayPrices` (`web/src/comparison.ts`) |
| Android | `nearbyMarketKeys(branches)` als `nearby` im App-Zustand, Händler je Filiale in `Branch.member` (`mobile/src/lib/osm.ts`) | `scopedToNearby` (`mobile/src/lib/pricing.ts`) vor Liste, Basics, Suche, Produktseite, Angeboten |
| iPhone | `NearbyStores.chains(in:)` → `Chains.nearbyKeys(forStores:)` | `Chains.isNearby(retailer:in:)` in `NearbyStores.scoped` und `comparisonPrices(nearby:)` (`ListPlan.make`) |

## Wo die Tabelle gelesen wird

| Plattform | Datei | Wie |
|---|---|---|
| Web | `web/src/chains.ts` | importiert `data/chains.json` direkt |
| Android | `mobile/src/data/stores.ts` | liest die Kopie `mobile/src/data/chains.json` (Metro bündelt nur `mobile/`); `mobile/__tests__/chains.test.ts` prüft, dass die Kopie gleich ist |
| iPhone | `ios/Packages/PreisfuchsKit/Sources/PreisfuchsDomain/Chains.swift` | Swift-Tabelle; `ChainTableTests` liest `data/chains.json` und vergleicht, `web/src/chains.test.ts` ebenfalls |

Gemeinsame Erkennungsfälle: [`data/fixtures/chain-cases.json`](../data/fixtures/chain-cases.json), geprüft in
`web/src/chains.test.ts`, `mobile/__tests__/chains.test.ts` und `ChainTableTests.swift`.

## Eine Kette ändern oder ergänzen

1. `data/chains.json` ändern (Wortfolgen in Vergleichsschreibweise; einen weiteren Händler einer Kette als
   Eintrag in `members`).
2. `cp data/chains.json mobile/src/data/chains.json`
3. `Chains.swift` gleich ändern (gleiches Format je Eintrag, der Web-Test liest die Datei).
4. Fälle in `data/fixtures/chain-cases.json` ergänzen.
5. Alle drei Testläufe starten (Web, Android, iOS checks). Die Web-Prüfung in GitHub startet nur bei
   Änderungen unter `web/`, iOS und Android nur von Hand.

## Noch nicht an der Tabelle

- Backend: `backend/jobs/osm_stores_agent.py` (`RETAILERS`) ordnet OSM-Filialen weiter mit eigener Liste zu,
  je Händler (`netto_md`, `netto_dansk`); dort gilt eine Marke „Netto“ ohne Wikidata als Netto Marken-Discount.
  Die Apps lesen den Händler einer Filiale aus `retailers` (Name), brauchen also keine weitere Spalte.
- Web: `retailerAliases` in `web/src/productCatalog.ts` entfernt nur Händlernamen aus Produktnamen
  („Milch von Aldi“ → „Milch“); eine Kette ordnet es nicht zu. Seit 09.12.2026 nimmt der Overpass-Ersatz für
  Filialen die Tabelle (`retailerNameForOsmTags`), „Aldi“ allein wird dort nicht mehr zu Aldi Süd.
- Kassenbon: eigene Zuordnung `retailerId` → Kette in `web/src/receipts.ts`, `mobile/src/lib/receipts.ts`,
  `Receipt.swift` (Kassenbon-Vertrag `docs/KASSENBON.md`). Seit 09.12.2026 zeigen alle drei Apps einen Eintrag
  „Netto“; gesendet wird aber immer die Firma (`netto_md` / `netto_dansk`), nie `netto`. `receipt_lines.py`
  lässt „Netto“ allein offen; dann fragt die App „Welcher Netto?“ (Abschnitt „Netto: welche Firma?“ dort).
