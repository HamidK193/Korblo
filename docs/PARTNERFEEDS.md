# Partnerfeeds (Online-Shops über Awin)

Stand: 09.12.2026. Code: `backend/jobs/partner_feed_agent.py`, Einstellungen: `data/partner_feeds.json`,
Workflow: `.github/workflows/partner-feeds.yml` (täglich 04:15 UTC), Händler: Migration
`supabase/migrations/20261209200000_online_shop_retailers.sql`, Tests: `backend/jobs/test_partner_feed_agent.py`.

Partnerprogramme von Online-Supermärkten liefern Produktfeeds mit Preis, GTIN/EAN, Bild und Link. Der
Import ist fertig. Für einen neuen Feed braucht es nur einen Eintrag in `data/partner_feeds.json` und ein
GitHub-Secret.

> **Stand 09.12.2026: pausiert.** Korblo vermittelt keine Online-Bestellungen (Betreiberentscheidung).
> Awin-Konto angelegt (Publisher-ID 3182805), weitere Schritte ruhen bis zur Entscheidung in
> `docs/START_LISTE.md` („Was wird aus Awin?“).
> Empfehlung vom 13.12.2026: Online-Shop-Feeds dauerhaft ruhen lassen, das Konto nur für das
> ShopFully-Prospektprogramm behalten (Begründung in `docs/START_LISTE.md`). Die Anleitung unten gilt nur,
> falls der Betreiber sich doch für Möglichkeit B entscheidet.

## Was du tun musst (Betreiber)

