# Wöchentliche Wartung

`Weekly maintenance` läuft montags um 04:00 UTC (05:00 MEZ / 06:00 MESZ).
Er benötigt die Secrets `SUPABASE_URL` und `SUPABASE_SERVICE_ROLE_KEY`.
Der private Bucket heißt `price-report-photos`; Löschungen erfolgen per Storage-API.

## Fotos aufräumen

- Gelöschte Auth-Konten: sämtliche Fotos entfernen und `photo_path` leeren.
- Ohne zugehörige Meldung: erst entfernen, wenn der Upload älter als 48 Stunden ist.
- Geprüfte Meldungen: Foto entfernen, wenn `reviewed_at` mehr als 30 Tage zurückliegt.
- Bei mehreren Meldungen zum selben Foto müssen alle länger als 30 Tage geprüft sein.
- Referenzen erst nach bestätigter Entfernung leeren; fehlende Fotos erlauben Wiederholung.
- Seitenweise lesen, höchstens 100 Fotos je Löschaufruf; Ausgabe enthält nur Zähler.
- Einzelfehler unterbrechen andere Objekte nicht; bei Fehlern endet der Job mit Exit 1.
- Ungeprüfte Fotos mit gültigem Konto bleiben bis zur Prüfung erhalten.

Die Fristen gelten beim Wochenlauf: geprüfte Fotos können bis zu 37 Tage verbleiben.

## Moderation und Monitoring

Nach den Tests und Fotos folgen `moderate_reports.py auto --apply` und `summary`.
Die Moderation und die View `public.db_usage` kommen aus dem parallelen Auftrag.
Warnung: Open Prices DE letzter erfolgreicher Import älter als 36 Stunden;
OpenStreetMap oder Open Food Facts älter als 10 Tage; offene Meldungen älter als 7 Tage.
Fehlende oder ungültige Importzeiten erzeugen ebenfalls eine Warnung.
DB-Warnung ab 350 MB, Fehler ab 450 MB von 500 MB (1 MB = 1.000.000 Bytes).
Eine noch fehlende `db_usage`-View ist nur ein Hinweis; andere Lesefehler sind Fehler.
Monitoring schreibt eine Markdown-Tabelle in die Workflow-Zusammenfassung.
Warnungen und Fehler ergeben Exit 2 und damit einen fehlgeschlagenen Workflow.
Jeder Folgeschritt läuft trotz vorheriger Fehler; am Ende steht das Gesamtergebnis.
Fehler/Warnungen öffnen ein Issue mit Label `maintenance` oder kommentieren das offene.

## Manuell starten

GitHub → Actions → Weekly maintenance → Run workflow → `dry_run` wählen.
Standard: `false`; mit `true` werden Fotos nur gezählt und Auto-Moderation ausgelassen.
Zusammenfassung und Monitoring bleiben lesend aktiv; Secrets werden auch dafür benötigt.
Lokal: `PRICEFUCHS_DRY_RUN=true` setzen, dann `py backend/jobs/report_photo_cleanup.py`.
Vor Veröffentlichung die konkreten Löschfristen in den Datenschutztexten ergänzen.
