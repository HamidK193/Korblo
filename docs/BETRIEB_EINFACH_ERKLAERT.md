# Korblo-Betrieb einfach erklärt

Stand: 08.12.2026. Für den Betreiber ohne Entwicklerkenntnisse.
Dazu gehört [`START_VORBEREITUNG.md`](START_VORBEREITUNG.md) mit Name, Domains,
Kosten und der Checkliste „Das musst du selbst tun“.

Diese Datei hat zwei Teile:

1. **Wie alles zusammenhängt**: ein Bild und eine Erklärung jedes Bausteins.
2. **Was automatisch läuft und was noch fehlt**: Ist-Zustand, Lücken und
   empfohlene Schritte mit Aufwand.

Die Zahlen zum Betrieb stammen aus dem Repository und aus den GitHub-Läufen vom
06. und 07.12.2026. Preise von Anbietern stehen mit Quelle in
[`START_VORBEREITUNG.md`](START_VORBEREITUNG.md), Abschnitt 3.

---

## Teil 1: Wie alles zusammenhängt

### Das Bild in einem Satz

Korblo ist wie ein kleiner Laden: **Supabase** ist das Lager mit allen Preisen,
**GitHub** ist die Werkstatt mit den Bauplänen, die **Roboter** (GitHub Actions)
holen jeden Tag neue Ware von den **Lieferanten** (offene Datenquellen), und die
**iPhone-App** und die **Website** sind die beiden Schaufenster, durch die
Kundinnen und Kunden ins Lager schauen.

```text
                         Nutzerinnen und Nutzer
                 ┌────────────────┴────────────────┐
                 │                                 │
          iPhone-App „Korblo“               Website (heute:
          (über Apple: TestFlight,          hamidk193.github.io/Preisfuchs,
           später App Store)                später z. B. korblo.de)
                 │                                 │
                 └──────────── fragen an ──────────┘
                                  │
                                  ▼
               ┌─────────────────────────────────────┐
               │  SUPABASE (Cloud-Dienst)            │
               │  • Datenbank: Produkte, Märkte,     │
               │    Filialen, Preisbeobachtungen     │
               │  • Login: 6-stelliger E-Mail-Code   │
               │  • Fotoablage: Belegfotos (privat)  │
               └─────────────────────────────────────┘
                                  ▲
                    schreiben neue Daten hinein
                                  │
               ┌─────────────────────────────────────┐
               │  GITHUB (Cloud-Dienst)              │
               │  • Code-Lager („Repository“)        │
               │  • Actions = Roboter nach Zeitplan  │
               │  • Pages = kostenloses Webhosting   │
               └─────────────────────────────────────┘
                     ▲ holen Daten          │ baut die iPhone-App
                     │                      ▼
        Open Prices · Open Food Facts   Apple (TestFlight / App Store)
        · OpenStreetMap

   Daneben: Domain + E-Mail (Adresse und Briefkasten von Korblo)
            NAS bei dir zu Hause (Tresor für zusätzliche Kopien)
```

Eine farbige Fassung des Bildes mit Kostenübersicht liegt als HTML-Seite
`korblo-betrieb-5hlx.html` im Orca-Chat (nicht im Repository).

### Die Bausteine einzeln

**iPhone-App.** Das ist das Programm auf dem Handy. Es enthält selbst keine
Preise, sondern fragt sie bei jedem Öffnen bei Supabase ab und zeigt sie mit
Datum an. Einkaufsliste, Favoriten, Postleitzahl und Umkreis
speichert die App nur auf dem Gerät. Wie sie sich ohne Internet verhält, wird
noch ausgebaut (Arbeitsplan, Etappe 2); Beispieldaten sind immer als Demo
gekennzeichnet.

**Website.** Die Web-Version liegt heute unter
<https://hamidk193.github.io/Preisfuchs/>. Sie fragt dieselbe Datenbank wie die
App. Später kommen dort auch Impressum, Datenschutzerklärung und Support hin,
denn Apple verlangt dafür öffentlich erreichbare Adressen.

**Supabase** ist ein Cloud-Dienst, also ein Anbieter, der Computer in einem
Rechenzentrum für dich betreibt. Korblo nutzt dort drei Dinge:

- **Datenbank**: eine große, geordnete Tabellensammlung. Am 07.12.2026 waren es
  107,7 MB von 500 MB im kostenlosen Tarif, darunter 11.398 Preisbeobachtungen,
  rund 32.000 Filialen und rund 29.600 Produkte.
- **Login** (Fachwort „Auth“): Wer einen Preis melden will, bekommt einen
  6-stelligen Code per E-Mail. Zum Suchen und Vergleichen braucht niemand ein Konto.
- **Speicher** (Fachwort „Storage“): eine private Ablage für Belegfotos aus
  Preismeldungen. Die wöchentliche Wartung löscht sie nach festen Fristen.

Die Datenbank hat **Schlüssel**: einen öffentlichen Leseschlüssel, der bewusst
in App und Website steckt, und einen geheimen **Generalschlüssel**
(„Service-Role-Key“), den nur die Roboter kennen. Regeln in der Datenbank
(Fachwort „RLS“, Zeilenschutz) sorgen dafür, dass der öffentliche Schlüssel
nur freigegebene Daten lesen und nichts verändern kann.

**GitHub** ist die Werkstatt. Dort liegt der gesamte Programmcode
(„Repository“, kurz Repo: `HamidK193/Preisfuchs`, seit 08.12.2026 **privat**).
Jede Änderung ist ein „Commit“, also ein gespeicherter Arbeitsschritt mit
Beschreibung. GitHub hat zwei Zusatzdienste, die Korblo nutzt:

- **Actions** sind Roboter. Ein Roboter („Workflow“) ist eine Arbeitsanweisung,
  die GitHub zu festen Zeiten oder nach jeder Änderung auf einem geliehenen
  Computer ausführt: Preise holen, Tests laufen lassen, die Website bauen,
  die iPhone-App auf einem geliehenen Mac bauen. Mit GitHub Pro sind
  3.000 Minuten pro Monat enthalten; Mac-Minuten zählen 10-fach.
- **Pages** ist kostenloses Webhosting. Der Website-Roboter legt die fertige
  Website dort ab.

**Datenquellen** sind die Lieferanten. Alle sind offen und kostenlos:

- **Open Prices**: Preise, die Freiwillige im Laden fotografiert oder
  eingetragen haben (Lizenz ODbL). Korblo holt täglich die neuen Preise aus
  Deutschland.
- **Open Food Facts**: eine offene Produktdatenbank mit Namen, Marke,
  Packungsgröße, Barcode und Fotos (Daten ODbL, Fotos CC BY-SA).
- **OpenStreetMap**: die freie Weltkarte. Daraus kommen Filialadressen und
  Öffnungszeiten der Supermärkte.

Diese Quellen sind unvollständig. Deshalb zeigt Korblo an jedem Preis Quelle und
Datum und behauptet nie, dass es ein garantierter Live-Preis ist. Preise ohne
eigenes Ende werden nach 90 Tagen automatisch ausgeblendet.

**Apple.** Eine iPhone-App kommt nur über Apple aufs Handy. Dafür brauchst du
das **Apple Developer Program** (Mitgliedschaft, 99 US-Dollar pro Jahr, in
Deutschland in Euro abgerechnet). Danach gibt es zwei Wege:

- **TestFlight**: Apples Test-App. Du und bis zu 100 Mitglieder deines Teams
  können Testversionen ohne Apple-Prüfung installieren; für externe Testgruppen
  (bis 10.000 Personen) prüft Apple die erste Version kurz vorher.
- **App Store**: der öffentliche Start, nach Apples Prüfung („App Review“).

Weil du keinen Mac hast, baut ein GitHub-Roboter auf einem geliehenen Mac die
App und lädt sie zu Apple hoch. Dieser Roboter ist vorbereitet, aber noch
ausgeschaltet, bis die Apple-Mitgliedschaft besteht.

**Domain und E-Mail.** Die Domain (z. B. `korblo.de`) ist die Adresse von
Korblo im Internet. Du mietest sie jährlich bei einem Anbieter („Registrar“).
Über die Domain-Einstellungen („DNS“, das Adressbuch des Internets) legst du
fest, wohin die Adresse zeigt: die Website zu GitHub Pages, die E-Mails zu
deinem Postfach-Anbieter. Mit eigener Domain bekommst du Adressen wie
`hallo@korblo.de` für App Store, Impressum und Support.

**NAS.** Dein Netzwerkspeicher zu Hause (NAS = Network Attached Storage) ist für
Korblo ein **Tresor für zusätzliche Kopien**, nicht ein Teil des laufenden
Betriebs. Details stehen in Abschnitt 2.11.

### Drei Wege, die man kennen sollte

**So kommt ein Preis in die App.**
Jemand trägt im Laden einen Preis bei Open Prices ein. Am nächsten Morgen holt
der Preis-Roboter alle neuen deutschen Preise, prüft Barcode, Datum, Betrag und
Markt und schreibt passende Preise in Supabase. Öffnet jemand die App, fragt sie
Supabase und zeigt den Preis mit „Open Prices“ und Datum. Nach 90 Tagen ohne
neuere Beobachtung wird er ausgeblendet.

**So kommt eine Preismeldung aus der App in die Datenbank.**
Angemeldete Nutzer melden einen Regalpreis, optional mit Foto. Die Meldung ist
erst „ungeprüft“ und zählt nicht im Vergleich. Der Wartungs-Roboter gibt
Meldungen montags automatisch frei, wenn zwei Personen denselben Preis gemeldet
haben, und lehnt extreme Ausreißer ab. Alles andere muss ein Mensch prüfen.

**So kommt eine neue App-Version auf dein iPhone.**
Der Entwickler (oder ein KI-Agent) ändert Code und speichert ihn bei GitHub.
Ein Roboter testet die App auf einem geliehenen Mac. Später lädt der
TestFlight-Roboter sie zu Apple hoch, und dein iPhone zeigt in der
TestFlight-App „Update verfügbar“.

### Ein Tag im Leben von Korblo

Alle Zeiten in deutscher Winterzeit. GitHub startet geplante Roboter oft
später: Am 07.12.2026 liefen sie 9 bis 11 Stunden nach der geplanten Zeit.
Das ist bei GitHub normal und für Korblo unkritisch.

| Geplant | Roboter | Was passiert |
| --- | --- | --- |
| täglich 03:17 | Weekly data agents | Filialen aus OpenStreetMap für Bundesländer, deren Stand mindestens 6 Tage alt ist |
| montags 03:17 | Weekly data agents | zusätzlich Produktdaten aus Open Food Facts |
| montags 05:00 | Weekly maintenance | Fotos aufräumen, Meldungen automatisch prüfen, Datenbankgröße und Aktualität überwachen |
| montags 05:23 | CodeQL | Sicherheitsprüfung des Codes |
| täglich 06:00 | Daily price update | neue Preise aus Open Prices, Produktkatalog ergänzen, Preise älter als 90 Tage ausblenden |
| bei jeder Code-Änderung | Web checks, iOS checks, CodeQL, Website-Roboter | testen und Website neu veröffentlichen |
| monatlich | Dependabot | schlägt Updates für verwendete Programmbausteine vor |