1. **Bei Awin als Publisher anmelden** (awin.com → „Publisher werden“), mit der Website `korblo.de`.
   Als Werbefläche gibst du „Preisvergleich / Content“ an und nennst die App.
   - **Kosten:** Awin verlangt bei der Anmeldung eine **Kaution von 1 €**. Sie wird deinem
     Publisher-Konto gutgeschrieben und **auf Antrag** erstattet, sobald du die erste Auszahlungsschwelle
     erreichst. Sie wird nicht automatisch ausgezahlt, und eine Rechnung gibt es dafür nicht. Manche
     Händler verschicken Einladungscodes, mit denen die Kaution entfällt. Quellen: Awin-Hilfe
     [„Why do I have to pay the sign up fee“](https://success.awin.com/articles/en_US/Knowledge/Why-do-I-have-to-pay-the-sign-up-fee)
     und die Awin-AG-Publisher-AGB (August 2025, „Sign-Up-Deposit“). Geprüft am 09.12.2026 über eine
     Websuche; die Awin-Seiten selbst wurden nicht abgerufen. Vor der Anmeldung bitte kurz nachsehen, ob
     das noch gilt.
   - Provisionen sind Einnahmen des Gewerbes (siehe `docs/GEWERBE_ANMELDUNG.md`).
2. **Bei den vier Programmen bewerben** (im Awin-Konto unter „Advertiser“/„Programme“ suchen):
   REWE Lieferservice, Picnic, myTime.de, Flaschenpost. Jedes Programm entscheidet selbst; die Annahme
   kann einige Tage dauern.
3. **Programmbedingungen lesen**, bevor ein Feed eingeschaltet wird (siehe „Rechtliches“ unten). Notiere,
   ob Preisvergleich erlaubt ist und ob Preise/Bilder in einer App gezeigt werden dürfen.
4. **Feed-URL holen:** Im Awin-Konto unter Werkzeuge/Toolbox → „Create-a-Feed“ bzw. „Product Feeds“
   (Bezeichnungen ändern sich manchmal) den Feed des Programms auswählen.
   - Klassischer Feed: Format CSV, gzip erlaubt. Mindestens diese Spalten wählen: `aw_product_id`,
     `product_name`, `ean`, `search_price`, `currency`, `aw_deep_link`, `merchant_deep_link`,
     `merchant_image_url`, `in_stock`, `brand_name`, `merchant_category`, `product_price_old`.
   - „Enhanced Feeds“ (Google-Format, JSON Lines) gehen ebenso: im Eintrag `"format": "jsonl"` setzen.
   - Die **Download-URL kopieren**. Sie enthält deinen API-Schlüssel und gehört **nie** ins Repository,
     in Chats oder Tickets.
5. **GitHub-Secret anlegen:** Repository → Settings → Secrets and variables → Actions → „New repository
   secret“. Der Name steht im Feld `url_env`:

   | Shop | Secret |
   |---|---|
   | REWE Lieferservice | `PARTNER_FEED_REWE_ONLINE_URL` |
   | Picnic | `PARTNER_FEED_PICNIC_URL` |
   | myTime.de | `PARTNER_FEED_MYTIME_URL` |
   | Flaschenpost | `PARTNER_FEED_FLASCHENPOST_URL` |

6. **Einschalten:** In `data/partner_feeds.json` beim Shop `"enabled": true` setzen, committen und pushen.
7. **Probelauf:** GitHub → Actions → „Partner feeds“ → „Run workflow“ mit `dry_run` an. In der
   Zusammenfassung stehen Zeilen, übersprungene Gründe (`bad_gtin`, `out_of_stock`, …) und drei Beispiele.
   Sieht das gut aus, läuft der Import ab dann täglich.
8. Die Migration `20261209200000_online_shop_retailers.sql` muss **vorher** eingespielt sein (Workflow
   „db-migrate“), sonst scheitert das Speichern am Fremdschlüssel `retailer_id`.

**Feed abschalten:** `"enabled": false`. Beim nächsten Lauf bekommen seine Preise `valid_until` = gestern.
Ist es der letzte eingeschaltete Feed, den Workflow einmal von Hand mit `retire_disabled` starten.

## Einstellungen (`data/partner_feeds.json`)

JSON kennt keine Kommentare. Erklärt sieht ein Eintrag so aus:

```jsonc
{
  "id": "picnic",                      // fest; Teil der stabilen Preis-ID
  "shop_name": "Picnic",               // Anzeigename = retailer_name; source wird "Partnerfeed Picnic"
                                       // (nicht umbenennen: source + Artikelnummer ist die Identität)
  "retailer_id": "picnic",             // eigener Händler mit channel 'online', NIE die Kette ('rewe')
  "channel": "online",                 // Pflicht; Partnerfeeds sind immer Online-Shops
  "network": "Awin",                   // erscheint in source_license
  "format": "awin_csv",                // "awin_csv" (Komma/Tab/Pipe, gzip ok) oder "jsonl" (Google-Format)
  "delimiter": "auto",                 // optional: ",", "tab", "|"; Standard erkennt die Kopfzeile
  "url_env": "PARTNER_FEED_PICNIC_URL",// NAME des Secrets, nie die URL
  "enabled": false,                    // läuft erst mit true
  "public": false,                     // zusätzlich muss oben "apps_show_online_shops": true sein
  "create_articles": true,             // unbekannte GTINs als neue Katalogartikel anlegen
  "categories": ["getraenke"],         // optional: nur diese Korblo-Kategorien für NEUE Artikel
  "fields": { "gtin": ["EAN13"] }      // optional: Spaltennamen überschreiben
}
```

Spaltennamen je Format stehen unter `formats.<format>.fields`; die erste nicht leere Spalte gewinnt. Felder:
`id`, `title`, `gtin`, `price`, `sale_price`, `old_price`, `currency`, `link` (Partnerlink), `product_url`
(Produktseite ohne Tracking), `image_link`, `availability`, `brand`, `category`, `size`, `updated`.
`out_of_stock_values` legt fest, welche Werte als „nicht lieferbar“ gelten. `default_categories` ist die
Positivliste für neue Artikel: Lebensmittel, Getränke, Drogerie, Baby. „Sonstiges“ und Tierfutter sind nicht
dabei.

## Was der Import macht

- **Laden:** streamend, mit 15 s Verbindungs- und 120 s Lese-Timeout und einem Zeitbudget für den ganzen Lauf.
  Höchstens 300 MB Download und 2 GB entpackt (`PARTNER_FEED_MAX_MB`, `PARTNER_FEED_MAX_UNPACKED_MB`).
  gzip wird am Inhalt erkannt. Fehler erscheinen nur als Code (`http_403`, `download_ConnectionError`,
  `too_large`). **Die URL steht nie im Bericht oder Log**; ein Test prüft das.
- **Normalisieren:**
  - Preis wie „1.99 EUR“ oder „1,99“; andere Währungen fallen weg.
  - GTIN mit Prüfziffer (`agent_common.is_valid_gtin`); 14 Stellen mit führender 0 werden EAN-13.
  - Nicht Lieferbares fällt weg.
  - Ist `sale_price` kleiner als `price` (bzw. `product_price_old` größer als der Preis), wird die Zeile ein
    Angebot (`offer_type 'sale'`, `regular_price` = alter Preis). Sonst ist sie `'regular'`.
  - Die Preisprüfung (`price_checks.py`) gilt wie bei allen Quellen: Ab 50 % Rabatt fällt der Streichpreis
    weg, und es wird kein Angebot behauptet.
- **Packung:** zuerst aus dem Größenfeld (`unit_pricing_measure`), sonst aus genau einer Mengenangabe im Titel
  (`parse_package`, „cl“ wird zu ml). Mehrere verschiedene Angaben gelten als unklar.
- **Namen:** wie im übrigen Katalog über `clean_product_name` und `family_key`. Die Kategorie kommt aus
  `category_taxonomy.classify`, aus Titel und Feed-Kategorie.
- **Artikel:**
  - Zuerst über die GTIN an einen vorhandenen Katalogartikel hängen (bestätigte zuerst). Dessen Name und
    Packung gelten.
  - Weicht die Packung im Feed ab, bleibt der Preis intern (`package_mismatch`).
  - Unbekannte GTIN: neuer Artikel wie in `off_catalog_agent.py` (Produkt `gtin_<ean>`, gleiche Artikel-ID).
    `verified` nur mit Packung und tracking-freier Produktseite als Beleg, sonst `needs_review`.
  - Vorhandene Produkte und Artikel werden nie überschrieben.
- **Preisbeobachtung**, je Feed-Artikel genau eine mit der stabilen ID
  `stable_id("partner-feed-price", "<feed>:<Artikelnummer>")`. Der tägliche Lauf aktualisiert sie, statt
  Dubletten anzulegen. Gibt es eine GTIN mehrfach im Feed, zählt der günstigste Eintrag.
  - `store_id` null, `location_label` „Online-Shop“, `country_code` DE, `price_basis` pack
  - `observed_at` = Abrufzeit, `confidence` 0.8, `source_license` „Partnerfeed (Awin), nur Anzeige“
  - `source_url` = Produktseite **ohne** Tracking (eigenes Feld oder `ued`-Ziel des Awin-Links, ohne
    `utm_*` und Ähnliches), sonst null
  - Der Partnerlink steht nur in `raw_payload.partner_link`, das für Apps nicht lesbar ist.
- **Ausblenden:** Was ein vollständiger Lauf nicht mehr findet, bekommt `valid_until` = gestern. Taucht der
  Artikel wieder auf, setzt der Upsert `valid_until` zurück auf null. Nichts wird ausgeblendet, wenn der Feed
  kaputt war (> 20 % unlesbare Zeilen) oder auf weniger als die Hälfte der bisher aktiven Artikel
  geschrumpft ist (ab 20 Artikeln).

### Warum `valid_until` = gestern (und keine Ablauffrist)

`current_price_observations` zeigt einen Normalpreis ohne `valid_until` 90 Tage ab `observed_at`, ein Angebot
ohne Enddatum 7 Tage (Migration `20261208220000`).

- Weil jeder Lauf `observed_at` erneuert, bleibt ein gelisteter Online-Preis sichtbar und gilt als
  „heute beobachtet“.
- Verschwindet er aus dem Feed, ist er am nächsten Tag weg.
- Angebote fallen nach Ende der Aktion von selbst auf den Normalpreis zurück, weil der Feed dann den
  Normalpreis liefert.

Ein künstliches `valid_until` (z. B. heute + 3) hätte zwar auch einen ausgefallenen Job schnell abgefangen.
Die Apps zeigen `valid_until` aber als „Gültig bis …“ an. Das wäre für einen Normalpreis falsch. Fällt der Job
länger aus, bleiben die Preise deshalb bis zu 90 Tage stehen (Angebote 7 Tage) und zeigen ihr altes Datum.
Wer das kürzer will, ergänzt `Partnerfeeds` in `data_monitor.SOURCE_LIMITS`.

## Entscheidungen

### Eigene Händler statt der Kette

Online-Preise sind keine Marktpreise: Bei REWE Lieferservice kann ein Artikel anders kosten als im REWE-Markt
um die Ecke. Die Apps erkennen die Kette am Händlernamen (`data/chains.json`, Wortfolge `rewe`) und
vergleichen Märkte im Umkreis. Preise mit `store_id` null (wie kaufDA) gelten dort als kettenweit.

Würde ein Online-Preis an `retailer_id 'rewe'` hängen, stünde er in der App als REWE-Marktpreis. Deshalb gilt:

- Eigene Zeilen in `retailers`: `rewe_online`, `picnic`, `mytime`, `flaschenpost`. Die neue Spalte `channel`
  (`'store'` | `'online'`) steht bei ihnen auf `online`, dazu `website` ohne Tracking.
- **Vorerst nicht öffentlich:** `is_public` ist nur true, wenn der Feed `"public": true` hat **und**
  `"apps_show_online_shops": true` gesetzt ist. Beides steht auf false. Die Zeilen tragen dann den Grund
  `online_shop_not_public`.
- Das ist doppelt abgesichert, weil „REWE Lieferservice“ in den heutigen Apps als Kette „Rewe“ erkannt würde.
  Picnic und Flaschenpost liefern nur in bestimmten Städten, ein „kettenweiter“ Preis wäre also für die
  meisten Nutzer falsch.

### `create_articles` (Standard: true)

- **true:**
  - Mehr Abdeckung: Artikel, die es nur online gibt oder die Open Food Facts nicht kennt, kommen in den
    Katalog (als `verified` nur mit Packung).
  - Preis: Der Katalog wächst um Online-Sortimente. Titel aus Feeds sind teils werblich und werden nur so
    gut bereinigt, wie `clean_product_name` es kann.
  - Nicht-Lebensmittel werden über die Kategorie-Positivliste ausgefiltert. Was nur „Sonstiges“ ergibt,
    fällt dabei weg, auch echte Lebensmittel mit unklarem Namen.
- **false:**
  - Nur Preise für GTINs, die schon im Katalog stehen. Saubere Namen und Bilder, aber weniger Treffer.
  - Sinnvoll für Shops mit breitem Non-Food-Sortiment oder schwachen Titeln.

## Was die Apps später brauchen (bevor `apps_show_online_shops` true wird)

1. **Datenbank:** `current_price_observations` um `retailers.channel` erweitern (Spalte hinten anhängen,
   z. B. `retailer_channel`). Alternativ in `price_observations` eine eigene Spalte. Die View wurde hier
   bewusst nicht angefasst, weil andere Migrationen sie parallel ersetzen.
2. **Kettenerkennung:** Zeilen mit `channel = 'online'` nie über `data/chains.json` einer Kette zuordnen
   (sonst wird „REWE Lieferservice“ zu Rewe). Web `chains.ts`, Android `stores.ts`, iPhone `Chains.swift`.
3. **Getrennte Darstellung:**
   - Online-Preise nicht in Marktvergleich, Einkaufsplan, Umkreis-Filter und „günstigster Markt“ mischen.
   - Eigener Abschnitt „Online bestellen“ auf der Produktseite, mit Shopname, Preis, Datum und Hinweis
     „zzgl. Liefergebühr, Mindestbestellwert“.
4. **Liefergebiet:** Picnic und Flaschenpost liefern regional. Ohne Liefergebiet-Daten nur mit dem Hinweis
   „Lieferung nicht überall verfügbar“ zeigen, oder pro Shop eine PLZ-Liste pflegen.
5. **Partnerlink:**
   - Den Link aus `raw_payload.partner_link` über eine eigene View oder RPC freigeben (heute nicht lesbar).
   - Die Schaltfläche heißt sichtbar „Partnerlink“, wie in `docs/MONETARISIERUNG.md`.
   - Die Sortierung bleibt rein nach Preis. Klicks werden ohne Personenbezug gezählt.
6. **Seite „Datenquellen“:** Eintrag „Partnerfeeds (Awin): Preise der Online-Shops aus deren Produktfeeds,
   Stand = Abrufdatum“.

## Rechtliches

- **Programmbedingungen:** Feed-Bedingungen erlauben meist die Nutzung für Preisvergleich und
  Produktdarstellung, um Käufe über den Partnerlink zu vermitteln. Jedes Programm hat eigene Regeln, etwa
  zu Bildern, Markennamen, Gutscheinen und App-Nutzung. **Vor dem Einschalten je Programm lesen** und hier
  notieren. Daten aus einem Programm, das beendet wird, müssen meist gelöscht werden: Feed abschalten
  (siehe oben) und die Zeilen bei Bedarf löschen.
- **Kennzeichnung:**
  - Jeder Link mit Provision heißt sichtbar „Partnerlink“.
  - Die Preis-Rangliste ist nie käuflich (AGENTS.md, `docs/MONETARISIERUNG.md`).
  - In der Datenschutzerklärung steht, dass beim Klick Awin bzw. der Shop Cookies setzt.
- **Online ≠ Markt:** Online-Preise nie als Filial- oder Marktpreis zeigen. Liefergebühr und Mindestbestellwert
  sind nicht enthalten.
- **Keine Live-Garantie:** Preise sind Beobachtungen zum Abrufzeitpunkt. Das Datum steht am Preis (AGENTS.md).
- **Bilder:** Feed-Bilder (`raw_payload.image_link`) sind nur intern gespeichert. Ob sie gezeigt werden dürfen,
  regeln die Programmbedingungen.
