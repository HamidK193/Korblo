# iPhone-App in den App Store bringen

Stand: 11.12.2026. Das Apple-Developer-Konto ist angelegt. Die Bau-Strecke gibt es schon
(`ios/scripts/testflight.sh`, genutzt von `.github/workflows/ios-testflight.yml` und
`codemagic.yaml`). Es fehlen nur die Apple-Schlüssel und die Angaben im App Store Connect.
Grundlagen und Konto-Einrichtung: `docs/STORES.md`, Abschnitt 1.

Der Weg: **Apple-Webseiten einrichten → Schlüssel in GitHub → Build zu TestFlight → auf dem
eigenen iPhone testen → App-Store-Seite ausfüllen → zur Prüfung einreichen.**

**Nie `.p8`-Dateien, Schlüssel-IDs mit Datei oder Passwörter in den Chat oder ins Repo.**

## 1. Apple-Webseiten (etwa 20 Minuten, im Browser)

| Was | Wo | Ergebnis |
|---|---|---|
| Team-ID | developer.apple.com/account → Mitgliedschaftsdetails | 10 Zeichen, z. B. `AB12CD34EF` |
| Bundle-ID | developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → „+“ → App IDs → App | explizit `de.korblo.app`, Beschreibung „Korblo“, keine Zusatzfunktionen anhaken |
| App anlegen | appstoreconnect.apple.com → Apps → „+“ → Neue App | iOS, Name „Korblo“, Primärsprache Deutsch, Bundle-ID `de.korblo.app`, SKU `korblo-ios`, voller Zugriff |
| API-Schlüssel | App Store Connect → Benutzer und Zugriff → Integrationen → App Store Connect API → Team-Schlüssel „+“ | Name „Korblo CI“, Rolle **Admin**. Notieren: Schlüssel-ID und Issuer-ID. `.p8` **nur einmal** herunterladbar |
| Verträge | App Store Connect → Business (früher „Verträge, Steuern, Bankdaten“) | Für eine kostenlose App reicht der Standardvertrag. Für Plus später den Vertrag für kostenpflichtige Apps samt Bank- und Steuerdaten (`docs/START_LISTE.md`) |
| DSA-Händlerstatus | App Store Connect → Business → „Digital Services Act“ | Ohne Angabe ist die App in der EU nicht erhältlich. Als Gewerbe: „Händler“, Adresse, Telefon und E-Mail werden im EU-Store angezeigt (`docs/GEWERBE_ANMELDUNG.md`) |

Wenn der Name „Korblo“ beim Anlegen schon vergeben ist: „Korblo – Preisvergleich“ nehmen, der
Name auf dem Homescreen bleibt „Korblo“ (`CFBundleDisplayName`).

## 2. Schlüssel in GitHub eintragen (Linux-Rechner, 2 Minuten)

Die `.p8`-Datei liegt nach dem Herunterladen meist in `~/Downloads/AuthKey_<SCHLÜSSEL-ID>.p8`.
Zuerst sicher ablegen (wie den Android-Upload-Schlüssel), dann eintragen:

```bash
mkdir -p ~/.config/korblo/apple && chmod 700 ~/.config/korblo/apple
mv ~/Downloads/AuthKey_*.p8 ~/.config/korblo/apple/
cd ~/projects/Preisfuchs
gh secret set ASC_KEY_ID          # Schlüssel-ID eintippen, Enter
gh secret set ASC_ISSUER_ID       # Issuer-ID eintippen, Enter
gh secret set APPLE_TEAM_ID       # Team-ID eintippen, Enter
gh secret set ASC_KEY_P8_BASE64 --body "$(base64 -w0 ~/.config/korblo/apple/AuthKey_*.p8)"
gh variable set IOS_TESTFLIGHT_ENABLED --body true
```

Liegt die `.p8` auf einem anderen Gerät: GitHub → Repository → Settings → Secrets and variables →
Actions → „New repository secret“, Name `ASC_KEY_P8_BASE64`, als Wert den **ganzen Dateiinhalt**
einfügen (die `.p8` mit dem Editor öffnen, alles markieren und kopieren, samt
`-----BEGIN PRIVATE KEY-----`). Das Build-Skript nimmt Base64 und Dateiinhalt.

`VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY` sind schon gesetzt. Die `.p8` zusätzlich im
Passwort-Manager sichern; geht sie verloren, einfach einen neuen Schlüssel anlegen.

## 3. Ersten Build zu TestFlight schicken

```bash
gh workflow run ios-testflight.yml --ref main
gh run watch "$(gh run list --workflow ios-testflight.yml -L 1 --json databaseId -q '.[0].databaseId')"
```

Oder im Browser: GitHub → Actions → „iOS TestFlight“ → Run workflow. Dauer etwa 15–20 Minuten,
danach verarbeitet Apple den Build noch 5–30 Minuten. Die Build-Nummer zählt
1, 2, 3 … (siehe „Versionsnummern“), die Version ist `1.0.1` (`MARKETING_VERSION` in `ios/project.yml`).

Signierung: Xcodes automatische Signierung braucht ein registriertes iPhone („Your team has no
devices“, erster Lauf 11.12.2026). Deshalb erzeugt der Build mit `codemagic-cli-tools` über den
API-Schlüssel ein **Vertriebszertifikat** und ein **App-Store-Profil** und signiert manuell. Der
private Schlüssel des Zertifikats ist das Secret `APPLE_CERTIFICATE_KEY`; die Sicherung liegt auf dem
Linux-Rechner unter `~/.config/korblo/apple/distribution-cert-key.pem` (mit in den Passwort-Manager).
Geht er verloren: in developer.apple.com das alte Vertriebszertifikat widerrufen, neuen Schlüssel
erzeugen (`openssl genrsa -traditional 2048`) und als Secret setzen. Schlägt ein Lauf fehl, das Log an
Claude geben: `gh run view --log-failed`.

Mac-Minuten: Das Repo ist seit 11.12.2026 öffentlich, GitHub-Actions-Minuten (auch macOS) sind damit
gratis. Codemagic bleibt Reserve; dort in der Gruppe `korblo_ios` zusätzlich `APPLE_CERTIFICATE_KEY` anlegen.

**Erster erfolgreicher Upload:** 11.12.2026, Build `261211.2009` (Version 1.0.0). Apple warnte
(ITMS-90725): Ab **April 2027** müssen Uploads mit dem iOS-27-SDK (Xcode 27) gebaut sein. Seit
11.12.2026 laufen `ios-testflight.yml` und `ios-checks.yml` deshalb auf dem GitHub-Image `xcode-27`
mit `Xcode_27.2`.

### Versionsnummern (automatisch)

- **Build-Nummer:** fortlaufend 1, 2, 3 … über alle Versionen hinweg (Betreiberentscheidung 13.12.2026),
  angezeigt als „Version 1.0.1 (1)“. `ios/scripts/marketing_version.py --build-number` nimmt die höchste einfache
  Build-Nummer aus App Store Connect plus 1; die Datumsnummern der Version 1.0 (`JJMMTT.HHMM`) zählen nicht.
  Regeln und Sonderfälle: `docs/STORES.md`, Abschnitt „Bauen“.
- **Version** (im App Store sichtbar): `ios/scripts/marketing_version.py` fragt bei jedem Build App
  Store Connect. Ist eine Version noch offen (in Vorbereitung, in Prüfung, abgelehnt), bekommt der
  Build genau deren Nummer, alle Test-Builds landen also in derselben Version. Ist die letzte Version
  schon freigegeben, zählt der Build die letzte Stelle hoch (1.0 → 1.0.1) und legt die neue Version
  in App Store Connect gleich an. Die Version dort muss man also nicht mehr von Hand ändern.
- **Größerer Sprung** (z. B. 1.1.0 für neue Funktionen): Actions → iOS TestFlight → Run workflow →
  Feld „version“ ausfüllen. Untergrenze ist `MARKETING_VERSION` in `ios/project.yml`.

## 4. Auf dem eigenen iPhone testen

1. App Store Connect → Korblo → TestFlight → Interne Tests → „+“ Gruppe „Betreiber“ → sich selbst
   hinzufügen. Interne Tests brauchen keine Prüfung.
2. Auf dem iPhone die App **TestFlight** aus dem App Store laden, Einladung per E-Mail öffnen,
   Korblo installieren.
