# Koordination: wer macht was

Stand 02.01.2027. Diese Datei pflegt der Chat „Koordination“.

Korblo wird in mehreren Chats gleichzeitig gebaut. Damit sich die Chats nicht in die Quere kommen, hat jeder
Arbeitsbereich (Workspace in Orca, Projekt „Korblo“) feste Aufgaben und feste Ordner. Ein Chat koordiniert.

## Arbeitsbereiche

| Workspace | Zuständig für | Ordner und Dateien |
|---|---|---|
| **Zentrale** (Hauptordner, Zweig `main`) | Koordinationschat, zentrale Entscheidungen und Meldungen. | Allgemeine Koordinationsdokumentation |
| **Produktstudio** | Produktbilder für Basics und Marken, von der Vorlagenprüfung bis zur Bildabnahme. | Bildbezogene Arbeitsmaterialien und Dokumentation |
| **Daten & Angebote** | Datenquellen, Angebote, Katalog und operative Preisjobs. | `backend/**`, `data/**` und Workflows für Daten und Preise |
| **Website** | Info-Seite korblo.de und Vergleichs-Website (Web-App). Übernimmt die Ergebnisse aus den Apps. | `web/**`, `.github/workflows/web-*`, `.github/workflows/deploy-pages.yml`, Abschnitt „Für die Website“ in `docs/APP_ABGLEICH.md` |
| **Apps & Domain** | iPhone-App, Android-App, App Store und Google Play einschließlich Store-Monitoring, Domain, E-Mail, Supabase-Anmeldung. | `ios/**`, `mobile/**`, `scripts/**`, `.github/workflows/android-*`, `.github/workflows/ios-*`, `docs/APP_ABGLEICH.md`, `docs/STORES.md` |
| **Android-Arbeitskopie** (gehört zu Apps & Domain) | Arbeitsordner des Android-Chats, damit iPhone- und Android-Chat nicht im selben Ordner arbeiten. | wie Android in `docs/APP_ABGLEICH.md` |
| **Marketing** | Nutzer gewinnen: Start-Plan, Store-Texte und Screenshots (Inhalt), Social Media, Presse. | `docs/MARKETING.md`, `docs/marketing/**` |
| **Monetarisierung** | Geld verdienen: Korblo Plus, Preise, Bezahlschranke (Konzept), Datenpartner, Förderung. | `docs/MONETARISIERUNG.md`, `docs/START_LISTE.md`, `docs/PARTNERFEEDS.md`, `docs/DATENQUELLEN_UND_HAENDLER.md`, `docs/PLUS_RECHTSTEXTE_ENTWURF.md`, `docs/PLUS_STORE_ANLEITUNG.md` |
| **Steuer** | Steuer und Buchhaltung des Betreibers. | nichts im Repo; Daten liegen nur lokal |

Die Aufteilung zwischen iPhone- und Android-Chat steht in [APP_ABGLEICH.md](APP_ABGLEICH.md).

## Regeln

1. **Jeder Chat bleibt in seinem Bereich.** Bereichsübergreifende Aufträge gehen an die Koordination, die sie
   weiterleitet. Agentenaufträge und Automationen starten im zuständigen Fach-Workspace.
2. **Git in Arbeitskopien:** Jede Arbeitskopie hat ihren eigenen Zweig. Fertige Schritte gehen trotzdem direkt
   auf `main`: erst `git pull --rebase origin main`, dann `git push origin HEAD:main`. Nur eigene Dateien
   aufnehmen (`git add <pfad>`, nie `git add -A`). Kein `git stash`, kein `git reset --hard`, kein Force-Push:
   im selben Ordner können andere Chats arbeiten.
3. **Das Repo ist öffentlich.** Keine Schlüssel, Passwörter, Steuerdaten oder persönlichen Daten committen.
4. **Nach außen nur mit Zustimmung des Betreibers:** Mails, Posts, Konten anlegen, Store-Einreichungen, Käufe,
   Verträge. Vorbereiten ist erlaubt, Abschicken nicht.
5. **Betreiberentscheidungen** kommen mit Datum in die zuständige Doku. Betrifft eine Entscheidung andere
   Bereiche, geht eine kurze Meldung an die Koordination.
6. **Ergebnisse der Apps gehen auch an die Website** (Abschnitt „Für die Website“ in APP_ABGLEICH.md).

## Wenn der Betreiber nicht da ist

Der Betreiber ist oft stundenlang weg. Dann gilt (Betreiberentscheidung 12.12.2026):

- Weiterarbeiten, nicht auf ihn warten. Fragen gehen an die Koordination; sie antwortet im Rahmen der
  bekannten Entscheidungen.
- Was sich leicht zurücknehmen lässt, selbst entscheiden, kurz begründen und in der Doku vermerken.
- Was nach außen geht oder Geld kostet (Regel 4), bleibt liegen, bis er zugestimmt hat.
- Neue App-Version zum Testen fertig (TestFlight, Play, Web): sofort an die Koordination melden. Sie
  benachrichtigt den Betreiber.

## Meldung an die Koordination

Eine Meldung ist fällig bei: Meilenstein erreicht, Blocker (wartet auf den Betreiber oder auf einen anderen
Bereich), Entscheidung mit Wirkung auf andere Bereiche, Auftrag an einen anderen Bereich.

So geht es:

```text
orca agent list                      # Chat „Koordination“ im Workspace „Zentrale“ suchen, ID kopieren
orca orchestration send --to orca_session_id:<ID> --subject "<Thema>" --body "<3 bis 6 Sätze>"
```

Inhalt: was fertig ist, was fehlt, was der Betreiber entscheiden oder tun muss. Kein Dank, keine
Eingangsbestätigung. Längere Texte in eine Datei schreiben und mit `--body-file` übergeben.

## Aufgaben der Koordination

- Aufträge zwischen den Bereichen verteilen und nachhalten.
- Offene Entscheidungen des Betreibers sammeln und ihm gebündelt vorlegen.
- Auf Überschneidungen achten (zwei Chats, dieselben Dateien) und sie auflösen.
- Workspaces anlegen, beschriften und aufräumen. Vor dem Entfernen prüfen, ob ein laufender Chat den Ordner nutzt.
- Diese Datei aktuell halten.

## Übergaben zwischen den Bereichen

| Von | An | Was |
|---|---|---|
| Apps & Domain | Website | Wörter, Aufbau und Funktionen aus den Apps (APP_ABGLEICH.md) |
| Produktstudio | Apps & Domain, Website | Produktbilder kommen aus der Datenbank. |
| Monetarisierung | Apps & Domain | Bezahlschranke und Abo-Technik als Auftrag mit klaren Vorgaben |
| Marketing | Apps & Domain | Store-Texte und Screenshot-Wünsche; Einreichen macht Apps & Domain |
| Marketing | Website | Texte und Seiten für die Website |
| alle | Steuer | Einnahmen, Ausgaben und Verträge nur als Hinweis an den Betreiber, keine Steuerdaten ins Repo |