### Kleines Wörterbuch

| Wort | Bedeutung |
| --- | --- |
| Backup | Sicherheitskopie, aus der man nach einem Fehler alles wiederherstellen kann |
| Cloud-Dienst | Anbieter, der Computer im Rechenzentrum für dich betreibt (Supabase, GitHub) |
| DNS | Adressbuch des Internets: welche Domain zu welchem Server und Postfach gehört |
| Issue | Aufgabenzettel in GitHub; die Roboter legen bei Fehlern selbst einen an |
| Migration | eine Bauanleitung für eine Änderung an der Datenbank, z. B. „neue Spalte Kategorie“ |
| Repository (Repo) | Projektordner mit dem gesamten Code und seiner Geschichte bei GitHub |
| Secret | geheimer Zugangsschlüssel, den GitHub verschlüsselt aufbewahrt und nur den Robotern gibt |
| SMTP | Postausgang für E-Mails; nötig, damit Login-Codes zuverlässig ankommen |
| Workflow | eine Roboter-Arbeitsanweisung in GitHub Actions |
| 2FA | Zwei-Faktor-Anmeldung: Passwort plus Code vom Handy |

---

## Teil 2: Was automatisch läuft und was noch fehlt

### 2.1 Ist-Zustand

**Läuft schon automatisch.** Alle Läufe vom 06. und 07.12.2026 waren erfolgreich.

| Roboter | Auslöser | Aufgabe | Wenn etwas schiefgeht |
| --- | --- | --- | --- |
| Daily price update | täglich | Open Prices DE, Open-Food-Facts-Katalog, alte Preise ausblenden | legt ein Issue „Daily price update failed“ an (nur einmal, solange es offen ist) |
| Weekly data agents | täglich, montags mehr | Filialen (OSM), Produkte (OFF) | **kein Issue**, nur die Standard-Mail von GitHub |
| Weekly maintenance | montags | Fotos löschen, Auto-Moderation, Überwachung | legt ein Issue mit Label `maintenance` an oder ergänzt das offene |
| Deploy web app to GitHub Pages | Änderung an `web/` | Website bauen und veröffentlichen | nur Standard-Mail |
| Web checks, iOS checks, CodeQL | jede Änderung | Tests und Sicherheitsprüfung | roter Haken bei GitHub, Standard-Mail |
| Dependabot | monatlich | Update-Vorschläge | wartet, bis jemand sie übernimmt |

Die Überwachung vom 07.12. meldete: Open Prices zuletzt am 06.12. erfolgreich,
OpenStreetMap am 02.12., Open Food Facts am 07.12., Datenbank 107,7 von 500 MB,
keine offenen Preismeldungen. Grenzwerte: Warnung ab 350 MB, Fehler ab 450 MB.

**Läuft noch von Hand.**

