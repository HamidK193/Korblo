# Preisalarme

Stand: 09.12.2026. Server: Migration `supabase/migrations/20261209230000_price_alerts.sql`, Test
`supabase/tests/price_alerts.test.sql`. Job: `backend/jobs/price_alerts_job.py`, Workflow
„Price alerts“ (`.github/workflows/price-alerts.yml`, täglich 07:45 UTC). Plan:
`docs/MONETARISIERUNG.md`, `docs/START_LISTE.md`.

## Was Nutzer sehen

- Am Produkt (Katalogartikel und Basics) gibt es „Preisalarm“. Angemeldet nötig.
- Ohne Wunschpreis: Korblo meldet sich, sobald irgendwo ein Preis **unter dem heutigen Bestpreis**
  beobachtet wird. Mit Wunschpreis: sobald ein Preis **höchstens so hoch** ist.
- Unter „Alarme“ stehen alle Alarme mit heutigem Bestpreis, Wunschpreis und, wenn es passt, dem
  Treffer (Preis, Markt, Datum der Beobachtung). Neue Treffer sind markiert, bis man sie ansieht.
- Kostenlos 3 Alarme, mit Plus unbegrenzt. Endet Plus, bleiben alle gespeichert; geprüft werden
  dann nur die 3 ältesten, die anderen sind „pausiert“.
- Preise sind Beobachtungen mit Datum, keine Live-Preise (auch in Nachrichten).

Website (`web/`): Knopf „Preisalarm“ im Produktblatt, Liste unter Profil → „Alarme“ (`#alarme`),
Datenzugriff in `web/src/priceAlerts.ts`. Treffer gibt es dort ohne Mitteilungen.

## Vergleichspreis

- **Katalogartikel** (`item_id` = article_id als Text): niedrigster aktueller Packungspreis.
- **Basics** (`item_id` = Typ-ID, z. B. `butter_250`): niedrigster Preis je Bezugsmenge
  (`public_basic_prices.comparable_price`), also über alle Marken und Größen dieses Typs.
- Gezählt werden öffentliche, aktuelle Preise in ganz Deutschland, **ohne** App-Pflicht und
  personalisierte Coupons. Regionale Alarme (nur im eigenen Umkreis) gibt es noch nicht.

## Vertrag für die Apps

| Aktion | Aufruf |
|---|---|
| Alarme laden | `rpc('my_price_alerts')` → `id, item_id, item_name, max_price, baseline_price, created_at, best_price, best_retailer, best_observed_at, match_price, match_retailer, match_observed_at, matched_at, unread, paused` |
| Alarm anlegen | `insert into price_alerts (item_id, item_name, max_price?)` (nur diese Spalten). `item_id` wie in Listen (`shared_list_items.product_id`). |
| Wunschpreis ändern | `update price_alerts set max_price = … where id = …` (null = „unter heutigem Bestpreis“) |
| Gelesen markieren | `update price_alerts set seen_at = now() where id in (…)` beim Öffnen von „Alarme“ |
| Löschen | `delete from price_alerts where id = …` |
| Gibt es schon einen Alarm? | in `my_price_alerts()` nach `item_id` suchen (ein Alarm je Artikel und Konto) |
| Push-Gerät anmelden (vorbereitet) | `rpc('register_push_token', { p_token, p_platform: 'expo' \| 'apns' \| 'fcm' })`; abmelden: `delete from push_tokens where token = …` |

Fehler:

| Meldung | Text in der App |
|---|---|
| `plus_required` | „Kostenlos sind 3 Preisalarme. Mit Korblo Plus unbegrenzt.“ + Link zur Plus-Seite |
| `no_price` | „Für diesen Artikel gibt es noch keinen Preis. Gib einen Wunschpreis an.“ |
| `duplicate key` (unique) | „Für diesen Artikel hast du schon einen Alarm.“ |
| `not authenticated` | „Bitte melde dich an, um Preisalarme zu nutzen.“ |

Anzeige-Regeln (AGENTS.md): Datum der Beobachtung klein am Preis (`03.12.26`), keine Quelle am
Preis, keine Live-Versprechen. Basics-Preise als „ab 1,59 € je 250 g“ (Bezugsmenge des Typs).

## iPhone: Gerätealarm und Konto