3. Prüfen: Start ohne Konto, PLZ und Radius, Suche, Produkt, Liste, Barcode-Scan, Kassenbon,
   Anmeldung mit E-Mail-Code, Preis melden, Konto löschen (Profil → Konto).
4. Familie (externe Tester, bis 10 000): Gruppe unter „Externe Tests“, braucht eine kurze
   Beta-Prüfung durch Apple (meist unter 24 Stunden). Öffentlicher Link möglich.

## 5. App-Store-Seite ausfüllen

App Store Connect → Korblo → Distribution → iOS-App **1.0**.

### Texte (Deutsch)

- **Name (max. 30):** Korblo
- **Untertitel (max. 30):** Supermarktpreise vergleichen
- **Werbetext (max. 170, jederzeit änderbar):** Finde heraus, welcher Supermarkt in deiner Nähe für deinen Einkauf am günstigsten ist – mit Einkaufsliste, Preisalarm und Barcode-Scan.
- **Schlüsselwörter (max. 100, ohne Leerzeichen):**
  `preisvergleich,supermarkt,einkaufsliste,lebensmittel,angebote,sparen,barcode,kassenbon,preisalarm`
  Keine Marken- oder App-Namen (Apple-Richtlinie 2.3.7), Wörter aus Name und Untertitel zählen
  ohnehin.
- **Beschreibung (max. 4000):**

```text
Mit Korblo siehst du, in welchem Supermarkt dein Einkauf in deiner Nähe am günstigsten ist.

Gib deine Postleitzahl und einen Umkreis ein. Korblo vergleicht Preise für Lebensmittel und Alltagsprodukte bei Märkten wie Aldi, Lidl, Rewe, Edeka, Kaufland, Penny, Netto und Norma.

WAS KORBLO KANN
• Produkte suchen oder den Barcode scannen
• Preise mehrerer Märkte nebeneinander sehen
• Einkaufsliste anlegen und sehen, welcher Markt für die ganze Liste am günstigsten ist
• Einkaufsliste per Link teilen
• Preisalarm setzen, wenn ein Produkt günstiger wird
• Kassenbon fotografieren und Preise beitragen – die Texterkennung läuft auf deinem iPhone
• Falsche Preise mit einem Tipp melden

EHRLICHE PREISE
Jeder Preis ist eine Beobachtung mit Datum. So siehst du immer, wie aktuell eine Angabe ist. Korblo zeigt keine Live-Preise und garantiert keine Filialpreise. Die Reihenfolge der Märkte richtet sich nur nach dem Preis und ist nicht käuflich.

DATEN UND DATENSCHUTZ
Korblo nutzt freie Quellen wie Open Prices, Open Food Facts und OpenStreetMap sowie Beiträge der Community. Für die Marktsuche reicht deine Postleitzahl, sie bleibt auf deinem iPhone. Fotos von Kassenbons löschen wir spätestens 30 Tage nach der Prüfung. Ein Konto ist nur für Preismeldungen und Preisalarme nötig.

Korblo ist neu und wächst mit jeder Preismeldung. Fragen und Ideen: support@korblo.de
```

### Weitere Felder

| Feld | Wert |
|---|---|
| Support-URL | `https://korblo.de/support/` |
| Marketing-URL | `https://korblo.de/` |
| Datenschutz-URL (App-Informationen) | `https://korblo.de/datenschutz/` |
| Copyright | `2026 <Vor- und Nachname bzw. Firmenname>` |
| Kategorie | Primär **Shopping**, sekundär **Essen und Trinken** |
| Preis | Kostenlos, alle Länder oder nur Deutschland/Österreich/Schweiz (Betreiber entscheidet; die Preise gelten nur für Deutschland) |
| Exportkonformität | erledigt: `ITSAppUsesNonExemptEncryption = false` in `ios/project.yml` |
| Inhaltsrechte | „Enthält keine Inhalte Dritter, für die Rechte fehlen“: Ja, Rechte geklärt (offene Lizenzen, Nennung auf „Datenquellen“) |

### Screenshots

