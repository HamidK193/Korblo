# Rechtstexte für korblo.de

Stand 08.12.2026. Keine Rechtsberatung.

| Seite | Adresse | Status | Datei |
| --- | --- | --- | --- |
| Hilfe und Kontakt | https://korblo.de/support/ | **online** | `web/public/support/index.html` |
| Impressum | https://korblo.de/impressum/ | Entwurf | `docs/legal/impressum.html` |
| Datenschutz | https://korblo.de/datenschutz/ | Entwurf | `docs/legal/datenschutz.html` |

Die Adressen braucht App Store Connect: Support-URL, Datenschutz-URL (Pflicht) und
bei EU-Händlerstatus die Anbieterangaben.

## Veröffentlichen

1. Betreiber entscheidet die Anbieterangaben (Name, ladungsfähige Anschrift,
   zweiter Kontaktweg; Privatadresse oder Geschäftsadresse, siehe
   `docs/START_VORBEREITUNG.md`, Abschnitt 5, Frage 6 und 7).
2. Alle `[PLATZHALTER]` ausfüllen und `[PRÜFEN]`-Stellen klären, Entwurfs-Hinweis
   (`<p class="draft">…`) und den Kommentar oben entfernen.
3. Dateien kopieren nach `web/public/impressum/index.html` und
   `web/public/datenschutz/index.html`, dann committen; der Workflow
   „Deploy web app to GitHub Pages“ veröffentlicht automatisch.
4. Links ergänzen: Fußzeile von `web/public/support/index.html`; in Website
   (`web/src`) und App einen Link auf Impressum und Datenschutz setzen (Aufgabe der
   App/Web-Session).

Gestaltung kommt aus `web/public/legal.css` (Farben nach `docs/BRANDING.md`).
