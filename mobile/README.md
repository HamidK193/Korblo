# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.

## Gruppen und Android App Links prüfen

`npm test -- --runInBand group-invitation join-household family-group basket-management basket-screen new-group-basket`
prüft Linkfilter, Anmeldung, Beitritt, Fehlermeldungen, Gruppenkörbe und Korbwechsel.

Die Geräteprüfung braucht einen Build mit dem neuen Intent-Filter und die passende Signatur in
`https://korblo.de/.well-known/assetlinks.json`. Für `de.korblo.app` ist der öffentliche Play-App-Signing-SHA-256
`D4:37:2A:45:F4:EC:67:D3:0A:0E:80:10:B4:6F:86:E7:38:09:1A:AB:C4:39:52:0A:A8:B3:8E:1C:9F:D3:28:F2`.
Quelle ist `generatedApks.list` der Play Developer API für Build 37, CI-Lauf 50675270745.

Auf Android 12 oder neuer lässt sich die Zuordnung mit `adb shell pm verify-app-links --re-verify de.korblo.app`
neu anstoßen und nach der Verifizierung mit `adb shell pm get-app-links de.korblo.app` prüfen.
Mit einem Testlink aus einer Testgruppe den Start bei geschlossener und laufender App,
den Beitritt nach Anmeldung, ein bestehendes Mitglied und einen abgelaufenen Link prüfen.
`https://korblo.de/app/` und ältere Einladungen unter diesem Pfad öffnen weiterhin die Website.

## Android Plus vorbereiten

Der Kaufpfad bleibt standardmäßig deaktiviert. Er braucht einen nativen Android-Build,
`EXPO_PUBLIC_PLUS_PURCHASES_ENABLED=true`, einen öffentlichen Android-Schlüssel in
`EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` und die serverseitige Freigabe `plus_purchase_enabled() = true`.
Expo Go, Web, Demo und Builds ohne natives Kaufmodul überspringen das SDK. Mit SDK-Schlüssel bleiben
Wiederherstellung und Abgleich bei pausiertem Verkauf verfügbar. Den Plus-Zugang bestätigt der
Server mit `my_plus()`. Die Variablen gehören erst zur Sandbox-Abnahme in einen isolierten Build.

Für die Paywall-Gestaltung im lokalen Expo-Entwicklungsserver `/plus` öffnen. Im abgemeldeten
Entwicklungsmodus zeigt `?paywallPreview=trial` gekennzeichnete Testtarife mit Probe und
`?paywallPreview=plans` Testtarife ohne Probe. Beide Vorschauen verwenden die echte Tarifansicht
mit Beispieldaten und simulieren die Schaltflächen lokal. Die reguläre Ansicht verwendet die
Store-Angebote des aktuellen Kontos, sobald der Kaufweg freigegeben ist.

RevenueCat erwartet das Offering `standard`, das Entitlement `plus` und die automatisch verlängernden
Play-Basispläne `plus:monat` und `plus:jahr`. In Google Play gehört zu jedem Basisplan das von Play auf
Neukundenberechtigung geprüfte Angebot `test14`. Die App bietet es an, wenn Google Play es für das Konto
liefert und unmittelbar nach 14 kostenlosen Tagen der reguläre Basispreis beginnt. Sonst verwendet sie
den verfügbaren regulären Basisplan. Sie zeigt den lokalisierten Store-Preis und übergibt genau die
angezeigte Option an Google Play. Zum deutschen Start gelten 0,99 € pro Monat und 9,99 € pro Jahr.

RevenueCat verwendet die kanonische Supabase-UUID. Für das Projekt muss Restore Behavior
„Keep with original App User ID“ gelten. Die App sendet zur Bestätigung ein leeres JSON-Objekt an
`POST /functions/v1/plus-refresh` mit dem verifizierten Benutzer-JWT. Die Funktion prüft die
RevenueCat-Kontozuordnung serverseitig und gibt das `my_plus()`-JSON zurück. Die App erkennt ein
Produktionsabo erst an `active: true` und `source: "abo"`. Sandbox-Käufe und ein ausstehender
Abgleich begründen keine Produktionsberechtigung. Der Knopf für einen erneuten Abgleich ruft nur
die Edge-Funktion auf. Store-Einrichtung, Webhook und Freigabe erfolgen separat.

### Google-Play-Lizenztest

Für die vollständige Korblo-App `android-build.yml` mit `play_sandbox=true`, `play_sandbox_format=aab`,
`play_sandbox_entry=app` und `upload=false` starten. Das signierte Bundle ist nach der Prüfung mit
`android-play-upload.yml` für den internen Play-Test geeignet. Die fertig installierte App öffnet die
Kaufprobe unter **Profil → Korblo Plus → Play-Kaufprüfung**. Der Zugang prüft die bestätigte Korblo-E-Mail
gegen `ANDROID_PLAY_SANDBOX_TESTER_EMAIL_SHA256`. Der Betreiber hinterlegt dort den kleingeschriebenen
SHA-256-Hexwert der normalisierten Google-Play-Lizenztester-Adresse. Im normalen Korblo-Verkauf bleibt
die Freigabe aus. Die Probe wertet den Sandbox-Beleg selbst aus und vergibt keinen Zugang über `my_plus()`.

Die Voreinstellung `play_sandbox_entry=standalone` erzeugt weiter ein eigenständiges, verschlüsseltes
Testpaket mit der Paket-ID `de.korblo.app`. `play_sandbox_certificate` erwartet ein öffentliches
RSA-Empfängerzertifikat im PEM-Format, als Base64 kodiert. Das Artefakt
`korblo-android-play-sandbox-<Buildnummer>` enthält das verschlüsselte Paket. Die Entschlüsselung verwendet
das passende, lokal gehaltene Schlüsselpaar.