Pflicht ist ein Satz für das **6,9-Zoll-iPhone** (1320 × 2868 oder 1290 × 2796 Pixel, hochkant,
3 bis 10 Bilder); kleinere Größen leitet Apple davon ab. Kein iPad nötig, die App läuft nur auf
dem iPhone (`TARGETED_DEVICE_FAMILY: "1"`).

Der Betreiber hat ein **iPhone 17 Pro Max** (6,9 Zoll, 1320 × 2868): Screenshots direkt in der
TestFlight-App machen (Seitentaste + Lauter) und unverändert hochladen. Vorher Mitteilungen
ausblenden (Fokus „Nicht stören“), volle Akku-Anzeige ist nicht nötig.

Vorschlag für die Bilder: Start mit Angeboten, Suche „Milch“, Produkt mit Preisen je Markt,
Liste mit günstigstem Markt, Barcode- oder Kassenbon-Scan.

### App-Datenschutz („Datenschutz-Etikett“)

App Store Connect → Korblo → App-Datenschutz. Abgeglichen mit
`ios/Preisfuchs/Resources/PrivacyInfo.xcprivacy` und `docs/PRIVACY_DATA_FLOW.md`:

- **Tracking:** Nein. Keine Werbe- oder Analyse-SDKs.
- Gesammelte Daten, jeweils Zweck **App-Funktionalität**, kein Tracking:

| Kategorie bei Apple | Datentyp | Mit Identität verknüpft |
|---|---|---|
| Kontaktinformationen | E-Mail-Adresse | Ja |
| Kontaktinformationen | Name (nur bei „Mit Google fortfahren“: Supabase übernimmt den Namen aus dem Google-Konto, seit Build 1.0.1 (3)) | Ja |
| Kennungen | Nutzer-ID | Ja |
| Nutzerinhalte | Fotos oder Videos (Preisschild, Korrektur, Kassenbon) | Ja |
| Nutzerinhalte | Andere Nutzerinhalte (Preismeldungen, Korrekturen) | Ja |
| Käufe | Kaufverlauf (Kassenbon) | Ja |
| Standort | Ungefährer Standort („Meinen Standort verwenden“, seit Build 1.0.1 (2)) | Nein |

**Standort: „Ungefährer Standort“ angeben (seit 13.12.2026).** „Meinen Standort verwenden“ fragt den
ungefähren Standort einmal ab (`NSLocationDefaultAccuracyReduced`, `kCLLocationAccuracyReduced`), Apples
`CLGeocoder` rechnet ihn in eine Postleitzahl um. Der Standort selbst geht nie an Korblo. Die Postleitzahl geht
aber wie bei der Eingabe von Hand mit der Marktsuche an den Korblo-Server und steht dort einige Tage in den
Zugriffsprotokollen. Eine Postleitzahl ist nach Apples Einteilung ein ungefährer Standort, deshalb steht er
vorsichtshalber im Etikett: Zweck App-Funktionalität, nicht mit der Identität verknüpft, kein Tracking.
„Genauer Standort“ bleibt aus. So im Fragebogen (App Store Connect → Korblo → App-Datenschutz → Bearbeiten
bei „Datentypen“):

1. „Standort“ aufklappen, **Ungefährer Standort** ankreuzen (nicht „Genauer Standort“), „Sichern“.
2. Bei „Ungefährer Standort“ auf „Einrichten“: Zweck nur **App-Funktionalität**.
3. „Sind die … Daten mit der Identität des Benutzers verknüpft?“ → **Nein**.
4. „Werden die … Daten zu Tracking-Zwecken verwendet?“ → **Nein**.
5. Oben rechts **Veröffentlichen**.

**Name: neu mit der Anmeldung über Apple und Google (13.12.2026).** Apple liefert keinen Namen (die App fragt nur
die E-Mail-Adresse ab), Google schon: Supabase speichert ihn im Konto. Im Fragebogen unter „Kontaktinformationen“
zusätzlich **Name** ankreuzen, Zweck **App-Funktionalität**, mit der Identität verknüpft **Ja**, Tracking **Nein**,
dann **Veröffentlichen**. Die übrigen Angaben bleiben (E-Mail-Adresse und Nutzer-ID gab es schon).

Ändert sich die App (z. B. Push oder Plus), Etikett und `PrivacyInfo.xcprivacy` gemeinsam anpassen.

