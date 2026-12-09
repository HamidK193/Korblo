# Datenschutz und Datenflüsse im MVP

## Grundsatz

Korblo benötigt für Preisvergleich und Liste kein Nutzerkonto (ein Konto ist optional,
nur für Sync und gemeinsame Listen) und keine Händler-Zugangsdaten. Es gibt keine Analyse-, Werbe- oder Tracking-SDKs.
Das reduziert die Menge personenbezogener Daten, ersetzt aber keine
Datenschutzerklärung vor einer öffentlichen Veröffentlichung.

## Datenflüsse der Web-App

| Daten | Ziel | Zweck | Speicherung |
| --- | --- | --- | --- |
| Produktkatalog und Preisbeobachtungen | Supabase | Katalog und Vergleich laden | Datenbank; Browser-Cache des Clients |
| Postleitzahl | OpenStreetMap/Nominatim | Mittelpunkt des Suchgebiets bestimmen | nach Regeln des externen Dienstes; Lookup bis zu 7 Tage lokal gecacht |
| Koordinaten und Radius | Overpass API | nahe Supermärkte und Öffnungszeiten laden | nach Regeln des externen Dienstes |
| Produktnamen (nur bei Entwicklungs-Opt-in) | Open Food Facts | höchstens 4 fehlende Packshots pro Ladevorgang suchen | nach Regeln des externen Dienstes |
| Produktbilder | jeweiliger Bildhost | Produktdarstellung | Browser-Cache; Host sieht technisch u. a. IP/Request |
| Liste mit Produkt-IDs und Mengen | `localStorage` | Liste auf dem Gerät behalten | nur im Browserprofil |
| Produkt-IDs, Mengen und Rabattoptionen | geteilter URL-Parameter | Liste ohne Konto teilen | Link bei Sender, Empfänger und ggf. Messenger |

Die PLZ-Abfrage startet 1,1 Sekunden nach der letzten Eingabe einer vollständigen
5-stelligen PLZ. Standortergebnisse werden bis zu 7 Tage im Browser gespeichert, um
die öffentliche Geocoding-Infrastruktur zu schonen.
Sie sollte vor einem öffentlichen Release zusätzlich mit einer kurzen
Erklärung direkt am Feld und einer dokumentierten Datenschutzerklärung
versehen werden.

Die freie Open-Food-Facts-Bildsuche ist standardmäßig deaktiviert. Kuratierte
Bildadressen und lokale Kategorie-Fallbacks benötigen keine Übermittlung des
Suchbegriffs. Für Entwicklung kann sie mit `VITE_ENABLE_OFF_IMAGE_SEARCH=true`
aktiviert werden; pro Ladevorgang sind höchstens 4 Suchen zulässig.

## Geteilte Listen

**Link-Format (Betreiberentscheidung 09.12.2026, gilt für Web, Android und iPhone):**
`https://korblo.de/app/?cart=<id>:<menge>,<id>:<menge>` – das bisherige Web-Format
(`buildCartShareUrl`/`decodeCart` in `web/src/cartShare.ts`). Der Link ist in jedem Messenger klickbar
und öffnet die Web-App, die die Liste übernimmt. IDs sind URL-kodiert, `:` und `,` dürfen als `%3A` und
`%2C` kommen (so erzeugt sie das Web); Menge 1–99, höchstens 50 Artikel. Optional `&app=1`
(App-Rabatte einbeziehen) und `&personalized=1` (persönliche Coupons). Android und iPhone teilen
denselben Link, das iPhone über einen eigenen Teilen-Knopf. Wo eine App Links selbst öffnet, liest sie
ihr altes Format (Android: `korblo://liste?n=<Name>&e=<Emoji>&a=<id*menge,…>`) und dieses. Eine eigene
Kurzlink-Seite `korblo.de/l/<code>` gibt es nicht.

Der Teilen-Link enthält keine Namen, E-Mail-Adressen, Standortdaten oder
Preise, aber Produkt-IDs, Mengen und gewählte Rabattoptionen können
Einkaufsgewohnheiten erkennen lassen. Jede Person mit dem Link kann den
Liste lesen. Links besitzen im
MVP kein Ablaufdatum und keine Zugriffskontrolle; sensible Listen sollten nicht
öffentlich gepostet werden.

## Listen im Konto (App und Website)

Ohne Anmeldung bleiben Listen nur auf dem Gerät bzw. im Browser. Wer sich per
E-Mail-Code anmeldet, bekommt einen persönlichen Haushalt (`households.kind =
'privat'`, „Meine Listen“, nur der Nutzer selbst ist Mitglied); seine eigenen
Listen liegen dort als `shared_lists` mit ihren `shared_list_items` und sind in
App und Website gleich. Listen in anderen Haushalten sind Gruppenlisten mit
Familie oder Freunden; wird eine eigene Liste geteilt, wechselt nur ihre
`household_id` in die Gruppe. Beim ersten Anmelden lädt die App die Listen des
Geräts hoch und führt gleichnamige Listen zusammen (größere Menge, abgehakt
bleibt abgehakt); beim Abmelden bleibt eine Kopie auf dem Gerät. In `shared_list_items.product_id` steht für Katalogartikel die
`article_id` (UUID), für Standardprodukte die Produkttyp-ID (z. B. `milk_15`),
sonst die ID, die die App heute verwendet (Migration
`20261208150000_personal_lists.sql`).

## Supabase-Schutz

- Browser verwenden ausschließlich den öffentlichen anon Key.
- Browserrollen besitzen nur Leserechte auf ausdrücklich freigegebene Spalten.
- `raw_payload` und `update_runs` sind nicht öffentlich lesbar.
- Der Service-Role-Key bleibt ausschließlich in Backend-Prozessen und GitHub
  Secrets.
- Es werden im MVP keine Händlerkonten oder Coupon-IDs gespeichert.

## Vor App-Store-/Produktivstart

- Externe Bildhosts durch lizenzgeprüfte, selbst gehostete Assets oder einen
  kontrollierten Proxy ersetzen.
- Auftragsverarbeitung, Hostingregion, Löschfristen und Datenschutzhinweise für
  Supabase und weitere Dienste prüfen.
- Nominatim-/Overpass-Nutzungsrichtlinien, Caching und eigene Instanz bzw.
  geeigneten Provider für Produktionslast klären.
- App-Privacy-Angaben in App Store Connect und eine öffentlich erreichbare
  Datenschutzerklärung erstellen.
- Entscheiden, ob geteilte Links Ablauf, Widerruf oder serverseitige
  Zugriffskontrolle benötigen.
