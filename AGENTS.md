# AGENTS.md

## Zweck

Diese Datei beschreibt die Arbeitsregeln fuer das Projekt Korblo.
Korblo ist ein MVP fuer Lebensmittel-Preisvergleich in ganz
Deutschland. Der erste Datenpilot lief in Baden-Wuerttemberg; Code, Texte und
Design duerfen keine Region fest voraussetzen.
Der interne Codename Preisfuchs bleibt fuer Module, Ordner und Targets erhalten; das GitHub-Repository und
das Orca-Projekt heissen Korblo.

## Arbeitsregeln

- Halte den Code klein, lesbar und gut erweiterbar.
- Bevorzuge SwiftUI-native Views und einfache Datenmodelle.
- Trenne iOS-App, Backend-Jobs und Datenbank-Schema klar.
- Speichere Demo- und Seed-Daten in `data/`.
- Pflege `README.md`, `memory.md` und `CHANGELOG.md` nach groesseren Schritten.
- Nach jedem abgeschlossenen Arbeitsschritt committen und auf `main` pushen
  (vorher `git pull --rebase`), damit alle Geraete und Sessions denselben Stand haben.
  Nie `.env`, `.env.local` oder Schluessel committen.
- Nutze kostenlose oder frei zugaengliche Datenquellen zuerst.
- Zeige das Datum jeder Preisbeobachtung sichtbar am Preis: nur das Datum (`03.12.26`),
  klein unten rechts auf der Karte, ohne „Beobachtet am“ (Betreiberentscheidung 08.12.2026). Die Herkunft (Quelle) steht
  nicht am Preis (Betreiberentscheidung 08.12.2026); Pflicht-Nennungen der Lizenzen
  (ODbL, CC BY-SA, OSM) gehören auf die Seite „Datenquellen“.
- Behaupte keine Live-Genauigkeit, wenn Preise aus offenen oder alten Daten stammen.
- Behandle Preise als Beobachtungen, nicht als garantierte Marktpreise.
- KI-Produktbilder ohne sichtbares „KI“/„KI-Bild“-Kennzeichen am Bild (Betreiberentscheidung
  08.12.2026); der Hinweis steht auf der Seite „Datenquellen“ und im Alt-Text bzw. Screenreader-Label.
- Die Preis-Rangliste ist nie kaeuflich; Werbung immer als "Anzeige",
  Partnerlinks als "Partnerlink" markieren (siehe `docs/MONETARISIERUNG.md`).
- Neue Screens folgen dem Stitch-Konzept und `docs/APP_SCREENS_PLAN.md`;
  Farben, Schrift und Zeichen nach `docs/BRANDING.md`.

## Koordination (Stand 02.01.2027)

- Arbeitsbereiche und Zustaendigkeiten stehen in `docs/KOORDINATION.md`. In der Zentrale bleiben der
  Koordinationschat, zentrale Entscheidungen und Meldungen. Agentenauftraege und Automationen starten im
  zustaendigen Fach-Workspace. Das Produktstudio erstellt und prueft Produktbilder. Daten & Angebote
  betreut Daten und Preisjobs. Store-Arbeit und Store-Monitoring gehoeren zu Apps & Domain.
- Aenderungen in fremden Ordnern nicht selbst machen, sondern als Auftrag an den Chat „Koordination“ im
  Workspace „Zentrale“ geben. Dorthin gehen auch Meldungen: Meilenstein, Blocker, Entscheidung mit Wirkung
  auf andere Bereiche (Weg: `docs/KOORDINATION.md`, Abschnitt „Meldung an die Koordination“).
- In Arbeitskopien: `git pull --rebase origin main`, dann `git push origin HEAD:main`. Nur eigene Dateien mit
  `git add <pfad>`; kein `git stash`, kein `git reset --hard`, kein Force-Push.
- Nach aussen (Mails, Posts, Konten, Store-Einreichungen, Kaeufe) nur mit Zustimmung des Betreibers.
- Ist der Betreiber nicht da: weiterarbeiten, Fragen an die Koordination; neue Testversionen dorthin melden.

## MVP-Ziel

- App "Korblo" mit Suche nach Standard-Lebensmitteln
- Preisvergleich fuer Standard-Supermaerkte in ganz Deutschland (Standort per PLZ und Radius)
- Demo-Daten lokal in der App
- Supabase-Schema fuer Produkte, Maerkte, Filialen und Preisbeobachtungen
- Taeglicher GitHub-Actions-Job fuer kostenlose Datenquellen
- Open Prices / Open Food Facts als erste offene Preis- und Produktquelle
- OpenStreetMap/Overpass spaeter fuer Marktstandorte

## Nicht-Ziele fuer den ersten MVP

- Kein aktives Scraping geschuetzter Supermarktseiten
- Keine Garantie fuer vollstaendige Filialpreise
- Kein OpenAI-Einsatz im ersten Schritt
- Keine Bezahl-APIs

## Wichtige Pfade

- `ios/`: **iPhone-App** (SwiftUI, Xcode-Projekt aus `ios/project.yml` per XcodeGen) fuer den
  App Store (Betreiberentscheidung 08.12.2026). Gestaltung nach dem Konzept „Markt“
  (`docs/BRANDING.md`). Pruefen mit `ios-checks.yml`, Verteilen mit `ios-testflight.yml`
  ueber TestFlight. Plan: `docs/SWIFTUI_PLAN.md`.
- `mobile/`: **Android-App** (Expo / React Native, TypeScript) fuer Google Play. Sieht aus
  wie die iPhone-App; neue Funktionen kommen in beide Apps. Test ueber Expo Go
  (`cd mobile; npx expo start --lan`, ausserhalb des LANs ueber Tailscale).
- `backend/supabase/schema.sql`: Datenbankschema
- `backend/jobs/price_update_job.py`: taeglicher Preis-Update-Job
- `.github/workflows/daily-price-update.yml`: geplanter GitHub-Actions-Lauf
- `data/standard_products.json`: erste Produktliste
- `docs/MVP_PLAN.md`: fachlicher und technischer MVP-Plan
- `docs/APP_SCREENS_PLAN.md`: alle App-Seiten und Sitemap (Design in Google Stitch)
- `docs/MONETARISIERUNG.md`: Umsatzmodell (Plus-Abo, Anzeigen, Partnerlinks)
- `docs/KOORDINATION.md`: Arbeitsbereiche, Zustaendigkeiten und Meldeweg zwischen den Chats