| Aufgabe | Heute | Folge |
| --- | --- | --- |
| Datenbank-Änderungen (Migrationen) einspielen | seit 08.12.2026 **automatisch**: Der Roboter `.github/workflows/db-migrate.yml` spielt jede neue Migration beim Speichern auf `main` ein (Secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` gesetzt, Token-Ablauf beachten) | Erledigt. Ein Probelauf ist jederzeit manuell möglich (Modus „plan“). |
| Server-Funktion `report-price` (Preis melden) | von Hand in Supabase hochgeladen | wie oben |
| Backups | Skript `scripts/backup_supabase.py`, von Hand, speichert lokal | Im kostenlosen Supabase-Tarif gibt es **keine** automatischen Backups. Das Skript sichert nur 5 Tabellen (Produkte, Händler, Filialen, Preise, Läufe), nicht Katalogartikel, Preismeldungen, Haushalte, Konten und Fotos. |
| Preismeldungen prüfen, die die Automatik offen lässt | Befehle in der Kommandozeile (`moderate_reports.py`) | für dich ohne Entwicklerhilfe nicht machbar |
| Supabase-Einstellungen (Login-Vorlagen, Code-Länge, erlaubte Rücksprung-Adressen, Google-Login) | nur im Dashboard, nicht im Repo | gehen bei einem neuen Projekt verloren, wenn sie nicht aufgeschrieben sind |
| App zu TestFlight hochladen | Roboter vorbereitet, aber ausgeschaltet und nie getestet | wartet auf Apple-Mitgliedschaft |
| Dependabot-Vorschläge übernehmen | jemand muss sie prüfen und zusammenführen | ohne Pflege veralten Bausteine |

### 2.2 Lücken nach Wichtigkeit

| # | Lücke | Warum wichtig | Dringlichkeit |
| --- | --- | --- | --- |
| L1 | **Login-Mails** laufen über den eingebauten Supabase-Versand | Supabase schickt dabei höchstens 2 Mails pro Stunde und **nur an Adressen aus deinem Supabase-Team**. Externe Testerinnen bekommen keinen Code und können nichts melden. [Quelle](https://supabase.com/docs/guides/auth/auth-smtp) | vor der ersten externen Beta |
| L2 | **Keine Backups** | Free-Tarif ohne tägliche Backups; Supabase empfiehlt Free-Projekten eigene, regelmäßige Exporte außer Haus. Fotos sind in Datenbank-Backups nie enthalten. [Quelle](https://supabase.com/docs/guides/platform/backups) | sofort, spätestens vor der Beta |
| L3 | **Datenbank-Änderungen von Hand** | vergessene Migration = Fehler in App oder Roboter | vor der Beta |
| L4 | **Stiller Ausfall wird nicht bemerkt** | Bei öffentlichen Repos schaltet GitHub geplante Roboter **nach 60 Tagen ohne Änderung am Repo automatisch ab**. [Quelle](https://docs.github.com/en/actions/writing-workflows/choosing-when-your-workflow-runs/events-that-trigger-workflows) Dann kommt auch kein Fehler-Issue. Supabase pausiert Free-Projekte nach 7 Tagen ohne Datenbank-Aktivität. [Quelle](https://supabase.com/docs/guides/platform/free-project-pausing) | vor der Beta |
| L5 | Filial-/Produkt-Roboter melden Fehler nicht als Issue | Fehler fallen nur über GitHub-Mails auf | klein |
| L6 | Moderation braucht die Kommandozeile | Betreiber kann Meldungen nicht selbst prüfen | vor der Beta |
| L7 | Website hat keine eigene Domain, kein Impressum, keine Datenschutzerklärung | Apple verlangt Datenschutz- und Support-Adresse; die App zeigt „Anbieterangaben fehlen noch“ | vor externer Beta |
| L8 | Supabase-Region und Auftragsverarbeitungsvertrag (AVV) nicht dokumentiert | Datenschutz: Daten sollten in der EU liegen (Region steht unter Project Settings → General). Der AVV (englisch DPA) ist laut Supabase Teil der Nutzungsbedingungen; eine Kopie gehört in deine Unterlagen. [Quelle](https://supabase.com/legal/dpa) | vor externer Beta |
| L9 | Zugangsdaten nur an einer Stelle | Wenn ein Konto gesperrt wird oder ein Schlüssel verloren geht, steht der Betrieb | sofort (Passwortmanager) |

**Repo privat (Betreiberentscheidung 08.12.2026):** Das Konto hat GitHub Pro,
deshalb läuft die Website auf GitHub Pages weiter. Für Roboter gelten 3.000 Minuten
pro Monat, Mac-Minuten zählen 10-fach. [Quelle](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
Ist das Kontingent aufgebraucht, stehen alle Roboter bis Monatsende (auch der
Preis-Import). Deshalb: „iOS checks“ nur noch manuell, CodeQL abgeschaltet (für
private Repos nicht kostenlos). Verbrauch prüfen: GitHub → Settings → Billing and
licensing → Usage.
Geheime Schlüssel gehören nie in den Code, sondern in GitHub-Secrets.

### 2.3 Empfohlene Schritte

Reihenfolge nach Nutzen. „Du“ = Klicks durch dich, „Entwicklung“ = Arbeit für
Entwickler oder KI-Agent.

| Schritt | Was | Aufwand du | Aufwand Entwicklung | Laufende Kosten |
| --- | --- | --- | --- | --- |
| S1 | Passwortmanager, 2FA überall, Wiederherstellungscodes sichern | 1–2 Std. | – | 0 € (z. B. Bitwarden kostenlos) |
| S2 | Wöchentliches, verschlüsseltes Datenbank-Backup als Roboter, Kopie auf den NAS | 20 Min. | ½–1 Tag | 0 € |
| S3 | Eigener Postausgang (SMTP) für Login-Mails | 30–45 Min. (nach Domainkauf) | 1 Std. Test | 0 € im kostenlosen Kontingent |
| S4 | Datenbank-Änderungen automatisch einspielen | 15 Min. | ½ Tag | 0 € |
| S5 | „Lebenszeichen“-Überwachung (Totmannschalter) und Website-Überwachung | 20 Min. | 1–2 Std. | 0 € |
| S6 | Fehler-Issues für alle Roboter, GitHub-App aufs iPhone | 10 Min. | 1 Std. | 0 € |
| S7 | Supabase Pro ab externer Beta | 5 Min. | – | 25 US-Dollar/Monat |
| S8 | Einfache Moderationsansicht (oder Anleitung fürs Supabase-Dashboard) | – | 1–2 Tage | 0 € |
| S9 | Supabase-Einstellungen aufschreiben bzw. in `supabase/config.toml` übernehmen | – | 2 Std. | 0 € |
| S10 | Apple-Mitgliedschaft, TestFlight-Roboter einschalten | 1–2 Std. + Wartezeit | ½–1 Tag | 99 US-Dollar/Jahr |

Die Abschnitte 2.4 bis 2.11 erklären die Schritte.

### 2.4 Datenbank-Änderungen automatisch einspielen (S4)

Ziel: Sobald eine neue Migration im Repo landet, wird sie ohne Handarbeit in
Supabase eingespielt. Dafür gibt es zwei Wege.

**Weg A: Supabase-GitHub-Integration.** Supabase beobachtet das Repo selbst und
spielt neue Migrationen und die Server-Funktion beim Speichern auf `main` ein.
Laut Supabase geht das „auf jedem Tarif“.
[Quelle](https://supabase.com/docs/guides/deployment/branching)

- Vorteile: keine neuen Secrets in GitHub, kein eigener Roboter, schnell eingeschaltet.
- Nachteile: kein automatisches Backup vor der Änderung; Fehler sieht man im
  Supabase-Dashboard bzw. als Prüfhaken in GitHub, nicht als Issue wie bei den
  anderen Robotern. Wird zusätzlich „Automatic branching“ eingeschaltet, entstehen
  Vorschau-Datenbanken, die Supabase gesondert abrechnet. Einstellungen aus
  `supabase/config.toml` haben teilweise Vorrang vor dem Dashboard.
  [Quelle](https://supabase.com/docs/guides/deployment/branching/github-integration)
- Deine Klicks: Supabase-Dashboard → Projekt → **Project Settings** →
  **Integrations** → **GitHub Integration** → **Authorize GitHub** → Repo
  `HamidK193/Preisfuchs` wählen → **Working directory** `.` →
  **Deploy to production** einschalten, **Automatic branching** ausgeschaltet
  lassen → **Enable integration**.

**Weg B: eigener GitHub-Roboter mit dem Supabase-Kommandozeilenwerkzeug („CLI“).**
Ein neuer Workflow macht bei jeder neuen Migration: Tests → Backup → Migration
einspielen (`supabase db push`) → Server-Funktion hochladen → bei Fehler Issue.
[Quelle](https://supabase.com/docs/guides/deployment/managing-environments)

- Vorteile: gleiche Stelle für Protokolle und Fehlermeldungen wie bei allen
  anderen Robotern, Backup vor jeder Änderung, auf Wunsch ein Freigabe-Knopf.
- Nachteile: drei zusätzliche Secrets, ein Workflow muss geschrieben werden.
- Deine Klicks:
  1. Supabase → Profilbild oben rechts → **Account preferences** → **Access Tokens**
     (<https://supabase.com/dashboard/account/tokens>) → **Generate new token**,
     Name `github-migrations`. Wenn angeboten, nur für dieses Projekt erlauben.
     Token sofort in den Passwortmanager kopieren.
  2. Supabase → Projekt → **Project Settings** → **Database** → **Reset database
     password** → neues, langes Passwort aus dem Passwortmanager. Laut Code im Repo
     verwendet kein bestehender Roboter dieses Passwort; das Zurücksetzen stört
     den laufenden Betrieb deshalb nicht.
  3. GitHub → Repo → **Settings** → **Secrets and variables** → **Actions** →
     **New repository secret**: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`,
     `SUPABASE_PROJECT_ID` (Wert `eanggjsdpjjskqycvknx`).
  4. Optional: GitHub → Repo → **Settings** → **Environments** → **New environment**
     `production` → **Required reviewers**: du selbst. Dann wartet jede
     Datenbank-Änderung auf deinen Klick auf „Approve“ (geht in der GitHub-App).

**Empfehlung: Weg B ohne Freigabe-Knopf.** Er passt zu den bestehenden Robotern,
macht vor jeder Änderung ein Backup und meldet Fehler als Issue. Wenn es schnell
gehen soll, ist Weg A in Ordnung.

**Vor dem Einschalten (Entwicklung):** Mit `supabase migration list` prüfen, ob
die in Supabase verbuchten Migrationen genau den Dateien in `supabase/migrations/`
entsprechen, und Abweichungen mit `supabase migration repair` bereinigen. Sonst
versucht der Roboter, alte Änderungen noch einmal einzuspielen. Danach die
offene Migration `20261208090000_korblo_categories_v2.sql` über den neuen Weg
einspielen lassen und „Recategorize catalog“ einmal mit `apply = true` starten.

### 2.5 Supabase-Tarif: wann Pro nötig wird (S7)

Stand der [Supabase-Preisseite](https://supabase.com/pricing), abgerufen 08.12.2026:

| | Free | Pro |
| --- | --- | --- |
| Preis | 0 | ab 25 US-Dollar/Monat (enthält 10 US-Dollar Rechenguthaben) |
| Datenbank | 500 MB | 8 GB, danach 0,125 US-Dollar je GB |
| Dateispeicher (Fotos) | 1 GB | 100 GB |
| Datenverkehr nach außen | 5 GB/Monat | 250 GB/Monat |
| Nutzerkonten pro Monat | 50.000 | 100.000 |
| Pausieren bei Inaktivität | nach 1 Woche ohne Datenbank-Aktivität | nie |
| Tägliche Backups | keine | 7 Tage aufbewahrt |
| Protokolle | 1 Tag | 7 Tage |

Heute reicht Free: Die Roboter schreiben täglich, das zählt als Aktivität, und
die Datenbank ist zu gut einem Fünftel voll. Ein pausiertes Projekt lässt sich
bis zu einem Jahr lang im Dashboard wieder aufwecken.

**Pro wird nötig**, sobald eines davon eintritt:

- externe Testerinnen oder öffentlicher Start: dann gibt es Konten und
  Meldungen fremder Menschen, und ein Datenverlust wäre nicht mehr nur dein
  Problem. Pro bringt tägliche Backups und schließt das Pausieren aus.
- die Überwachung meldet mehr als 350 MB Datenbank,
- im Supabase-Dashboard unter **Usage** nähert sich der Datenverkehr 5 GB im Monat.

Beim Wechsel bleibt die „Spend Cap“ (Ausgabenbremse) eingeschaltet. Dann kann
die Rechnung nicht unbemerkt über den Grundpreis wachsen; bei Überschreitung
wird der Dienst eingeschränkt statt teurer.

### 2.6 Backups (S2)

Heute gibt es **keine** regelmäßige Sicherung. Empfehlung nach der
3-2-1-Regel: drei Kopien, zwei verschiedene Orte, eine außer Haus.

1. **Wöchentlicher Backup-Roboter (Entwicklung).** Er exportiert die ganze
   Datenbank einschließlich Konten mit `supabase db dump` (Struktur, Daten,
   Rollen), verschlüsselt die Datei mit einem Schlüssel, den nur du besitzt, und
   legt sie ab. Angehängte Dateien von Läufen liegen bei GitHub; auch im privaten
   Repo gilt deshalb: Deshalb **immer verschlüsseln** und
   nur kurz aufbewahren (z. B. 7 Tage). Der private Schlüssel kommt nie zu GitHub.
2. **Der NAS holt sich die Datei ab** und bewahrt viele Wochen auf (siehe 2.11).
3. **Ab Supabase Pro** kommen die täglichen Supabase-Backups für 7 Tage dazu.
4. **Fotos** sind in keinem Datenbank-Backup enthalten. Sie werden ohnehin nach
   spätestens 37 Tagen gelöscht; eine Sicherung ist optional.
5. **Probe-Wiederherstellung** einmal vor der Beta und danach halbjährlich:
   Backup in ein leeres Testprojekt einspielen und Zahlen vergleichen. Ein
   Backup, das nie getestet wurde, ist nur eine Hoffnung.

Das bestehende Skript `scripts/backup_supabase.py` bleibt für schnelle
Schnappschüsse vor großen Importen nützlich, ersetzt aber kein Voll-Backup.

Du erledigst: Passwortmanager-Eintrag „Korblo Backup-Schlüssel“ anlegen
(der Entwickler erzeugt das Schlüsselpaar gemeinsam mit dir), den privaten
Schlüssel zusätzlich ausdrucken und sicher ablegen.

### 2.7 Überwachung und Benachrichtigung (S5, S6)

Heute meldet sich Korblo nur, wenn ein Roboter läuft und dabei scheitert. Fällt
ein Roboter ganz aus (GitHub schaltet ihn ab, Supabase pausiert), merkt das
niemand. Empfehlung in drei Stufen:

1. **GitHub-App auf das iPhone** und in GitHub unter **Settings** →
   **Notifications** → **Actions** „Notify me: Only notify for failed workflows“
   per E-Mail einschalten. Außerdem das Repo „beobachten“ (**Watch** → **Custom**
   → **Issues**). So kommt jedes Fehler-Issue aufs Handy.
2. **Totmannschalter** mit [Healthchecks.io](https://healthchecks.io/pricing/)
   (kostenlos bis 20 Prüfungen; Anbieter aus Lettland, EU): Jeder Roboter meldet
   sich am Ende kurz „Ich lebe“. Bleibt die Meldung länger als vereinbart aus
   (z. B. 2 Tage beim Preis-Roboter, 8 Tage bei der Wartung), bekommst du eine
   E-Mail. Das fängt auch das automatische Abschalten nach 60 Tagen ab.
   Du erledigst: Konto anlegen, je Roboter eine Prüfung anlegen, die Ping-Adressen
   als GitHub-Secrets eintragen. Die Entwicklung baut die Pings ein.
3. **Website- und Datenbank-Erreichbarkeit** mit
   [UptimeRobot](https://uptimerobot.com/pricing/) (kostenlos: 50 Prüfungen alle
   5 Minuten, auch für kommerzielle Projekte): eine Prüfung für die Website, eine
   für die öffentliche Datenbank-Schnittstelle.

Zusätzlich (Entwicklung): Fehler-Issue auch für „Weekly data agents“ und den
Website-Roboter, so wie beim Preis-Roboter.

### 2.8 Login-E-Mails über eigenen Postausgang (S3)

> **Stand 08.12.2026: erledigt** mit Brevo, Absender `login@korblo.de`. Änderungen an
> SMTP, Site URL, Redirect-URLs oder Mail-Vorlagen nur über den GitHub-Workflow
> „Supabase auth config“ (Actions → Run workflow → erst `plan`, dann `apply`).
> Soll-Werte in `supabase/auth-config.json`, Vorlagen in
> `backend/supabase/email-templates/`. Neuer Brevo-Schlüssel: Secret `SMTP_PASS`
> ersetzen, dann Workflow mit `parts=smtp` und `apply`.

Der eingebaute Versand von Supabase ist nur zum Ausprobieren gedacht: höchstens
2 Mails pro Stunde, nur an Team-Mitglieder. Für echte Nutzer braucht es einen
eigenen SMTP-Dienst. Anbieter und Preise stehen in
[`START_VORBEREITUNG.md`](START_VORBEREITUNG.md), Abschnitt 2.7.

Ablauf (nach dem Domainkauf):

1. Konto beim SMTP-Anbieter anlegen und die Domain `korblo.de` dort hinzufügen.
2. Der Anbieter zeigt 2–4 DNS-Einträge (SPF, DKIM, oft DMARC). Diese beim
   Domain-Anbieter eintragen. SPF und DKIM sind „Ausweise“, die beweisen, dass
   die Mail wirklich von Korblo kommt; ohne sie landen Codes im Spam.
3. Beim SMTP-Anbieter Zugangsdaten für SMTP erzeugen (Server, Port, Benutzer, Passwort).
4. Supabase → Projekt → **Authentication** → **Emails** → **SMTP Settings** →
   **Enable custom SMTP**: Absender `login@korblo.de` (oder `noreply@korblo.de`),
   Absendername „Korblo“, Server, Port, Benutzer, Passwort eintragen.
5. Supabase → **Authentication** → **Rate Limits**: Supabase setzt nach dem
   Umstellen zunächst 30 Mails pro Stunde. Für den Anfang reicht das.
6. Test mit Adressen bei Gmail, GMX/Web.de, T-Online, iCloud und Outlook.
   Die Vorlagen für Code-Mails liegen in `backend/supabase/email-templates/`.

### 2.9 Zugangsdaten-Übersicht (ohne Werte)

Alle Werte gehören zusätzlich in deinen Passwortmanager. „Gefahr“ beschreibt,
was passiert, wenn ein Wert öffentlich wird.

| Zugang | Wo er liegt | Wofür | Gefahr |
| --- | --- | --- | --- |
| `SUPABASE_URL` | GitHub-Secret | Adresse der Datenbank | gering |
| `SUPABASE_SERVICE_ROLE_KEY` | GitHub-Secret; lokale `.env` beim Entwickeln; in Supabase-Funktionen automatisch | Generalschlüssel der Datenbank | **sehr hoch**: sofort im Supabase-Dashboard (Project Settings → API Keys) erneuern |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | GitHub-Secrets, landen bewusst in der Website | öffentlicher Leseschlüssel | gering, absichtlich öffentlich |
| `EXPO_PUBLIC_SUPABASE_*` | `mobile/.env.local` beim Entwickeln | dasselbe für die Expo-App | gering |
| `ios/Config/Secrets.xcconfig` | nur lokal bzw. vom TestFlight-Roboter erzeugt | Supabase-Adresse, öffentlicher Schlüssel, Google-Kennungen | gering |
| geplant: `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8_BASE64`, `APPLE_TEAM_ID` | GitHub-Secrets | Roboter darf Apps zu Apple hochladen | hoch; die `.p8`-Datei kann man bei Apple **nur einmal** herunterladen |
| geplant: `SUPABASE_HOST`, `SUPABASE_ANON_KEY`, `GOOGLE_IOS_CLIENT_ID`, `GOOGLE_REVERSED_CLIENT_ID` | GitHub-Secrets | Werte für die TestFlight-App | gering |
| geplant: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_ID` | GitHub-Secrets (nur bei Weg B) | Datenbank-Änderungen und Backups | **sehr hoch** |
| geplant: Healthchecks-Ping-Adressen | GitHub-Secrets | Lebenszeichen | gering |
| Datenbank-Passwort | nur Passwortmanager; in Supabase zurücksetzbar | direkte Datenbank-Verbindung | **sehr hoch** |
| Google-Login-Geheimnis | Supabase → Authentication → Providers → Google | Google-Anmeldung | mittel |
| SMTP-Passwort | Supabase → Authentication → SMTP | Login-Mails | mittel (Spamversand in deinem Namen) |
| Backup-Schlüssel (privat) | Passwortmanager + Ausdruck, **nie** bei GitHub | Backups öffnen | ohne ihn sind Backups wertlos |
| Konten: Apple-ID, GitHub, Supabase, Google Cloud, Domain-Anbieter, SMTP, Healthchecks, UptimeRobot | Passwortmanager, überall 2FA, Wiederherstellungscodes ausgedruckt | alles | **sehr hoch**; Domain- und GitHub-Konto sind die wichtigsten |

Repository-Variablen (keine Geheimnisse): `IOS_TESTFLIGHT_ENABLED`,
`PF_BUNDLE_ID`, `ENABLE_BW_SEED_JOB`. Am 08.12.2026 war keine davon gesetzt.

### 2.10 TestFlight und App Store: was nur du erledigen kannst

Apple verlangt, dass der Kontoinhaber selbst handelt. Ein Entwickler kann das
nicht für dich tun.

1. **Apple-ID vorbereiten**: Zwei-Faktor-Anmeldung an, Vor- und Nachname wie im
   Ausweis. Bei einer Mitgliedschaft als Einzelperson erscheint **dein echter
   Name als Anbieter** im App Store.
   [Quelle](https://developer.apple.com/programs/enroll/)
2. **Einzelperson oder Firma entscheiden.** Als Firma brauchst du eine
   eingetragene Rechtsform (z. B. UG oder GmbH), eine kostenlose D-U-N-S-Nummer,
   eine funktionierende Website auf eigener Domain und eine E-Mail-Adresse dieser
   Domain. Für den Start ist **Einzelperson** schneller.
3. **Mitglied werden** in der App „Apple Developer“ auf dem iPhone (kein Mac
   nötig). Es ist ein Jahres-Abo, das sich automatisch verlängert.
   [Quelle](https://developer.apple.com/support/app-account/)
4. **App anlegen** in App Store Connect (<https://appstoreconnect.apple.com>,
   geht im Browser am PC): Name „Korblo“, Sprache Deutsch, Bundle-ID
   `de.korblo.app`. Die Bundle-ID ist danach fest mit der App verbunden.
5. **Schlüssel für den Roboter** erzeugen: App Store Connect → **Benutzer und
   Zugriff** → **Integrationen** → **App Store Connect API** → **Team-Schlüssel** →
   neuen Schlüssel mit Rolle „App-Manager“. Key-ID und Issuer-ID notieren,
   `.p8`-Datei herunterladen (nur einmal möglich!), in den Passwortmanager
   legen und als GitHub-Secrets eintragen. Die Team-ID steht unter
   <https://developer.apple.com/account> → Mitgliedschaft.
6. **TestFlight**: App „TestFlight“ auf das iPhone laden. Interne Tests (bis
   100 Teammitglieder) brauchen keine Apple-Prüfung; externe Tests brauchen eine
   kurze Beta-Prüfung. [Quelle](https://developer.apple.com/testflight/)
7. **Vor dem Store-Start**: Datenschutzangaben („Datenschutz-Etiketten“),
   Datenschutz- und Support-Adresse, Screenshots, Altersfreigabe und
   **Händlerstatus nach dem EU-Gesetz über digitale Dienste (DSA)**. Wer als
   Händler („Trader“) gilt, muss Adresse (Einzelperson: auch Postfach möglich),
   Telefonnummer und E-Mail angeben; Apple zeigt sie in der EU auf der App-Seite
   an. Mit Werbung oder Abo wirst du sehr wahrscheinlich als Händler gelten.
   [Quelle](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/)
8. **Für Korblo Plus später**: Vertrag für kostenpflichtige Apps, Steuer- und
   Bankdaten in App Store Connect.

Danach schaltet die Entwicklung den TestFlight-Roboter ein (Variable
`IOS_TESTFLIGHT_ENABLED=true`) und prüft den ersten Lauf.

### 2.11 Der NAS zu Hause

Ein NAS ist ideal als **zweiter Ort für Kopien**. Für den laufenden Betrieb von
Korblo eignet er sich nicht.

**Sinnvoll und sicher**

- **Backups abholen**: Der NAS lädt einmal pro Woche die verschlüsselte
  Datenbank-Sicherung herunter und hebt z. B. 12 Wochen und 12 Monate auf.
  Er baut dafür nur Verbindungen **nach außen** auf; es muss kein Port am Router
  geöffnet werden.
- **Kopie vom Code**: eine regelmäßige Spiegelung des GitHub-Repos, falls das
  GitHub-Konto einmal gesperrt ist.
- **Archiv**: Rechnungen, Verträge, Apple-Schlüssel (`.p8`), verschlüsselter
  Export des Passwortmanagers, Markenunterlagen.
- **Zweite Kopie der Kopie**: Den Backup-Ordner verschlüsselt auf eine externe
  USB-Festplatte oder in einen zweiten Cloud-Speicher sichern. Ein NAS allein
  schützt nicht vor Brand, Diebstahl oder Erpressungssoftware.
- **Schnappschüsse** (falls der NAS das kann, etwa mit Btrfs oder ZFS): schützen
  gesicherte Dateien gegen versehentliches Löschen und Verschlüsseln.

**Davon rate ich ab**

- Den NAS aus dem Internet erreichbar machen (Portfreigabe, DynDNS, Fernzugriff
  des Herstellers wie QuickConnect). NAS-Geräte sind ein häufiges Ziel von
  Erpressungssoftware.
- App-Datenbank, Login oder Website auf dem NAS betreiben: Ein Heimanschluss
  hat wenig Upload, wechselnde IP-Adressen und Stromausfälle, und du wärst
  allein für Sicherheit und Datenschutz verantwortlich. Supabase und GitHub
  machen das zuverlässiger und für Korblo kostenlos bzw. günstig.
- Den NAS als „selbst gehosteten Runner“ für GitHub Actions nutzen: GitHub rät
  bei öffentlichen Repos davon ab, weil fremder Code auf deinem Gerät laufen könnte.
- Zugangsschlüssel unverschlüsselt auf dem NAS speichern, vor allem den
  Generalschlüssel und das Datenbank-Passwort.
- Korblo-Backups im selben freigegebenen Ordner wie Familienfotos ablegen.
  Ein eigener Ordner mit eigenem Benutzer ist sicherer.

**Grundschutz für den NAS**: Admin-Konto umbenennen oder deaktivieren, 2FA,
automatische Sicherheitsupdates, Festplatten-Gesundheitsprüfung und
E-Mail-Benachrichtigung einschalten, möglichst eine kleine USV
(Notstromversorgung).

**Fragen an dich zum NAS** stehen in
[`START_VORBEREITUNG.md`](START_VORBEREITUNG.md), Abschnitt 5.

### 2.12 Wenn etwas schiefgeht

| Was du siehst | Was es bedeutet | Was du tust |
| --- | --- | --- |
| Issue „Daily price update failed“ | Der Preis-Roboter ist gescheitert, die App zeigt die alten Preise weiter | Link im Issue öffnen, Entwickler/KI-Agent mit dem Link beauftragen; das Issue schließen, wenn es behoben ist (sonst kommen keine neuen Meldungen) |
| Issue „Weekly maintenance: Fehler oder Warnung“ | Wartung gescheitert oder ein Grenzwert erreicht (z. B. Datenbank über 350 MB) | Zusammenfassung im Lauf lesen; bei Datenbank-Warnung Supabase Pro einplanen |
| E-Mail von Supabase „project will be paused“ | eine Woche keine Datenbank-Aktivität | Supabase-Dashboard öffnen und das Projekt einmal aufrufen; prüfen, ob die Roboter noch laufen |
| E-Mail von Healthchecks.io | ein Roboter hat sich nicht gemeldet | GitHub → Actions: Ist der Roboter abgeschaltet („disabled“)? Dann **Enable workflow** klicken |
| Website nicht erreichbar | GitHub Pages oder Domain gestört | <https://www.githubstatus.com> prüfen; bei eigener Domain: Domain-Rechnung bezahlt? |
| Verdacht, dass ein Schlüssel öffentlich wurde | z. B. versehentlich in einen Chat kopiert | Schlüssel beim Anbieter sofort erneuern und das GitHub-Secret ersetzen |
