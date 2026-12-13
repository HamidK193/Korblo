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
  schon in der Gruppe, das Protokoll meldet „wartet“ (kein Fehler), und „iOS TestFlight extern“ reicht ihn alle
  zwei Stunden von selbst nach (geplanter Lauf, nur für Builds, die schon in der Gruppe liegen; intern gebliebene
  Builds bleiben intern). Von Hand geht dasselbe mit der Eingabe `pending_only`.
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

   Für die Karte (Standort & Radius, Meine Märkte, Markt-Seite) zusätzlich das Secret `GOOGLE_MAPS_ANDROID_API_KEY` setzen: Schlüssel für das „Maps SDK for Android“ aus Google Cloud, beschränkt auf das Paket `de.korblo.app` (SHA-1 der App-Signatur aus der Play Console); ohne ihn zeigt die App statt der Karte eine schlichte Fläche.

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

### Automatisch hochladen (interner Test)

`android-build.yml` lädt das Bundle nach dem Bau selbst in den **internen Test**, wenn das Secret
`PLAY_SERVICE_ACCOUNT_JSON` gesetzt ist. Das **erste** Bundle muss von Hand hochgeladen werden.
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
- Karte: erledigt am 11.12.2026. Google-Cloud-Projekt „Korblo Play“, Schlüssel „Maps Platform API Key“
  nur für Android-App `de.korblo.app` mit der App-Signatur oben und nur für „Maps SDK for Android“;
  als Secret `GOOGLE_MAPS_ANDROID_API_KEY` hinterlegt. Rechnungskonto ist verknüpft (Karte im
  Handy ist bei Google kostenlos).
- Google-Anmeldung in der Android-App: erledigt am 11.12.2026. Android-OAuth-Client „Korblo Android
  (Play)“ im Google-Cloud-Projekt „Preisfuchs“ für `de.korblo.app` mit dem SHA-1 der App-Signatur.
  Die App meldet sich weiter mit der Web-Client-ID an (`GOOGLE_WEB_CLIENT_ID`).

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