### Altersfreigabe

Fragebogen: überall „Nein“ bzw. „Keine“. Nutzer können Fotos und Preise einsenden, die vor der
Veröffentlichung geprüft werden (`docs/MODERATION.md`); es gibt keinen Chat und keine offenen
Profile. Erwartetes Ergebnis: **4+**.

### Informationen für die App-Prüfung

- **Anmeldung erforderlich:** Nein anhaken. Vergleich, Suche und Liste gehen ohne Konto.
- **Notiz an Apple (Englisch, Prüfer sprechen meist kein Deutsch):**

```text
Korblo compares grocery prices in Germany. No account is needed for search, price comparison and the shopping list. Enter any German postal code (e.g. 70173 Stuttgart) when asked for a location.

An account is optional and only needed to submit prices, receipts and price alerts. Sign-in works with a one-time 6-digit code sent to any email address you enter; no password is needed. Account deletion: Profile > Konto > Konto löschen.

Prices are dated observations from open data (Open Prices, Open Food Facts) and user reports, not live prices. Receipt text recognition runs on device (Vision framework).
```

- **Kontakt:** Name, Telefon, E-Mail des Betreibers (nur für Apple sichtbar).

## 6. Einreichen und veröffentlichen

1. Unter iOS-App 1.0 → „Build“ den getesteten TestFlight-Build auswählen.
2. **Veröffentlichung der Version:** „Manuell veröffentlichen“, damit der Start-Zeitpunkt in der
   eigenen Hand bleibt.
3. „Zur Prüfung hinzufügen“ → „Zur Prüfung einreichen“. Prüfung meist 1–2 Tage.
4. Nach „Bereit zur Veröffentlichung“: „Diese Version veröffentlichen“. Die App erscheint nach
   einigen Stunden im Store.

### Drei Gratismonate für frühe Konten

Zum öffentlichen App-Start bekommen bestätigte Konten, die vor diesem Zeitpunkt angelegt wurden,
automatisch drei Kalendermonate Korblo Plus. Ein vor dem Start angelegtes Konto kann die Freigabe
ab seiner Bestätigung nutzen. Alle Freigaben enden zum gleichen Zeitpunkt drei Monate nach dem
Start in der Zeitzone Europe/Berlin. Bei einem kürzeren Zielmonat gilt dessen letzter Tag. Die
Gratismonate laufen automatisch ohne Abo, Abbuchung oder Kündigung aus.

Sobald der tatsächliche öffentliche Start feststeht, im Supabase SQL Editor die private Zeitmarke
mit einem ISO-8601-Zeitpunkt samt UTC-Versatz setzen. Den Platzhalter vor dem Ausführen ersetzen.

```sql
update private.plus_early_access
set launched_at = '<tatsächlicher öffentlicher Start mit UTC-Versatz>'::timestamptz
where id and launched_at is null
returning launched_at, valid_until;
```

Die Ausgabe bestätigt Start und Ende. Gibt das Update keine Zeile zurück, den bereits gesetzten
Wert in `private.plus_early_access` prüfen. Anschließend den Plus-Status mit einem bestätigten
frühen Konto und einem Konto ab dem Stichtag prüfen. `my_plus()` zeigt die Gratiszeit als
persönliche Freigabe und liefert das Enddatum. Die offene Testphase und Store-Käufe werden
weiterhin über ihre eigenen Schalter gesteuert.

Vor der öffentlichen Verteilung den persönlichen Plus-Status und sein Enddatum auf iPhone,
Android und Web mit dem Release-Kandidaten prüfen. Beim Start die Registrierungskampagne auf
der Website beenden und die beiden Store-Buttons zu den veröffentlichten Store-Einträgen führen.
Die iPhone-App in App Store Connect hat die Apple-ID `6846186681`. Den Link zur öffentlichen
App-Store-Seite auf Erreichbarkeit prüfen, sobald Apple die App freigegeben hat.

### Store-Abos für Deutschland