- `play_sandbox_format=apk` erstellt `app-release.apk.cms` für die Direktinstallation auf einem Testgerät
  mit Google Play. Das APK trägt eine Debug-Signatur.
- `play_sandbox_format=aab` erstellt `app-release.aab.cms` mit Korblos Upload-Signatur. Das entschlüsselte
  Bundle ist für einen geschlossenen Play-Test mit den Lizenztestkonten bestimmt. Der Upload erfolgt
  über die Play Console. Das Testgerät installiert oder aktualisiert Korblo anschließend über Google Play.

- `ANDROID_PLAY_SANDBOX_RC_SDK_KEY` enthält den öffentlichen Google-Play-SDK-Schlüssel für das
  in RevenueCat verbundene Android-Produkt.
- Die Kaufprüfung zeigt nur verfügbare `test14`-Angebote aus `standard` für `plus:monat` (0,99 €)
  und in der vollständigen App auch `plus:jahr` (9,99 €). Pro Testkunde ist ein Kaufversuch
  vorgesehen. Die Kunden-ID lautet `korblo-play-sandbox-<Run-ID>`. Die eigenständige Kaufprobe
  öffnet den Monatstest direkt beim Start.
- Nach erneuter Anmeldung in der vollständigen App im selben Build **Testkauf wiederherstellen**
  wählen. Auch ohne lokalen Plus-Status prüft die Probe Lizenztestkonto, Kunden-ID, Play Store, Sandbox und Tarif.
  **Store-Status prüfen** liest lediglich den Status.
- Google Play muss das ausgewählte Google-Konto als Lizenztester kennen und beim Kauf die
  Test-Zahlungsart „always approves“ anbieten. Nach dem Testkauf zeigt die App die Plus-Berechtigung
  und den Sandbox-Status der synthetischen Kunden-ID.

[Google zur Lizenzprüfung](https://developer.android.com/google/play/billing/test)

## Sprachvorschau DE/EN/TR

`EXPO_PUBLIC_ENABLE_LANGUAGE_PREVIEW=true` zeigt **Profil → Sprache**. Der Android-Workflow setzt
den Schalter nur im uploadfreien Kandidatenlauf mit `language_preview=true`. System, Deutsch,
English und Türkçe sind pro Installation gespeichert. Korb, Suche und Eingabefelder bleiben beim
Sprachwechsel im bestehenden Navigator. Türkische Überschriften nutzen die Systemschrift.

Die Vorschau umfasst Tab-Namen, Einführung und Standortabfrage, zentrale Such- und Angebotszustände,
den Korbkopf und die Korbübersicht, Gruppen und Einladungen, Anmeldung, Konto, Profil und Hilfe.
Dazu kommen Korbplanung und Einkaufsmodus bis zum Abschluss, Kategorie- und Marktansichten,
Produktdetails, Preisalarme im Konto und auf dem Gerät, die Mitteilungseinstellungen, die
Plus-Übersicht und der Belegscan einschließlich Prüfung und bekannter Serverfehler.

Deutsch ist noch in Startdetails, einzelnen Kartenhinweisen, in Teilen der Korbfreigabe sowie
in Scanner, Preismeldung und Korrektur sichtbar. Gespeicherte Meldungen im Eingang und die Texte
von Push-Mitteilungen können weiterhin Deutsch enthalten. Unterkategorien,
Produkttypen, Einheiten und Suchaliase brauchen den gemeinsamen Katalogabgleich. Artikelbezeichnungen,
Zutaten, OCR-Text und offizielle Rechtstexte erscheinen in ihrer jeweiligen Originalsprache.
Preise, Beobachtungsdatum, PLZ, Suchzeichenfolge und selbst vergebene Namen behalten ihre Formate.

## Anmeldung und Darstellung prüfen

Ab der Integration vom 01.01.2027 bieten beide Apps unter „Profil“ → „Anmelden“ →
„Mit E-Mail fortfahren“ auch „Mit Passwort anmelden“ für bestehende Konten an. Die Auswahl
sendet keinen Einmalcode. Ein Konto entsteht weiterhin nur über die vorhandenen
Registrierungswege. Die Apps speichern kein Passwort. Plus bleibt eine serverseitige
Berechtigung des angemeldeten Kontos.

Der Android-UX-Lauf prüft ohne Zugangsdaten den Wechsel zwischen Code und Passwort.
Bei dunklem Android-System erscheinen zusätzlich Profilaufnahmen mit „Dunkel“, „Hell“
und „Automatisch“. Auf Geräten mit herstellerspezifischer Farbkorrektur den Kontrast
der Wortmarke auf der Startseite und die drei Profiloptionen zusätzlich kontrollieren.

## Direktanzeige in Android-Angeboten prüfen

`EXPO_PUBLIC_ENABLE_OFFER_AD_PREVIEW=true npx expo start` zeigt im Android-Entwicklungsmodus
eine gekennzeichnete **Testanzeige**. Öffne Angebote mit mindestens zehn geladenen Treffern
als bestätigter Gast oder mit einem bestätigten Konto ohne persönliches und Gruppen-Plus.
Die Karte steht in der Liste nach Produkt 8 und im Raster nach der vierten Zeile.

Für eine freigegebene Direktbuchung liegt die einzige Produktionskampagne in
`src/lib/offer-ad.ts`. Sie ist standardmäßig leer. Ein Eintrag braucht `enabled`,
eine stabile ID aus Buchstaben, Ziffern, Bindestrichen oder Unterstrichen, Anbieter, Text
und zwei UTC-Zeitpunkte im ISO-Format, etwa `2027-01-01T10:00:00Z`. Der Start ist inklusive,
das Ende exklusiv. Der Meldebutton öffnet den Korblo-Support mit der Kampagnen-ID im Betreff.