- Abgemeldet (und im Demo-Modus) gilt der bisherige Gerätealarm (`PriceAlarmStore`, Zielpreis, nur geladene
  Artikel, lokale Mitteilung bei geöffneter App), mit Hinweis auf die Anmeldung.
- Angemeldet ist der Server maßgeblich: derselbe Abschnitt „Preisalarm“ zeigt den Alarm im Konto, Badges
  zeigen Server-Treffer, die Prüfung der Gerätealarme ruht.
- Nach der Anmeldung werden Gerätealarme einmal je Konto hochgeladen (`item_id` = Produkt-ID, Name mit Größe,
  `max_price` = Zielpreis). Gibt es den Artikel schon im Konto, gilt der Server-Alarm. Fehler werden
  übersprungen; bei `plus_required` bleibt der Rest nur auf dem Gerät. Gerätealarme bleiben für die Zeit
  ohne Anmeldung gespeichert.
- Neue Server-Treffer (`unread`) zeigt die App als lokale Mitteilung über denselben Weg wie Gerätealarme,
  einmal je Treffer und nur mit Erlaubnis. Sobald echter Push läuft, diese lokale Meldung abschalten.

## Push (vorbereitet)

- Tabelle `push_tokens` und `register_push_token` sind da. Der Job verschickt erst, wenn die
  Repository-Variable `KORBLO_PUSH_ENABLED` = `1` ist.
- **Android (Expo):** `expo-notifications`, Token mit `getExpoPushTokenAsync`, Plattform `expo`.
  Versand über den Expo-Push-Dienst; vorher FCM-Zugangsdaten in EAS hinterlegen.
- **iPhone (SwiftUI):** APNs-Gerätetoken, Plattform `apns`. Braucht das Apple-Developer-Konto
  (Push-Fähigkeit, APNs-Schlüssel .p8 als Secret). Der Versand über APNs ist noch nicht gebaut.
  Die App ist vorbereitet (`ios/Preisfuchs/App/PushRegistration.swift`): Nach dem ersten Alarm fragt sie
  nach Mitteilungen und sendet den Token. Offen: `aps-environment` in `ios/project.yml`
  (Entitlement) und der APNs-Schlüssel; bis dahin liefert iOS keinen Token.
- Nachricht: „Preisalarm: Butter 250 g – Jetzt ab 1,59 € bei Lidl. Preise sind Beobachtungen,
  keine Garantie.“ Gesendet wird nur beim ersten bzw. einem günstigeren Treffer.
- Die Erlaubnis für Mitteilungen fragt die App erst, wenn jemand den ersten Alarm anlegt, nie beim
  Start.

## Android (Expo, `mobile/`)

- Angemeldet ist das Konto führend: `src/lib/price-alerts.ts` (Zugriff, Texte, Fehler),
  `src/state/price-alerts-state.tsx` (Laden, Anlegen, Inbox), Blatt `src/app/preisalarm/[id].tsx`,
  Seite „Preisalarme“ `src/app/alarme.tsx` (Profil, Markierung für neue Treffer).
- Abgemeldet (oder Demo-Artikel ohne Server-Preis) gilt der bisherige lokale Alarm
  (`src/components/local-alarm-sheet.tsx`, Prüfung und Mitteilung auf dem Handy) mit Hinweis aufs Konto.
- Nach der Anmeldung werden lokale Alarme einmal ins Konto übernommen (Wunschpreis = `max_price`,
  Märkte entfallen) und lokal gelöscht; bei `plus_required` bleiben die übrigen lokal.
- Neue ungelesene Treffer aus dem Konto stehen unter „Mitteilungen“ und kommen als lokale Mitteilung
  (gleiche Regeln: Einstellung, Nachtruhe, Erlaubnis; Tippen öffnet „Preisalarme“).
- Push: `src/lib/push.ts` meldet nach dem ersten Alarm den Expo-Token an. Ohne EAS-`projectId`, in Expo Go
  oder ohne FCM-Zugangsdaten passiert nichts. Offen: `extra.eas.projectId`, `google-services.json`/FCM in EAS,
  `enableRemoteNotifications` im Plugin von `expo-notifications`. Sobald Push läuft, lokale Mitteilung für
  Konto-Treffer abschalten, sonst kommt sie doppelt.