Die Apple-Entwürfe `plus_monat` und `plus_jahr` liegen in der Abo-Gruppe „Korblo Plus“ mit deutschen
Anzeigetexten. Für die Abnahme gelten die am 29.12.2026 festgelegten regulären Bruttopreise **0,99 € pro Monat**
und **9,99 € pro Jahr**. Vor der ersten Einreichung Preise und gleiche Leistungsstufe für beide Laufzeiten
prüfen, die kostenlose Probe von zwei Wochen je Laufzeit kontrollieren und den Prüf-Screenshot aus dem
Kaufkandidaten ergänzen. Apple erlaubt eine Einlösung je Abo-Gruppe. Das erste Abo wird zusammen mit einer
neuen App-Version eingereicht. [Apple zu Einführungsangeboten](https://developer.apple.com/help/app-store-connect/manage-subscriptions/set-up-introductory-offers-for-auto-renewable-subscriptions/)

Bei ausbleibender fristgerechter Kündigung geht die Store-Probe in das bezahlte Abo zum gewählten Tarif über.
Vor der Verkaufsfreigabe den Übergang, die Preisangaben und die Kündigung im jeweiligen Store prüfen.
[Store-Anleitung](PLUS_STORE_ANLEITUNG.md)

## Automatische Prüfungen

| Wann | Was | Wo |
|---|---|---|
| Jeder TestFlight-Build, vor dem Upload | Datenschutz-Manifest im Paket, `ITSAppUsesNonExemptEncryption = false`, kein `NSAllowsArbitraryLoads`, Supabase-Host gesetzt, nur öffentlicher Schlüssel (`sb_publishable_`/anon), keine Schlüsseldateien im Paket | `ios/scripts/testflight.sh` |
| Montags und manuell (Linux, keine Mac-Minuten) | mobsfscan (Swift-Regeln, ATS), osv-scanner auf allen Swift-Paketen (supabase-swift samt Unterpaketen), Abgleich der „Required Reason“-APIs mit `PrivacyInfo.xcprivacy` | `security.yml`, Job `ios` |
| Vor jedem Einreichen, von Hand | Claude-Skill `app-store-review` (Apple-Richtlinien Stand 16.10.2026) über `ios/` laufen lassen | `.claude/skills/app-store-review` |
| Später | MobSF auf der fertigen `.ipa` (Binärprüfung), fastlane `precheck` für die Store-Texte | `docs/RESEARCH_REPOS_SKILLS.md` |

Erster Lauf 11.12.2026: mobsfscan nur Hinweise (kein Zertifikat-Pinning, keine Jailbreak-Erkennung;
für eine Preis-App ohne Zahlungsdaten bewusst nicht umgesetzt), keine bekannten Lücken in den 9
Swift-Paketen, Manifest vollständig. Apple prüft auf dem **iPhone 17 Pro Max und dem iPad Air**;
die App läuft auf dem iPad im iPhone-Modus und muss dort bedienbar sein.

## Offene Punkte vor dem Einreichen

- **Plus in der Testphase:** Betreiberentscheidung 11.12.2026: Solange getestet wird, hat jedes
  angemeldete Konto Plus; danach kommt die Bezahlschranke. Schalter auf dem Server
  (`public.plus_open_phase`, Workflow „Plus grants“ → `testphase-an` / `testphase-aus`, optional
  mit Enddatum). Die Plus-Seite bleibt bis dahin bei „Bald verfügbar“. Risiko: Apple lehnt
  Platzhalter manchmal ab (Richtlinie 2.1). Passiert das, den Kauf-Hinweis auf der Plus-Seite
  ausblenden. Für die Bezahlschranke braucht es In-App-Kauf (RevenueCat, `docs/START_LISTE.md`)
  und den Vertrag für kostenpflichtige Apps (Abschnitt 1).
- **E-Mail-Code für Prüfer:** Fordert Apple trotz Notiz ein Demo-Konto, ein Prüfer-Konto mit
  festem Code bauen (Supabase kennt Test-Codes nur für Telefonnummern, also eigene Lösung).
- **Push:** bleibt aus, bis APNs-Schlüssel und Versand auf dem Server fertig sind
  (`docs/START_LISTE.md`). Dann `aps-environment` ergänzen und das Datenschutz-Etikett um
  „Geräte-ID“ erweitern.
- **Screenshots:** mit dem eigenen iPhone 17 Pro Max, siehe oben.
