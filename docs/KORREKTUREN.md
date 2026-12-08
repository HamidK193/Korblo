# Korrektur melden / Vorschlag senden

Stand 08.12.2026. Migration `20261208220000_offer_end_and_product_feedback` ist live.
Nutzer melden an jedem Produkt einen Fehler oder schicken einen Vorschlag, **optional mit Foto**
(empfohlen: Foto vom Produkt oder Preisschild als Beleg). Meldungen sind ungeprüft, bis der
Betreiber sie prüft; sie ändern nie direkt etwas, was andere sehen.

## Arten (`kind`)

| kind | Text in der App | Zusatzfeld |
|---|---|---|
| `price` | Preis stimmt nicht | `suggested_price` (richtiger Preis) |
| `offer_ended` | Angebot ist vorbei | – (nur an einem Angebotspreis) |
| `offer_end_date` | Angebot gilt bis … | `suggested_date` (Pflicht, nur an einem Angebotspreis) |
| `name` | Name oder Marke falsch | `suggested_text` |
| `package` | Packungsgröße falsch | `suggested_text` (z. B. „500 g“) |
| `image` | Bild passt nicht | – |
| `category` | Falsche Kategorie | `suggested_text` |
| `other` | Vorschlag oder Sonstiges | – |

Alle Arten außer `offer_ended`/`offer_end_date` brauchen mindestens eins von: Nachricht,
Vorschlag, Preis oder Foto.

## Ablauf

1. Nutzer ist angemeldet (nicht anonym). Ohne Anmeldung zeigt die App den Login.
2. Optional Foto: Upload mit der Nutzer-Session in den privaten Bucket `feedback-photos`, Pfad
   `<auth.uid()>/<uuid>.<jpg|png|webp>`, höchstens 3 MB, `upsert: false`. Gleiche Regeln wie bei
   „Preis melden“ (`docs/PREIS_MELDEN.md`), nur anderer Bucket.
3. RPC `POST {SUPABASE_URL}/rest/v1/rpc/send_product_feedback` mit `apikey: <anon key>` und
   `Authorization: Bearer <access_token>`:

```json
{ "p_kind": "price", "p_product_ref": "<ID des Produkts in der App>", "p_product_name": "Butter 250 g",
  "p_article_id": "<uuid oder null>", "p_observation_id": "<uuid der Preisbeobachtung oder null>",
  "p_gtin": "4001234567890", "p_retailer_name": "Lidl", "p_message": "max. 1000 Zeichen",
  "p_suggested_text": "max. 200", "p_suggested_price": 1.79, "p_suggested_date": "2026-12-12",
  "p_photo_path": "<uid>/<uuid>.jpg" }
```

Pflicht: `p_kind`, `p_product_ref`, `p_product_name` (je 1–200 Zeichen). Leere Felder weglassen.
`p_suggested_date` liegt höchstens 30 Tage zurück und 120 Tage voraus. `p_observation_id` ist die
`id` der Preiszeile aus `current_price_observations` (bei „Angebot ist vorbei“ wichtig, damit der
Betreiber das Angebot mit einem Klick beenden kann).

## Antworten

| HTTP | Body | Text in der App |
|---|---|---|
| 200 | `[{"id", "status": "open", "created_at"}]` | „Danke! Wir prüfen deine Meldung.“ |
| 400 | `message: "invalid_field:<feld>"` | Feld prüfen |
| 400 | `message: "photo_missing"` | Foto-Upload fehlgeschlagen, erneut versuchen |
| 400 | `message: "duplicate"` | Gleiche Meldung in der letzten Stunde schon gesendet |
| 400 | `message: "rate_limited"` | Zu viele Meldungen (5/Minute, 30/Tag), später erneut |
| 400 | `message: "login_required"` / HTTP 401 | Bitte anmelden |

Eigene Meldungen lesen: `GET /rest/v1/product_feedback?select=id,kind,product_name,status,created_at`
mit Nutzer-Session (nur eigene Zeilen; Foto-Pfad, Nutzer-ID und Prüfnotiz sind nicht lesbar).

## Prüfen (Betreiber)

```bash
python backend/jobs/review_feedback.py list
python backend/jobs/review_feedback.py photo <id>          # Belegfoto, Link 10 Minuten gültig
python backend/jobs/review_feedback.py accept <id> --note "Prospekt geprüft"
python backend/jobs/review_feedback.py reject <id> --note "Preis nicht nachvollziehbar"
```

`accept` bei `offer_ended` setzt `valid_until` der Preisbeobachtung auf gestern, bei
`offer_end_date` auf das vorgeschlagene Datum; das Angebot verschwindet dann sofort aus der App.
Alle anderen Arten korrigiert der Betreiber von Hand (z. B. `data/catalog_corrections.json`) und
nimmt die Meldung danach an. Fotos werden 30 Tage nach der Prüfung gelöscht
(`report_photo_cleanup.py`, wöchentlich). Der Wochenbericht zeigt die Zahl offener Meldungen.

## Angebote und Enddatum

- Angebote mit Enddatum (`valid_until`) verschwinden nach diesem Tag automatisch; danach gilt
  wieder der Normalpreis. Angebote mit Startdatum in der Zukunft erscheinen erst ab `valid_from`.
- Angebote **ohne** bekanntes Enddatum (z. B. Fotos eines Aktionspreises in Open Prices) gelten
  höchstens 7 Tage ab Beobachtung (vorher 90 Tage).
- kaufDA: Enddatum und Startdatum kommen je Angebot aus den Seitendaten. Angebote, die ein
  vollständiger Lauf einer Kette nicht mehr findet, werden ausgeblendet (`kaufda_not_listed`).
- Apps zeigen „bis 12.12.“ am Angebot, wenn das Enddatum bekannt ist.
