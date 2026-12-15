# App Store und Google Play einrichten

Stand: 08.12.2026. Zwei Apps: die iPhone-App (`ios/`, SwiftUI) geht in den App Store, die
Android-App (`mobile/`, Expo) zu Google Play. Es gibt keinen Mac, deshalb bauen kostenlose
Cloud-Server beide Apps.

| | iPhone-App | Android-App |
|---|---|---|
| Konto | Apple Developer Program, 99 €/Jahr | Google Play Console, einmalig 25 $ |
| Gebaut auf | Codemagic (500 Mac-Minuten/Monat gratis) oder GitHub (`ios-testflight.yml`, Mac-Minuten zählen zehnfach) | GitHub, Linux (`android-build.yml`, Minuten zählen einfach) |
| Testen | TestFlight auf dem iPhone | geschlossener Test bei Google Play |

**Nie Schlüssel, Passwörter oder `.p8`-Dateien in den Chat oder ins Repo.** Sie gehören nur in
die Secrets von GitHub bzw. Codemagic.

## 1. Apple

Der ganze Weg bis zur Veröffentlichung im App Store mit fertigen Texten, Datenschutz-Etikett
und Prüfer-Notiz: `docs/APP_STORE_RELEASE.md`.

1. **Anmelden:** am einfachsten in der App „Apple Developer“ auf dem iPhone (Ausweis-Scan).
   Als **Einzelperson** anmelden, das gilt bei Apple auch für Einzelunternehmer. Die
   Freischaltung kann bis zu 48 Stunden dauern.
2. **Team-ID** notieren: developer.apple.com/account → Mitgliedschaft.
3. **Bundle-ID anlegen:** Certificates, Identifiers & Profiles → Identifiers → „+“ → App IDs →
   App → explizite Bundle-ID `de.korblo.app`, Beschreibung „Korblo“.
4. **App anlegen:** App Store Connect → Apps → „+“ → Neue App: iOS, Name „Korblo“,
   Sprache Deutsch, Bundle-ID `de.korblo.app`, SKU `korblo-ios`.
5. **API-Schlüssel:** App Store Connect → Benutzer und Zugriff → Integrationen → App Store
   Connect API. Beim ersten Mal „Zugriff anfordern“. Dann Team-Schlüssel „+“, Name
   „Korblo CI“, Rolle **Admin**. Notieren: Schlüssel-ID und Aussteller-ID (Issuer ID). Die
   `.p8`-Datei lässt sich **nur einmal** herunterladen; gut aufheben.
6. **TestFlight:** In der App unter TestFlight eine interne Gruppe anlegen und sich selbst
   hinzufügen. Interne Tests brauchen keine Prüfung durch Apple.

### Werte für die Cloud-Server

| Name | Wert |
|---|---|
| `ASC_KEY_ID` | Schlüssel-ID aus Schritt 5 |
| `ASC_ISSUER_ID` | Aussteller-ID aus Schritt 5 |
| `ASC_KEY_P8_BASE64` | Inhalt der `.p8`-Datei als Base64: `base64 -w0 AuthKey_XXXX.p8` |
| `APPLE_TEAM_ID` | Team-ID aus Schritt 2 |

