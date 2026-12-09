# Korblo-Ketten

Stand: 09.12.2026. Quelle der Wahrheit: [`data/chains.json`](../data/chains.json) (Version 1).
Web, Android und iPhone erkennen Ketten nach derselben Tabelle und denselben Regeln.

## Aufbau der Tabelle

Je Kette ein Eintrag:

| Feld | Bedeutung |
|---|---|
| `id` | Kennung in den Apps. Für die Standardketten historisch: `aldi` ist **Aldi Süd**, `netto` ist **Netto Marken-Discount** (gespeicherte Marktwahl, Logos und Märkte hängen daran). Sonst gleich `retailerId`. |
| `name` | Anzeigename („Netto“, „Aldi Süd“). |
| `retailerId`, `retailerName` | Kennung und Name in der Supabase-Tabelle `retailers` (so heißen die Händler in den Preisbeobachtungen). |
| `standard` | `true`: Standardkette im Preisvergleich (Liste, Marktvergleich, Basics, Umkreis). |
| `aliases` | Wortfolgen, an denen ein Händlername erkannt wird, in Vergleichsschreibweise (siehe unten). |
| `wholeNameOnly` | `true`: nur der ganze Name zählt („Müller“ ja, „Feinkost Müller“ nein). Für Namen, die auch Familiennamen oder Wörter sind (Müller, basic). |
| `wikidata` | OpenStreetMap `brand:wikidata` der Kette (für Filialen aus OpenStreetMap). |

Die Reihenfolge der Standardketten ist die Reihenfolge in den Apps und entscheidet bei Gleichstand
im Einkaufsplan (docs/LISTE_PLAN.md): Lidl, Aldi Nord, Aldi Süd, Rewe, Edeka, Kaufland, Penny, Netto, Norma.

## Erkennung eines Händlernamens

1. **Vergleichsschreibweise:** klein, ä→ae, ö→oe, ü→ue, ß→ss, Akzente weg, alles außer a–z und 0–9
   wird zu einem Leerzeichen („Netto Marken-Discount“ → `netto marken discount`, „ALDI SÜD“ → `aldi sued`).
   Gleiche Regel wie `normalize` in `backend/jobs/osm_stores_agent.py`.
2. **Ganze Wörter:** Eine Wortfolge aus `aliases` zählt nur als ganze Wörter („Normal Markt“ ist nicht Norma,
   „Rewe Center“ ist nicht „E center“).
3. **Längste Wortfolge gewinnt** (`netto stavenhagen` vor `netto …`); bei gleicher Länge die Kette weiter vorn.
4. Erkennt der Name eine **andere bekannte Kette** (dm, Rossmann, Netto (Stavenhagen) …), ist er keine
   Standardkette und bleibt im Preisvergleich außen vor.

### „Aldi“ und „Netto“ ohne Zusatz

**Regel:** „Aldi“ oder „Netto“ allein gehört zu **keiner** Kette. Ohne Zusatz ist offen, welche Kette gemeint
ist, und die Preise unterscheiden sich:

- Aldi Nord und Aldi Süd sind zwei Firmen mit eigenen Preisen und etwa gleich vielen Filialen
  (2.219 bzw. 2.007 aktive Filialen in `stores`, 09.12.2026). „Aldi“ wird deshalb nie still zu Aldi Süd.
- Netto Marken-Discount und Netto mit dem Hunde-Logo (Sitz Stavenhagen) sind in den Daten zwei Händler mit
  eigenen Preisen und Filialen. Erkannt werden nur „Netto Marken-Discount“ / „Netto MD“ bzw. „Netto (Stavenhagen)“ / „Netto ApS“.
  Die Kassenbon-Erkennung (`receipt_lines.py`) behandelt „Netto“ allein ebenso als offen.

In den echten Daten kommt keiner der beiden offenen Namen vor: Preisbeobachtungen tragen den Namen aus
`retailers` (Stand 09.12.2026 in `current_price_observations`: Netto Marken-Discount 257, Rewe 198,
Netto (Stavenhagen) 120, Edeka 119, Lidl 104, Kaufland 36, Penny 26, dm 24 + dm-drogerie markt 7, Norma 10,
Aldi Nord 7, Aldi Süd 3, dazu einzelne andere Händler; in `public_basic_prices` dieselben Ketten).
Offene Namen können aus Nutzermeldungen oder Open-Food-Facts-Angaben stammen.

### Filialen aus OpenStreetMap

Zuerst `brand:wikidata` (siehe `wikidata`), dann `brand`, `name`, `operator` nach der Regel oben
(`chainForOsmTags` in `mobile/src/data/stores.ts`, wie `detect_retailer` im Backend).

## Netto (Stavenhagen) und andere Händler

Netto (Stavenhagen) steht in der Tabelle, ist aber **keine Standardkette**: Die Apps haben dafür kein Logo
und keine Marktwahl. Früher legte die iPhone-App beide Netto-Ketten zusammen, Web und Android ließen
Netto (Stavenhagen) weg. Jetzt sind sie überall getrennt, und Netto (Stavenhagen) zählt (wie dm, Rossmann,
Globus …) nicht im Preisvergleich. Soll sie Standardkette werden: `standard: true` setzen, Logo in allen drei
Apps ergänzen, `ChainId`/`StoreId` erweitern (offene Betreiberentscheidung).

## Wo die Tabelle gelesen wird

| Plattform | Datei | Wie |
|---|---|---|
| Web | `web/src/chains.ts` | importiert `data/chains.json` direkt |
| Android | `mobile/src/data/stores.ts` | liest die Kopie `mobile/src/data/chains.json` (Metro bündelt nur `mobile/`); `mobile/__tests__/chains.test.ts` prüft, dass die Kopie gleich ist |
| iPhone | `ios/Packages/PreisfuchsKit/Sources/PreisfuchsDomain/Chains.swift` | Swift-Tabelle; `ChainTableTests` liest `data/chains.json` und vergleicht, `web/src/chains.test.ts` ebenfalls |

Gemeinsame Erkennungsfälle: [`data/fixtures/chain-cases.json`](../data/fixtures/chain-cases.json), geprüft in
`web/src/chains.test.ts`, `mobile/__tests__/chains.test.ts` und `ChainTableTests.swift`.

## Eine Kette ändern oder ergänzen

1. `data/chains.json` ändern (Wortfolgen in Vergleichsschreibweise).
2. `cp data/chains.json mobile/src/data/chains.json`
3. `Chains.swift` gleich ändern (gleiches Format je Eintrag, der Web-Test liest die Datei).
4. Fälle in `data/fixtures/chain-cases.json` ergänzen.
5. Alle drei Testläufe starten (Web, Android, iOS checks). Die Web-Prüfung in GitHub startet nur bei
   Änderungen unter `web/`, iOS und Android nur von Hand.

## Noch nicht an der Tabelle

- Backend: `backend/jobs/osm_stores_agent.py` (`RETAILERS`) ordnet OSM-Filialen weiter mit eigener Liste zu;
  dort gilt eine Marke „Netto“ ohne Wikidata als Netto Marken-Discount.
- Web: `retailerAliases` in `web/src/productCatalog.ts` (Produktnamen bereinigen, Overpass-Ersatz für Filialen)
  zählt „aldi“ allein zu Aldi Süd.
- Kassenbon: eigene Zuordnung `retailerId` → Kette in `web/src/receipts.ts`, `mobile/src/lib/receipts.ts`,
  `Receipt.swift` (Kassenbon-Vertrag `docs/KASSENBON.md`).
