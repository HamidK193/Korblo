# Rechtstexte für korblo.de

Stand 31.12.2026. Die allgemeinen Nutzungsbedingungen sind veröffentlicht. Werbe- und Abo-Regelungen
vor dem jeweiligen Start prüfen lassen.

| Seite | Adresse | Datei |
| --- | --- | --- |
| Hilfe und Kontakt | https://korblo.de/support/ | `web/public/support/index.html` |
| Impressum | https://korblo.de/impressum/ | `web/public/impressum/index.html` |
| Datenschutz | https://korblo.de/datenschutz/ | `web/public/datenschutz/index.html` |
| Nutzungsbedingungen | https://korblo.de/agb/ | `web/public/agb/index.html` |

Diese Adressen trägt man in App Store Connect ein (Support-URL, Datenschutz-URL) und
bei Google für das OAuth-Branding (Datenschutz und Nutzungsbedingungen).

Anbieter laut Betreiber (08.12.2026): Einzelperson, Privatanschrift = Geschäftsanschrift.

## Offen

- Telefon im Impressum ist eine Mobilnummer (08.12.2026); später eventuell durch eine
  eigene Korblo-Nummer ersetzen.
- Datenschutzerklärung anpassen, sobald neue Dienste dazukommen (Werbung, Abo,
  Analyse, neue Login-Anbieter wie „Mit Apple anmelden“) oder sich Anbieter ändern.
- In Website (`web/src`) und App einen Link auf Impressum und Datenschutz setzen
  (Aufgabe der App/Web-Session).

## Ändern

Dateien direkt in `web/public/…` bearbeiten und committen; der Workflow
„Deploy web app to GitHub Pages“ veröffentlicht automatisch. Gestaltung:
`web/public/legal.css` (Farben nach `docs/BRANDING.md`).