- **GitHub:** Settings → Secrets and variables → Actions → New repository secret, die vier
  Werte oben. Unter „Variables“ `IOS_TESTFLIGHT_ENABLED` = `true`. Supabase-Werte sind schon
  da (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
- **Codemagic:** codemagic.io → mit GitHub anmelden → **persönliches Konto** (kein Team, sonst
  keine Gratis-Minuten) → Add application → GitHub → `Preisfuchs` → `codemagic.yaml`.
  In der App unter Environment variables die Gruppe `korblo_ios` mit den vier Werten oben
  plus `SUPABASE_URL` und `SUPABASE_ANON_KEY` (öffentliche Werte, wie bei der Website) anlegen,
  jeweils als „Secure“.

### Bauen

- Codemagic: „Start new build“ → Workflow „iPhone-App zu TestFlight“. Oder ein Tag pushen:
  `git tag ios-testflight-$(date +%Y%m%d-%H%M) && git push origin --tags`.
- GitHub (Reserve): Actions → iOS TestFlight → Run workflow.
- Ein Build dauert etwa 15–20 Minuten, danach verarbeitet Apple ihn noch einige Minuten.
- **Build-Nummern zählen 1, 2, 3 … (Betreiberentscheidung 13.12.2026).** In TestFlight und in der App
  (Profil, Rechtliches) steht „Version 1.0.1 (1)“, danach „1.0.1 (2)“. Die Nummer zählt über alle Versionen
  weiter und beginnt bei einer neuen Version nicht wieder bei 1 („1.0.1 (7)“ → „1.1.0 (8)“). Sie kommt aus App
  Store Connect: höchste einfache Build-Nummer der App plus 1 (`ios/scripts/marketing_version.py
  --build-number`). Die alten Datumsnummern (`261212.2047`, Version 1.0) zählen nicht mit.
  - Bricht ein Lauf vor dem Hochladen ab, ist die Nummer nicht verbraucht; der nächste Lauf nimmt sie. Antwortet
    Apple nicht, bricht der Lauf ab, statt eine Ersatznummer zu raten.
  - Läufe auf GitHub warten aufeinander (`concurrency: ios-testflight`). Baut Codemagic gleichzeitig, lehnt Apple
    den zweiten Upload mit derselben Nummer ab; dann den Lauf neu starten.
  - Version 1.0.1 statt 1.0: In Version 1.0 liegen die Datumsnummern, eine „1“ wäre dort niedriger als sie.
    TestFlight braucht keine passende App-Store-Version. Für die spätere Veröffentlichung muss die
    App-Store-Version aber so heißen wie der Build; das Skript benennt deshalb die offene Version 1.0 in 1.0.1
    um (Texte und Bilder der Store-Seite bleiben, eingereicht wird dabei nichts).

### Externe Tester und öffentlicher Link (seit 13.12.2026)

Freunde und Bekannte testen als **externe Tester**: Sie brauchen keinen Zugriff auf das Entwicklerkonto, dafür
prüft Apple jeden Build kurz vorher (Beta-Prüfung; die erste dauert bis zu einem Tag, spätere meist Minuten).

- Gruppe „Freunde & Familie“ in TestFlight mit **öffentlichem Link** (höchstens 100 Tester, Feedback an). Wer
  den Link öffnet, wird Tester. Der Link steht in App Store Connect unter TestFlight → Gruppe; er steht
  absichtlich in keiner Datei, weil das Repository öffentlich ist.
- Einzelne Adressen: ins Secret `TESTFLIGHT_TESTERS` schreiben (eine je Zeile), dann Actions → „iOS TestFlight
  extern“ → Run workflow. Apple schickt die Einladung, sobald ein Build freigegeben ist.
- Jeder neue Build aus `ios-testflight.yml` geht automatisch in die Gruppe und zur Beta-Prüfung (Job `external`;
  mit der Eingabe `external` = aus bleibt der Build intern). Über Codemagic gebaute Builds gehen nicht
  automatisch hinaus; dafür „iOS TestFlight extern“ mit Build-Nummer und Version starten.
- **Apple prüft je Version nur einen Build zur selben Zeit.** Kommt ein zweiter Build, während der erste noch auf
  die Beta-Prüfung wartet, lehnt Apple die Einreichung ab („Another build is in review“). Der Build liegt dann
  schon in der Gruppe, das Protokoll meldet „wartet“ (kein Fehler), und „iOS TestFlight extern“ reicht ihn per
  Zeitplan von selbst nach. Seit dem 14.12.2026 nimmt das Nachreichen den neuesten verarbeiteten Build, auch wenn
  er die Gruppe nie erreicht hat (bei 1.0.1 (3) verarbeitete Apple länger als die 60 Minuten des Jobs `external`),
  legt ihn in die Gruppe und reicht ihn ein, sobald Apple keinen früheren Build derselben Version mehr prüft.
  Ein Build, der mit `external` = aus bewusst intern bleiben soll, geht damit beim nächsten Nachreichen ebenfalls
  hinaus, wenn er der neueste ist. Das Nachreichen läuft alle zwei Stunden zu Minute 23. Ausgelöst wird es seit dem 13.12.2026 vom
  Zeitgeber der Koordination (systemd-Timer `korblo-ausloeser` auf dem Koordinationsrechner, alle 10 Minuten,
  Skript `~/.config/korblo/zeitplan/ausloeser.py`): Ist ein Lauf fällig und seit dem Fälligkeitszeitpunkt keiner
  gestartet, startet er ihn mit `pending_only=true`. Grund: GitHub startet geplante Läufe in diesem Repository
  viele Stunden verspätet und meist nur einmal am Tag; der Zeitplan im Workflow bleibt als Rückfall, doppelte
  Läufe schaden nicht. Der Handweg ist nur noch Ersatz, falls der Zeitgeber ausfällt:
  `gh workflow run ios-testflight-external.yml --ref main -f pending_only=true`.
- Alles steckt in `ios/scripts/testflight_external.py` und ist wiederholbar: Es ergänzt nur, was fehlt
  (Beta-Beschreibung, Kontakt für die Prüfung aus dem Impressum der Website, Gruppe, Text „Was testen“).
  `dry_run` liest nur. Das Protokoll zeigt nur Anzahlen und Zustände, nie Adressen, Kontakt oder den Link; den
  Link gibt der Lauf nur verschlüsselt aus (Eingabe `link_key`: öffentlicher Schlüssel als PEM, base64).

## 2. Google Play

1. **Konto:** play.google.com/console/signup, Kontotyp **persönlich**, 25 $. Google prüft den
   Ausweis.
2. **Android-Handy bestätigen:** Persönliche Konten müssen einmal mit einem echten
   Android-Handy (ab Android 10, nicht gerootet) bestätigen: Play-Console-App installieren,
   mit demselben Google-Konto anmelden, „Bestätigen“. Ein geliehenes Handy reicht (z. B. aus
   der Familie; danach das Konto dort wieder abmelden). Der Betreiber hat selbst kein
   Android-Handy (Stand 10.12.2026).
3. **App anlegen:** Name „Korblo“, Sprache Deutsch, App, kostenlos.
4. **Upload-Schlüssel:** liegt auf dem Linux-Rechner unter
   `~/.config/korblo/android-upload/` (`upload.p12` und `password.txt`, Alias `upload`,
   gültig bis 2056). **Sichern**, z. B. im Passwort-Manager. Ohne ihn kann man keine
   Updates hochladen; zurücksetzen geht nur über den Google-Support. In GitHub eintragen:

   ```bash
   gh secret set ANDROID_UPLOAD_KEYSTORE_BASE64 --body "$(base64 -w0 ~/.config/korblo/android-upload/upload.p12)"
   gh secret set ANDROID_UPLOAD_KEYSTORE_PASSWORD < ~/.config/korblo/android-upload/password.txt
   ```

   Die Karte (Standort & Radius, Markt-Seite) braucht keinen Schlüssel (MapLibre mit OpenFreeMap-Kacheln, seit 0.0.10).

5. **Bauen:** Actions → Android build → Run workflow. Das Ergebnis `korblo-android-<Nr>`
   enthält `app-release.aab`.
6. **Interner Test (Familie, sofort):** Testen → Interner Test → Tester als E-Mail-Liste
   (Gmail-Adressen der Familie) → neues Release → `.aab` hochladen, Play App Signing annehmen →
   „Link zur Teilnahme“ kopieren und verschicken. Tester öffnen den Link auf dem Handy,
   tippen „Teilnehmen“ und installieren Korblo aus dem Play Store. Keine Prüfung durch Google,
   bis zu 100 Tester. Zählt **nicht** für die 14-Tage-Pflicht unten.
7. **Geschlossener Test:** Testen → Geschlossener Test → Tester als E-Mail-Liste (Google-Konten)
   → neues Release → `.aab` hochladen. Die von Google verwaltete App-Signatur („Play App
   Signing“) annehmen.
8. **Pflicht für neue persönliche Konten:** Mindestens **12 Tester** müssen **14 Tage am Stück**
   im geschlossenen Test angemeldet bleiben. Erst danach lässt sich der Zugang zur
   Produktion beantragen. Deshalb den Test so früh wie möglich starten.

### Geschlossener Test mit 12 Testern – Vorschlag (13.12.2026, noch nicht gestartet)

**Vorschlag, nichts eingereicht, niemand eingeladen.** Der Start hängt an der Entscheidung des Betreibers
(Frage 4 in `docs/MONETARISIERUNG.md`, Abschnitt 6).

**Gilt die Regel für uns?** Ja. Google verlangt sie von persönlichen Konten, die nach dem 13.11.2023
angelegt wurden ([Google-Hilfe](https://support.google.com/googleplay/android-developer/answer/14151465)):
Beim Antrag auf Zugang zur Produktion müssen mindestens **12 Tester** im geschlossenen Test angemeldet
sein, und zwar **in den 14 Tagen davor ohne Unterbrechung**. Unser Konto ist laut Schritt 1 **persönlich**
und wurde im Dezember 2026 angelegt. Über die API lässt sich das Anlegedatum nicht abfragen, über die
Play Console schon (Einstellungen → Entwicklerkonto). Lehnt Google den Antrag ab, beginnt der Test mit
denselben Testern von vorn.

**Stand in der Play Console:** Jede App hat von Anfang an den geschlossenen Track
**„Geschlossener Test – Alpha“** (API-Name `alpha`). Bisher ging jedes Bundle nur in den internen Test
(0.0.1 bis 0.0.9). Im Alpha-Track liegt also noch kein Release, und es sind keine Tester eingetragen.
Von hier aus lässt sich das nicht live prüfen, weil das Dienstkonto nur als GitHub-Secret existiert.

**Ablauf**

| Schritt | Wer | Wie |
|---|---|---|
| Testergruppe anlegen | Betreiber | Google-Gruppe, siehe Schritt 1 unten |
| Gruppe und Land im Alpha-Track eintragen | Betreiber | Play Console, Schritt 2 |
| App-Inhalte vollständig | Betreiber | Play Console, Schritt 3 (der geschlossene Test wird von Google geprüft, der interne nicht) |
| Release in den Alpha-Track | **Upload-Weg** | Actions → Android build → `track: alpha`. Baut eine neue Version, startet sie im Emulator und lädt sie hoch |
| Prüfung abwarten, Link verschicken | Betreiber | Schritte 4–5 |
| Updates während des Tests | **Upload-Weg** | weitere Läufe mit `track: alpha`; jedes Release wird kurz geprüft |
| Antrag auf Produktion nach 14 Tagen | Betreiber | Schritt 6, Entwurf der Antworten vom Chat Apps & Domain |

- **Version:** die neueste Version, die den Emulatortest bestanden hat. Kommt das Ja vor 0.0.10, kann der
  Betreiber 0.0.9 ohne neuen Bau übernehmen (Interner Test → Release 0.0.9 → Menü „Release
  übernehmen“, englisch „Promote release“ → Geschlossener Test – Alpha). Dann läuft die Frist früher an. 0.0.10 kommt danach über
  `track: alpha` nach.
- **Google-Gruppe statt E-Mail-Liste:** Mit einer E-Mail-Liste muss der Betreiber jede Adresse selbst in
  der Play Console eintragen. Bei der Gruppe tritt jeder selbst bei, und die Einladung lässt sich einfach
  weiterleiten. Die Mitgliederliste sehen nur die Gruppenmanager. Gruppen-Adressen könnte auch die API
  setzen (`edits.testers`), das lohnt sich aber für einen einmaligen Eintrag nicht.
- **Was der Upload-Weg nicht kann:** Gruppe anlegen, Länder wählen, App-Inhalte ausfüllen, den Link zur
  Teilnahme erzeugen, die Produktion beantragen.
- **Puffer:** 15 bis 20 Leute einladen, damit auch dann noch 12 übrig sind, wenn jemand austritt. Ob das
  Konto des Betreibers selbst mitzählt, sagt Google nicht. Deshalb besser nicht einrechnen.
- Der interne Test bleibt daneben bestehen (schnelle Builds ohne Prüfung für den Betreiber).

**Schritte für den Betreiber (nach seinem Ja)**

1. **Gruppe anlegen:** groups.google.com → „Gruppe erstellen“ → Name „Korblo Tester“, Adresse z. B.
   `korblo-tester@googlegroups.com`. Einstellungen: „Wer kann suchen“ = Jeder im Web, „Wer kann beitreten“ =
   Jeder kann beitreten, „Wer kann Mitglieder sehen“ = Gruppenmanager, „Wer kann posten“ = Gruppeninhaber.
2. **Alpha-Track einrichten:** Play Console → Korblo → Testen → Geschlossene Tests → „Geschlossener Test –
   Alpha“ → Verwalten. Im Tab **Tester** „Google Groups“ wählen, die Gruppenadresse eintragen und als
   Feedback-Adresse `hallo@korblo.de` angeben. Im Tab **Länder/Regionen** Deutschland wählen. Speichern.
3. **App-Inhalte prüfen:** Play Console → Richtlinien und Programme → App-Inhalte. Alle Punkte müssen erledigt sein:
   Datenschutzerklärung, App-Zugriff mit Test-Konto (siehe oben), Werbung „nein“, Altersfreigabe,
   Zielgruppe, Datensicherheit (mit dem Nachtrag Karte). Dann dem Chat Apps & Domain Bescheid geben,
   damit er mit `track: alpha` baut, oder 0.0.9 selbst übernehmen (siehe Version).
4. **Prüfung abwarten:** Play Console → Veröffentlichungsübersicht. Steht dort „Änderungen zur Prüfung
   senden“, klicken. Die Prüfung dauert meist Stunden, selten mehrere Tage.
5. **Einladen:** Ist das Release freigegeben, unter Alpha → Tester den „Link zur Teilnahme“ kopieren
   (`https://play.google.com/apps/testing/de.korblo.app`). Ihn mit dem Gruppenlink
   (`https://groups.google.com/g/korblo-tester`) in die Einladung unten setzen und an 15–20 Leute mit
   Android-Handy schicken. Das Dashboard zeigt, wie viele Tester angemeldet sind und seit wie vielen Tagen.
6. **Produktion beantragen:** Frühestens am 15. Tag mit mindestens 12 durchgehend angemeldeten Testern:
   Dashboard → „Zugriff auf Produktion beantragen“ → Fragebogen. Er fragt nach dem Testablauf, den
   Rückmeldungen und der Bereitschaft der App. Die Antworten entwirft der Chat Apps & Domain. Google
   prüft bis zu etwa 7 Tage.

**Einladung zum Weiterleiten** (Platzhalter in spitzen Klammern ersetzen)

> Hallo! Ich habe eine App gebaut: **Korblo** vergleicht Lebensmittelpreise in deiner Nähe. Damit sie bei
> Google Play für alle erscheinen darf, braucht sie mindestens 12 Testerinnen und Tester, die 14 Tage am
> Stück dabeibleiben. Machst du mit? Du brauchst nur ein Android-Handy.
>
> 1. Auf dem Handy der Testgruppe beitreten. Nimm das Google-Konto, mit dem du im Play Store angemeldet
>    bist: <Gruppenlink>
> 2. Diesen Link öffnen und „Tester werden“ tippen: <Link zur Teilnahme>
> 3. Korblo über den Link auf derselben Seite aus dem Play Store installieren.
>
> Wichtig: Bitte **14 Tage angemeldet bleiben**, also nicht austreten und die App nicht löschen. Öffne
> Korblo in der Zeit **regelmäßig, am besten ein paarmal pro Woche**: Preise suchen, deinen Standort
> einstellen, einen Korb anlegen. Korblo ist noch im Test, manche Preise fehlen oder sind älter. Wenn dir
> etwas auffällt, schreib mir oder an hallo@korblo.de. Danke!

### Automatisch hochladen (interner Test)

`android-build.yml` lädt das Bundle nach dem Bau selbst in den **internen Test**, wenn das Secret
`PLAY_SERVICE_ACCOUNT_JSON` gesetzt ist. Mit der Auswahl `track: alpha` beim Start geht es stattdessen in
den geschlossenen Test (siehe oben). Das **erste** Bundle muss von Hand hochgeladen werden.
Vorher startet der Job `smoke` das Bundle im Android-Emulator (`android-screenshots.yml`,
`scripts/play_screenshots.py`); stürzt die App ab, geht nichts zu Google Play. Die dabei
aufgenommenen Store-Screenshots liegen im Artefakt `play-screenshots`.

1. console.cloud.google.com → neues Projekt „Korblo Play“ → APIs & Dienste → Bibliothek →
   **Google Play Android Developer API** aktivieren.
2. IAM & Verwaltung → Dienstkonten → „Dienstkonto erstellen“: `korblo-play-upload`, keine Rollen →
   im Dienstkonto Schlüssel → Schlüssel hinzufügen → **JSON** → Datei wird heruntergeladen.
3. Play Console → Nutzer und Berechtigungen → Neue Nutzer einladen → E-Mail des Dienstkontos
   (`…@….iam.gserviceaccount.com`) → App-Berechtigungen: Korblo → „Apps für Test-Tracks
   veröffentlichen“ und „Test-Tracks verwalten“ → Nutzer einladen.
4. Auf dem Linux-Rechner: `gh secret set PLAY_SERVICE_ACCOUNT_JSON < ~/Downloads/<datei>.json`, danach
   die JSON-Datei löschen (nie ins Repo, nie in den Chat).

### Ergebnis der Play-Richtlinien-Prüfung (10.12.2026)

Geprüft mit dem Skill `play-policy-insights` (`.claude/skills/`), Status „Prüfen“, kein Verstoß.

- Berechtigungen: Mikrofon, „über anderen Apps einblenden“, alter Speicherzugriff und genauer
  Standort sind per `android.blockedPermissions` entfernt. Korblo fragt nur den **ungefähren
  Standort** ab (Betreiberentscheidung 10.12.2026); übrig bleiben ungefährer Standort, Kamera,
  Internet und Vibration.
- **App-Zugriff für Prüfer** (App-Inhalte → App-Zugriff): Anmeldung nur per E-Mail-Code. Für Googles
  Prüfer ein Test-Konto mit festem Code anlegen (Supabase → Authentication → Test-OTP), Zugang dort
  eintragen und die Funktionen hinter der Anmeldung nennen: Kassenbon, Preis melden, Korrektur,
  gemeinsame Listen.
- **Konto löschen:** in der App unter Profil → Konto; Web-Link für die Play Console:
  `https://korblo.de/support/` (Abschnitt „Wie lösche ich mein Konto?“). `delete_my_account` löscht
  den Eintrag in `auth.users`.
- **Datensicherheit** (Vorschlag des Skills, vor dem Ausfüllen mit `docs/PRIVACY_DATA_FLOW.md`
  abgleichen): E-Mail-Adresse, Name, Nutzer-ID, Geräte-ID (Mitteilungen), Fotos (Preisschild,
  Korrektur, Kassenbon), Kaufverlauf (Kassenbon), ungefährer Standort (Marktsuche, nicht mit dem
  Konto verknüpft). Alles für App-Funktionen, nichts für Werbung, keine Weitergabe an Dritte.
- **Datensicherheit, Nachtrag Karte – vom Betreiber in der Play Console zu ändern** (Vorschlag vom
  13.12.2026, nichts eingereicht). Ort: Play Console → App-Inhalte → Datensicherheit → Bearbeiten. Grund:
  Die Karte (Standort, Meine Märkte, Markt-Seite) nutzt seit 11.12.2026 das Maps SDK for Android. Es erhebt
  laut Google selbst Geräte- und SDK-Daten, Absturzberichte, die IP-Adresse, eine pseudonyme
  Maps-SDK-Kennung und Kartenbewegungen
  ([Google-Angaben](https://developers.google.com/maps/documentation/android-sdk/play-data-disclosure)).
  Zusätzlich zu den Angaben oben eintragen:

  | Kategorie → Datentyp | Erhoben | Geteilt | Zweck | Erforderlich |
  |---|---|---|---|---|
  | App-Infos und -Leistung → Absturzprotokolle | ja | nein | Analysen | ja |
  | App-Infos und -Leistung → Diagnosedaten | ja | nein | Analysen | ja |
  | App-Aktivitäten → App-Interaktionen | ja | nein | App-Funktionen, Analysen | ja |
  | Geräte- oder andere IDs (schon für Mitteilungen angegeben) | ja | nein | zusätzlich Analysen | ja |

  Bei allen: bei der Übertragung verschlüsselt, nicht nur kurzzeitig verarbeitet. „Geteilt: nein“, weil
  Google die Daten als Anbieter des eingebauten Kartendienstes erhebt; wer ganz vorsichtig sein will, kreuzt
  „geteilt“ an, das schadet nicht. Beim ungefähren Standort ändert sich nichts: Die Karte nutzt keine
  „Mein Standort“-Ebene und zeigt nur das gewählte PLZ-Gebiet.

### Vor der ersten Prüfung (beide Stores)

- Datenschutzerklärung als Link (korblo.de), Angaben zur Datensicherheit bzw.
  App-Datenschutz, Altersfreigabe, Zielgruppe, Hinweis auf Werbung (Anzeigen nur
  gekennzeichnet, siehe `docs/MONETARISIERUNG.md`).
- DSA-Händlerstatus bestätigen (Adresse und Kontakt werden in der EU angezeigt), Steuer- und
  Bankdaten: siehe `docs/GEWERBE_ANMELDUNG.md`.
- Fingerabdrücke (öffentlich, Play Console → App-Signatur, Stand 11.12.2026):
  App-Signatur (Google) SHA-1 `39:71:12:17:80:8E:70:91:1D:7D:A8:2E:82:AB:83:B8:99:C2:AB:C0`,
  Upload-Schlüssel SHA-1 `AD:E7:E3:6A:55:E5:D7:80:56:2C:C5:1D:AC:2D:A4:92:DD:C5:82:A8`.
- Karte: seit 0.0.10 (13.12.2026) OpenStreetMap über MapLibre mit den freien Kacheln von OpenFreeMap
  (kein Schlüssel, kein Rechnungskonto, gewerbliche Nutzung erlaubt, Nennung „OpenFreeMap © OpenMapTiles,
  © OpenStreetMap-Mitwirkende“ unter der Karte und auf „Datenquellen“). Bis 0.0.9 Google Maps; im Play-Build
  blieb die Karte grau (Test Betreiber 13.12.). Das Secret `GOOGLE_MAPS_ANDROID_API_KEY` und der Schlüssel
  „Maps Platform API Key“ im Projekt „Korblo Play“ werden nicht mehr gebraucht und können weg.
- Google-Anmeldung in der Android-App: erledigt am 11.12.2026. Android-OAuth-Client „Korblo Android
  (Play)“ im Google-Cloud-Projekt „Preisfuchs“ für `de.korblo.app` mit dem SHA-1 der App-Signatur.
  Die App meldet sich weiter mit der Web-Client-ID an (`GOOGLE_WEB_CLIENT_ID`).
  Zustimmungsbildschirm (Google Auth Platform → Zielgruppe) seit 15.12.2026 „In Produktion“; vorher „Test“ mit
  0 Testnutzern, dadurch scheiterte jede Google-Anmeldung. Datenzugriff braucht keine Überprüfung, Branding ist ungeprüft.

## Play-Store-Eintrag (Texte und Grafiken)

Grafiken: `docs/brand/play/korblo-play-icon-512.png` (App-Symbol) und
`docs/brand/play/korblo-play-feature-1024x500.jpg` (Vorstellungsgrafik).

- **App-Name:** Korblo
- **Kurzbeschreibung (max. 80):** Supermarktpreise vergleichen, Einkaufsliste teilen, beim Einkauf sparen.
- **Vollständige Beschreibung (max. 4000):**

```text
Mit Korblo siehst du, in welchem Supermarkt dein Einkauf in deiner Nähe am günstigsten ist.

Gib deine Postleitzahl und einen Umkreis ein. Korblo vergleicht Preise für Lebensmittel und Alltagsprodukte bei Märkten wie Aldi, Lidl, Rewe, Edeka, Kaufland, Penny, Netto und Norma.

WAS KORBLO KANN
• Produkte suchen oder den Barcode scannen
• Preise mehrerer Märkte nebeneinander sehen
• Einkaufsliste anlegen und sehen, welcher Markt für die ganze Liste am günstigsten ist
• Listen mit Familie oder Mitbewohnern teilen
• Preisalarm setzen, wenn ein Produkt günstiger wird
• Kassenbon fotografieren und Preise beitragen – die Texterkennung läuft auf deinem Handy
• Falsche Preise mit einem Tipp melden

EHRLICHE PREISE
Jeder Preis ist eine Beobachtung mit Datum. So siehst du immer, wie aktuell eine Angabe ist. Korblo zeigt keine Live-Preise und garantiert keine Filialpreise. Die Reihenfolge der Märkte richtet sich nur nach dem Preis und ist nicht käuflich.

DATEN UND DATENSCHUTZ
Korblo nutzt freie Quellen wie Open Prices, Open Food Facts und OpenStreetMap sowie Beiträge der Community. Dein Standort wird nur ungefähr verwendet. Fotos von Kassenbons löschen wir spätestens 30 Tage nach der Prüfung.

Korblo ist neu und wächst mit jeder Preismeldung. Fragen und Ideen: support@korblo.de
```
