# Plus-Abgleich mit RevenueCat

## Vertrag für Apps

RevenueCat erst für das angemeldete Korblo-Konto konfigurieren. Die App User ID
ist die kanonische kleingeschriebene Supabase-UUID. Kauf und Wiederherstellung
laufen unter dieser ID. Das RevenueCat-Entitlement heißt `plus`. Für die
Kontozuordnung in RevenueCat **Keep with original App User ID** verwenden.
Der Support kann beim Wiederfinden des ursprünglichen Korblo-Kontos helfen.

Nach Kauf oder Wiederherstellung ruft die App `POST /functions/v1/plus-refresh`
mit Supabase-Session-JWT als `Authorization: Bearer …` und dem normalen
Supabase-Projektschlüssel als `apikey` auf. Ein leerer JSON-Body reicht. Die
Antwort entspricht `my_plus()` und enthält `active`, `source` und `until`.
Nur `source: "abo"` bestätigt ein Produktionsabo. Das umfasst auch eine vom
Store bestätigte kostenlose Probe. Die Quellen `freigabe` und `testphase`
behalten ihre bisherige Bedeutung. Ein `503` oder ein Abgleich,
bei dem der Store noch nicht bestätigt ist, kann später wiederholt werden.
Innerhalb von zehn Sekunden gibt ein Wiederholungsaufruf den letzten lokalen
Status zurück. Kein regelmäßiges Polling im Hintergrund.

Ein Store-Kauf kann auf der Geräteseite bereits abgeschlossen sein, wenn der
Serverstatus noch aussteht. In diesem Fall den Status prüfen und den Nutzer
bei Bedarf wiederherstellen lassen. Die App prüft die angemeldete Konto-ID nach
jedem asynchronen Kauf-, Wiederherstellungs- und Statusvorgang erneut.

## Konfiguration

Die SQL-Migration stellt die bestehenden Plus-Quellen und die Berechtigungen
für Gruppen und Preisalarme weiterhin bereit. Die beiden Edge Functions
werden separat bereitgestellt. Sie lesen die von Supabase bereitgestellten
Variablen `SUPABASE_URL`, `SUPABASE_ANON_KEY` und `SUPABASE_SERVICE_ROLE_KEY`.

| Zusätzliches Supabase-Secret | Inhalt |
|---|---|
| `REVENUECAT_PROJECT_ID` | ID des Korblo-Projekts in RevenueCat |
| `REVENUECAT_V2_SECRET_KEY` | v2-Schlüssel mit `customer_information:subscriptions:read` |
| `REVENUECAT_WEBHOOK_TOKEN` | Eigenes zufälliges Geheimnis für den Webhook |

In RevenueCat den Webhook auf `/functions/v1/plus-revenuecat-webhook` richten,
auf Produktion filtern und als Authorization-Header `Bearer ` gefolgt vom
Webhook-Token eintragen. Schlüssel gehören in die Secret-Verwaltung. Ein
Store-Abo wird erst nach Rückfrage bei RevenueCat gespeichert. Der Server
prüft Quelle, aktuelle Berechtigung und beide Konto-IDs der Subscription.
Die Datenbank speichert Konto-ID, bestätigtes Ablaufdatum und Angaben zur
Koordination paralleler Abgleiche. Transaktionsnummern und Webhook-Nutzlasten
werden verworfen. Bei vorübergehender Störung gilt das letzte bekannte
Ablaufdatum. Ein erfolgreicher Abgleich ohne aktives Store-Abo entfernt die
gespeicherte Berechtigung. Der Webhook liefert bei einer Störung eine
Fehlerantwort für RevenueCats Wiederholungsversuch.

### Kaufanzeige einschalten

Die App liest nach Anmeldung die Funktion `plus_purchase_enabled()`. Bei
`false` oder einem Fehler blendet sie die Kaufoptionen aus. Bei `true` zeigt
sie den Kauf erst mit funktionierender SDK-Konfiguration und geladenem
Store-Angebot an. Die Einstellung steuert die Anzeige der Kaufoptionen.
Bereits bestätigte Abos werden weiter ausgewertet und abgeglichen.

Die Einstellung startet mit `false`. Erst nach Konfiguration der Apps, der
RevenueCat-Produkte, des Store-Reviews und des Webhooks sowie nach Abnahme
des Kaufdialogs kann der Betreiber die Spalte `purchases_enabled` der Zeile
`id = true` in `public.plus_open_phase` mit Admin-Zugriff einschalten. Der
Schalter `enabled` steuert weiterhin die kostenlose Testphase. Soll die
Plattform selbst keine Bestellungen mehr annehmen, muss zusätzlich die
Verfügbarkeit des Produkts im Store geändert werden.

## Abnahme

- `deno test supabase/functions/_shared/plus-store.test.ts` prüft die HTTP-
  Verarbeitung mit simulierten Store-Antworten. Die SQL-Abnahme erfolgt mit
  `supabase/tests/plus_store_entitlements.test.sql` und
  `supabase/tests/plus_purchase_enabled.test.sql` gegen eine Testdatenbank
  mit eingespielten Migrationen.
- Auf einem signierten Sandbox-Testgerät Anmeldung, korrekte Konto-ID, den
  Kaufdialog, Abbruch, Abschluss und Wiederherstellung im Store sowie im
  RevenueCat-SDK prüfen. Sandbox-Käufe erzeugen in `my_plus()` keine Quelle
  `abo`. Ein separates Testkonto kann bei Bedarf über die vorhandene
  Freigabe Plus-Gruppen und Preisalarme prüfen.
- Für den Verkaufsstart muss die Store-Zuordnung stimmen. Den kontrollierten
  Erstkauf und die Wiederherstellung mit demselben Konto prüfen. Bei einem
  tatsächlichen Produktionskauf bestätigt `my_plus()` das Abo. Kündigung
  lässt Zugriff bis zum bestätigten Ablauf, Erstattung und Ablauf werden
  beim nächsten erfolgreichen Abgleich übernommen. Für die Abnahme den
  Status zusätzlich nach einem Gerätewechsel und mit einem zweiten Konto
  prüfen.

[RevenueCat Subscription API](https://www.revenuecat.com/docs/api-v2/customer/resources) ·
[RevenueCat-Webhooks](https://www.revenuecat.com/docs/integrations/webhooks) ·
[RevenueCat-Wiederherstellung](https://www.revenuecat.com/docs/projects/restore-behavior)
