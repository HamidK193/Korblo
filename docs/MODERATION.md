# Moderation der Nutzer-Preismeldungen

Ungeprüfte Meldungen zählen erst nach Verifizierung als öffentliche Preisbeobachtung.
Voraussetzung: Moderationsmigration angewendet; Betreiber-CLI mit `SUPABASE_URL`
und `SUPABASE_SERVICE_ROLE_KEY` in der Umgebung oder der lokalen `.env`.
Schlüssel niemals ausgeben, weitergeben oder committen.
Die CLI verwendet die öffentliche RPC `moderate_price_report`; `private` ist nicht per REST erreichbar.

## Ablauf und Befehle

```powershell
py backend/jobs/moderate_reports.py list --limit 50
py backend/jobs/moderate_reports.py verify <id> --note "Preis plausibel"
py backend/jobs/moderate_reports.py reject <id> --note "Preis nicht nachvollziehbar"
py backend/jobs/moderate_reports.py auto
py backend/jobs/moderate_reports.py auto --apply
py backend/jobs/moderate_reports.py summary
```

`list` zeigt die ältesten offenen Meldungen zuerst: ID, GTIN, Markt, Preis,
Beobachtungsdatum, `has_photo`, Alter, GTIN-Median und prozentuale Abweichung.
Medianbasis sind die Preise aus `current_price_observations`; ohne Median bleibt die Abweichung offen.
`verify` erlaubt eine optionale Notiz; `reject` benötigt einen Grund.
Manuelle Entscheidungen tragen den Prüfer `manual`.
Verifizieren erzeugt eine Preisbeobachtung und benötigt einen verifizierten Katalogartikel.
Nutzer-IDs und Foto-Pfade werden nie ausgegeben; Fotos werden nicht öffentlich zugänglich gemacht.

## Konservative Automatik

- Konsens: gleiche GTIN, Filiale und Preis, mindestens zwei verschiedene Nutzer;
  deren Beobachtungsdaten liegen höchstens drei Tage auseinander.
  Der Preis weicht höchstens 50 % vom GTIN-Median ab, oder es gibt keinen Median.
- Nur die älteste Meldung einer Konsensgruppe wird mit `auto:konsens` verifiziert.
  Erst nach erfolgreicher Verifizierung werden die übrigen abgelehnt,
  mit Prüfer `auto:konsens` und Notiz `duplikat von <id> (konsens)`.
- Ausreißer: Preis strikt größer als das Dreifache oder kleiner als ein Drittel
  eines vorhandenen Medians; Ablehnung mit `auto:ausreisser`, Notiz `ausreisser`.
  Genau das Dreifache und genau ein Drittel werden nicht automatisch abgelehnt.
- Alle anderen Fälle bleiben zur manuellen Prüfung offen.

`auto` ist standardmäßig ein Probelauf. Nur `--apply` schreibt Entscheidungen.
`PRICEFUCHS_DRY_RUN=1` verhindert Schreibzugriffe auch bei `--apply` und manuellen Befehlen.
Vor jeder Entscheidung wird erneut geprüft, ob die Meldung noch `unverified` ist.
RPC-Fehler werden protokolliert; die Verarbeitung der übrigen Meldungen läuft weiter.

## Wöchentlicher Betrieb

Der Workflow `weekly-maintenance.yml` wird in einem anderen Auftrag angelegt.
Die Automatik soll dort wöchentlich mit `auto --apply` laufen.
`summary` liefert eine Markdown-Zeile mit Anzahl offener Meldungen und ältestem Alter in Tagen.
Im GitHub-Job wird sie angehängt, beispielsweise mit Bash:

```bash
python backend/jobs/moderate_reports.py summary >> "$GITHUB_STEP_SUMMARY"
```

Offene Nutzerfrage: **wer moderiert und wie oft**?
Empfehlung: Der Betreiber prüft einmal pro Woche per `list`; die Automatik läuft wöchentlich.
