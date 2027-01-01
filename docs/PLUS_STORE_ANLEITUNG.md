# Korblo Plus: RevenueCat und Abo-Produkte einrichten (Schritte A5, B1, B2)

Tarifstand: 29.12.2026 · **Anleitung für den Betreiber, Entwurf.** Diese Datei pflegt der Chat „Monetarisierung“.
Fahrplan: `docs/MONETARISIERUNG.md`, Abschnitt „Fahrplan bis zur ersten Einnahme“.

**Erst ausführen, wenn der Betreiber den Fahrplan freigegeben hat.** Anmeldungen und Verträge macht nur der
Betreiber. Bei abweichenden Menünamen die verlinkte Anleitung des jeweiligen Stores verwenden.

**Preise für Deutschland.** Der reguläre Bruttopreis beträgt 0,99 € pro Monat oder 9,99 € pro Jahr.
Berechtigte Neukunden können 14 Tage kostenlos testen. Bei ausbleibender fristgerechter Kündigung setzt
sich das Abo zum gewählten Tarif kostenpflichtig fort.

Die drei Gratis-Monate für frühe Konten werden beim öffentlichen App-Start serverseitig als persönliche
Freigabe erteilt. Sie enden automatisch ohne Store-Abbuchung. Die Aktivierung steht im
[Release-Handbuch](APP_STORE_RELEASE.md#drei-gratismonate-für-frühe-konten).

Am 30.12.2026 waren beide Laufzeiten und die Probeangebote für Deutschland in App Store Connect und
in der Play Console als Verkaufsvorbereitung hinterlegt. In RevenueCat enthält `standard` beide Stores
und den Test Store. Die Zahlungsseite ist in den beiden App-Kandidaten umgesetzt. Vor der Verkaufsfreigabe
sind die Prüfungen unter [Store und SDK in der Sandbox](#store-und-sdk-in-der-sandbox) durchzuführen.

> **Nie in den Chat oder ins Repository:** `.p8`-Schlüssel, JSON-Schlüssel von Google-Dienstkonten,
> RevenueCat-Secret-Keys, das Webhook-Passwort. Sie gehören nur in RevenueCat, Supabase-Secrets bzw.
> GitHub-Secrets. Die öffentlichen SDK-Schlüssel von RevenueCat (`appl_…`, `goog_…`) sind für die Apps
> gedacht. Trotzdem als Secret übergeben, wie die Apps-Chats es festlegen.

Reihenfolge: **0 → 1 → 2 → 3 → 4.** Google (Teil 3) geht erst, wenn ein Android-Build mit Kauf-Code im
internen Test liegt (Fahrplan C2).

## 0. Voraussetzungen

| Was | Wo | Erledigt? |
|---|---|---|
| Vertrag für kostenpflichtige Apps aktiv, Bankkonto, Steuerformular (W-8BEN), DSA-Händlerstatus | App Store Connect → Business | ☐ |
| **Apple Small Business Program** und Wirksamkeitsdatum der reduzierten Provision bestätigen | [Apple Small Business Program](https://developer.apple.com/app-store/small-business-program/) | ☐ |
| Google-Zahlungsprofil (Händlerkonto) | Play Console → Einstellungen → Zahlungsprofil | ☐ |
| Umsatzsteuer-Frage geklärt (Steuerberatung bzw. Chat „Steuer“) | – | ☐ |

Für automatisch verlängernde Abos im EWR fallen bei Play Billing derzeit 10 % Servicegebühr und 5 %
Billing-Gebühr an. [Google Play Servicegebühren](https://support.google.com/googleplay/android-developer/answer/112622)

## 1. RevenueCat-Konto (A5, etwa 30 Minuten)

1. Auf **app.revenuecat.com** registrieren, am besten mit `hallo@korblo.de`. Kostenlos, solange der
   Abo-Umsatz unter etwa 2.500 $ im Monat liegt [W]. Eine Kreditkarte sollte dafür nicht nötig sein; falls
   doch, abbrechen und melden.
2. Projekt **„Korblo“** anlegen.
3. Unter Projekteinstellungen den **Vertrag zur Auftragsverarbeitung (DPA)** suchen und abschließen. Notieren,
   worauf sich RevenueCat bei der Übermittlung in die USA stützt (Data Privacy Framework bzw.
   Standardvertragsklauseln). Das gehört in die Datenschutzerklärung (`docs/PLUS_RECHTSTEXTE_ENTWURF.md`, 1b).
4. **Entitlement** anlegen: Kennung `plus`, Beschreibung „Korblo Plus“.
5. Unter **Project settings → General → Handling multiple app user IDs** für Käufe und Wiederherstellungen
   **Keep with original App User ID** wählen. Korblo verlangt vor jedem Kauf eine Anmeldung und verwendet die
   UUID des Korblo-Kontos als RevenueCat App User ID. Für die Wiederherstellung ist dasselbe Korblo-Konto
   erforderlich. Test- und Produktionsprojekt verwenden dieselbe Zuordnungsregel.
   [RevenueCat zur Konto-Zuordnung beim Wiederherstellen](https://www.revenuecat.com/docs/projects/restore-behavior)

## 2. Apple (B1 und B2, etwa 1 Stunde)

### 2a. Abo-Produkte in App Store Connect

App Store Connect → Apps → Korblo → **Monetarisierung → Abonnements**:

1. **Abo-Gruppe** anlegen: Referenzname „Korblo Plus“. Lokalisierung Deutsch: Anzeigename „Korblo Plus“.
2. In der Gruppe **zwei Abos** anlegen. Die Produkt-ID lässt sich **nie wieder verwenden**, auch nicht nach
   dem Löschen. Deshalb genau so schreiben und nichts „zum Probieren“ anlegen.

| | Monat | Jahr |
|---|---|---|
| Referenzname | Korblo Plus Monat | Korblo Plus Jahr |
| Produkt-ID | `plus_monat` | `plus_jahr` |
| Dauer | 1 Monat | 1 Jahr |
| Regulärer Bruttopreis (Deutschland) | 0,99 € | 9,99 € |
| Verfügbarkeit | Deutschland (weitere Länder erst nach Absprache) | ebenso |
| Anzeigename (Deutsch) | Korblo Plus – Monat | Korblo Plus – Jahr |
| Beschreibung (Deutsch, max. 45 Zeichen) | Familie, mehr Körbe, unbegrenzte Alarme | ebenso |
| Familienfreigabe | **aus** | **aus** |

3. Beide Laufzeiten auf dieselbe Leistungsstufe setzen. Unter „Abo-Preise“ für jedes Produkt ein
   kostenloses Einführungsangebot mit **2 Wochen** Laufzeit für Deutschland vorsehen. Apple gestattet
   pro Person eine Einlösung je Abo-Gruppe. Die Berechtigung vor der Anzeige der Probe aus dem Store
   prüfen. [Apple zu Einführungsangeboten](https://developer.apple.com/help/app-store-connect/manage-subscriptions/set-up-introductory-offers-for-auto-renewable-subscriptions/)
4. **Informationen für die Prüfung:** ein Screenshot der Plus-Seite mit Kauf-Knopf (kommt aus dem
   TestFlight-Build) und dieser Hinweis:
   > Korblo Plus erweitert Gruppen (bis 6 Personen, 3 Gruppen), mehrere live geteilte Körbe und unbegrenzte
   > Preisalarme. Preisvergleich und Suche bleiben kostenlos. Zum Testen: mit beliebiger E-Mail anmelden
   > (Code per Mail) oder das Testkonto in den App-Prüfungsinformationen nutzen.
5. Das **erste** Abo kann nur **zusammen mit einer neuen App-Version** zur Prüfung. Beim Einreichen der
   Version unter „In-App-Käufe und Abonnements“ beide Abos auswählen. Das macht Apps & Domain mit deiner
   Zustimmung (Fahrplan E2).

### 2b. RevenueCat mit Apple verbinden

1. App Store Connect → **Benutzer und Zugriff → Integrationen → In-App-Kauf** → Schlüssel erzeugen, Name
   „RevenueCat“. Die `.p8`-Datei lässt sich nur **einmal** herunterladen. Schlüssel-ID und Aussteller-ID
   (Issuer ID) notieren.
2. RevenueCat → Projekt Korblo → **Apps → App Store** hinzufügen: Name „Korblo iPhone“, Bundle-ID
   `de.korblo.app`. Die `.p8`-Datei, die Schlüssel-ID und die Issuer-ID hochladen bzw. eintragen.
3. RevenueCat zeigt eine **URL für die App Store Server Notifications**. In App Store Connect → Apps → Korblo →
   App-Informationen → „App Store Server Notifications“ diese URL für **Produktion und Sandbox** eintragen,
   Version 2.
4. RevenueCat → **Produkte**: `plus_monat` und `plus_jahr` importieren und dem Entitlement `plus` zuordnen.

## 3. Google Play (B1 und B2, etwa 1 Stunde plus Wartezeit)

Voraussetzung: Ein Build mit Kauf-Code (Abrechnungs-Berechtigung) ist im internen Test hochgeladen. Vorher
lässt die Play Console keine Abos anlegen [W].

### 3a. Abo in der Play Console

Play Console → Korblo → **Monetarisieren → Produkte → Abos** → „Abo erstellen“:

1. Produkt-ID **`plus`**, Name „Korblo Plus“. Die Produkt-ID ist endgültig.
2. **Basisplan `monat`:** automatische Verlängerung, Abrechnungszeitraum 1 Monat. Deutscher Endpreis **0,99 €**.
   Kulanzzeitraum und Kontosperre wie im bisherigen Plan auf der Voreinstellung belassen.
3. **Basisplan `jahr`:** automatische Verlängerung, Abrechnungszeitraum 1 Jahr. Deutscher Endpreis **9,99 €**.
4. Je Basisplan ein eigenes **Angebot `test14`** vorsehen. Als Berechtigung „Kundenakquisition“ mit
   „Hatte noch kein Abo“ wählen. Das Angebot hat eine kostenlose Phase von **14 Tagen**. Anschließend gilt
   der Preis des zugehörigen Basisplans. [Google Play zu Basis-Abos und Angeboten](https://support.google.com/googleplay/android-developer/answer/140504?hl=de)
5. Beschreibung und Vorteile auf Deutsch wie bei Apple. In der Vorschau die Endpreise einschließlich Steuern
   für den deutschen Store prüfen. Aktivitäten in der Play Console folgen dem freigegebenen Test- und
   Veröffentlichungsplan.

### 3b. RevenueCat mit Google verbinden

1. Im bestehenden **Google-Cloud-Projekt Preisfuchs** die „Google Play Android Developer API“ und die
   „Google Play Developer Reporting API“ aktivieren.
2. Ein eigenes **Dienstkonto** „Korblo RevenueCat“ mit einem **JSON-Schlüssel** verwenden.
3. In der Play Console unter **Nutzer und Berechtigungen** die Korblo-App dem Dienstkonto zuordnen.
   Katalogzugriff und Store-Präsenz werden für Korblo vergeben. Für die Kaufprüfung braucht RevenueCat zusätzlich
   „Finanzdaten, Bestellungen und Antworten aus der Kündigungsumfrage ansehen“ und „Bestellungen und Abos
   verwalten“ unter **Kontoberechtigungen**. Diese beiden Rechte gelten für das Play-Entwicklerkonto.
   [RevenueCat zur Kaufprüfung](https://www.revenuecat.com/docs/service-credentials/creating-play-service-credentials/troubleshooting)
4. Unter **Apps → Play Store** in RevenueCat das Paket `de.korblo.app` konfigurieren und den JSON-Schlüssel
   direkt hochladen. Prüfen, ob Katalog und Käufe validiert werden. Die Übernahme geänderter Play-Rechte
   kann laut RevenueCat bis zu 36 Stunden dauern. [RevenueCat zur Verbindung](https://www.revenuecat.com/docs/service-credentials/creating-play-service-credentials)
5. RevenueCat zeigt unter „Google developer notifications“ ein **Pub/Sub-Thema**. In der Play Console →
   Monetarisierungs-Einrichtung → Echtzeit-Entwicklerbenachrichtigungen dieses Thema eintragen und
   „Testbenachrichtigung senden“.
6. RevenueCat → Produkte: `plus:monat` und `plus:jahr` importieren und dem Entitlement `plus` zuordnen.
7. **Lizenz-Tester:** Play Console → Einstellungen → Lizenztests → eigene Gmail-Adresse und die der Familie
   eintragen. Diese Konten kaufen nur zum Schein, es wird nichts abgebucht.

## 4. RevenueCat fertig einstellen (B2, etwa 15 Minuten)

1. **Offering** mit der Kennung `standard` anlegen und als „Current“ markieren. Beide Apps fragen die Kennung
   `standard` ausdrücklich ab. Zwei Pakete zuordnen:
   - `$rc_monthly` → `plus_monat` (Apple) und `plus:monat` (Google)
   - `$rc_annual` → `plus_jahr` (Apple) und `plus:jahr` (Google)
2. **Webhook** im RevenueCat-Dashboard unter Integrations → Webhooks auf Produktion filtern und als Ziel
   `/functions/v1/plus-revenuecat-webhook` der Supabase-Projekt-URL wählen. Der Authorization-Header besteht
   aus `Bearer ` und dem in Supabase als `REVENUECAT_WEBHOOK_TOKEN` hinterlegten Zufallswert. Die Funktion
   bestätigt den Abo-Status anhand der RevenueCat REST API v2. Dafür braucht das Backend die Projekt-ID
   `REVENUECAT_PROJECT_ID` und einen projektspezifischen geheimen `REVENUECAT_V2_SECRET_KEY` mit der Berechtigung
   `customer_information:subscriptions:read`. Zugangsdaten ausschließlich über die Secret-Verwaltung setzen.
   Die Apps verwenden `/functions/v1/plus-refresh` für den Abgleich nach Kauf und Wiederherstellung. Das
   Backend veröffentlicht die bestätigte Berechtigung über `my_plus()` mit Quelle `abo`.
   [RevenueCat Webhooks](https://www.revenuecat.com/docs/integrations/webhooks) · [RevenueCat REST API v2](https://www.revenuecat.com/docs/api-v2)
3. **SDK-Schlüssel** (Projekteinstellungen → API Keys): den öffentlichen Apple-Schlüssel (`appl_…`) und den
   Google-Schlüssel (`goog_…`) an Apps & Domain geben, als GitHub-Secrets (Namen legt der Apps-Chat fest).
4. Initiale Käufe über das angemeldete SDK erfassen. Die optionale Einstellung **Track New Purchases from
   Server-to-Server Notifications** erst aktivieren, wenn die Identität aus Store- und SDK-Ereignissen im
   Test übereinstimmt. Die unter 2b und 3b eingerichteten Store-Benachrichtigungen bleiben für Statusänderungen
   aktiv. Serverrechte entstehen ausschließlich aus bestätigten Produktionskäufen. Sandbox-Käufe dienen zur
   Prüfung des Store-Dialogs und des SDK-Ablaufs, einschließlich Wiederherstellung und Konto-Zuordnung.
   [RevenueCat zu Store-Benachrichtigungen und Konto-Zuordnung](https://www.revenuecat.com/docs/projects/restore-behavior)

## 5. Prüfen (Fahrplan E1)

### Store und SDK in der Sandbox

| Test | iPhone (TestFlight, kostet nichts) | Android (Lizenz-Tester) |
|---|---|---|
| Plus-Seite zeigt deutsche Bruttopreise aus dem Store, 0,99 € pro Monat und 9,99 € pro Jahr | ☐ | ☐ |
| Beide Laufzeiten zeigen die 14 Tage Probe bei Berechtigung sowie Preis und Abrechnung nach der Probe | ☐ | ☐ |
| Das Store-Konto sieht nach bereits genutzter Probe den regulären Tarif | ☐ | ☐ |
| Abo-Verwaltung ist erreichbar. Bei rechtzeitiger Kündigung der Probe startet keine bezahlte Laufzeit. | ☐ | ☐ |
| Regulärer Abo-Kauf wird vom SDK dem angemeldeten Korblo-Konto zugeordnet | ☐ | ☐ |
| SDK bestätigt „Käufe wiederherstellen“ nach Neuinstallation mit demselben Konto | ☐ | ☐ |
| Kauf oder Wiederherstellung unter anderem Korblo-Konto überträgt die Berechtigung nicht | ☐ | ☐ |
| `my_plus()` erteilt aufgrund des Sandbox-Kaufs keine Berechtigung mit Quelle `abo` | ☐ | ☐ |

Im Sandbox- bzw. Testbetrieb laufen Abos stark verkürzt: Ein Monat dauert dort nur Minuten [W]. Das ist kein
Fehler.

### Kündigung und Ablauf

- **iPhone:** Einstellungen → eigener Name → Abonnements. Wenn die Probe nicht in ein bezahltes Abo übergehen
  soll, nennt Apple mindestens 24 Stunden Vorlauf. Für eine sofortige Kündigung und anteilige Erstattung in
  Deutschland verweist Apple auf seinen Support. [Apple zur Kündigung der Probe](https://support.apple.com/de-de/118428) · [Apple zu Deutschland](https://support.apple.com/de-de/108098)
- **Android:** Google Play → Profil → Zahlungen und Abos → Abos. Probe vor dem im Store angegebenen Ende
  kündigen, wenn keine bezahlte Fortsetzung gewünscht ist. Für bereits bezahlte Abos beschreibt Google
  den Zugang bis zum Ende des bezahlten Zeitraums. [Google Play zur Abo-Verwaltung](https://support.google.com/googleplay/answer/7018481?hl=de) · [Google zur Store-Probe](https://support.google.com/googleplay/android-developer/answer/12154973?hl=de)

### Serverprüfung und kontrollierter Produktionskauf

Lokal mit synthetischen Testereignissen arbeiten. Die lokale Testantwort der RevenueCat API bestätigt einen
Produktionskauf, während die Anwendung dieselben Serverregeln wie im Betrieb ausführt. Folgende Abläufe prüfen:

- Das Konto der bestätigten UUID erhält von `my_plus()` Quelle `abo`. Ein fremdes Konto erhält diese
  Berechtigung nicht. Beide Apps und die Website erkennen den Status nach erneutem Laden im berechtigten Konto.
- Für den Zugang nach Kündigung, Erstattung oder Entzug den bestätigten Store-Status und sein Enddatum anwenden.
  Andere gültige Freigaben sowie das eigenständige Ende der drei Gratis-Monate mitprüfen.
- Gruppenmitglieder erhalten die korrekten Plus-Grenzen. Dasselbe synthetische Ereignis kann ohne doppelte
  Auswirkungen wiederholt verarbeitet werden.

Echte Abbuchung und eine damit erzeugte Serverberechtigung `abo` erst im ausdrücklich freigegebenen,
kontrollierten Produktionskauf abnehmen.

## 6. Kontolöschung über den Support

1. Anfragen an [support@korblo.de](mailto:support@korblo.de) vertraulich bearbeiten.
   Den Löschwunsch und die Kontoinhaberschaft über die bestätigte Kontoadresse prüfen.
   Keine Passwörter oder Einmalcodes anfordern. Bei unklarer Zuordnung keine Daten löschen.
2. Vor der Löschung die Konto-ID und die bestätigte Adresse im geschützten Supportvorgang
   abgleichen. Die Konto-ID verbindet Korblo mit der App User ID für reguläre Store-Käufe.
   Bei einem bereits gelöschten Konto die Zuordnung gesondert klären. Keine Kundendaten
   in öffentlich einsehbare Tickets, Build-Protokolle oder das Repository aufnehmen.
3. Auf ein mögliches weiterlaufendes Store-Abo und die [Kündigungswege](#kündigung-und-ablauf)
   hinweisen. Die Löschung des Kontos kündigt weder das Apple- noch das Google-Abo.
   Die Kontolöschung bleibt auch ohne vorherige Kündigung möglich.
4. Die Selbstbedienung unter Profil → Konto → Konto löschen ruft `delete_my_account` auf.
   Bei Supportfällen den bestätigten Löschauftrag über den zuständigen Betreiber abwickeln.
   Die Kontolöschung entfernt die lokale Abo-Zuordnung in `private.plus_store_entitlements`.
   Einträge in `public.plus_grants` sind an die E-Mail-Adresse gebunden. Diese separat prüfen
   und die zugehörige manuelle Freigabe bei bestätigter Löschung entfernen.
5. Den zugehörigen [RevenueCat-Datensatz](https://www.revenuecat.com/docs/dashboard-and-metrics/customer-profile)
   anhand der verifizierten ID samt möglichen Aliasen prüfen. Für den Löschauftrag die
   zugeordneten Daten separat entfernen und den Abschluss im Dashboard prüfen. Die Abfrage
   „Get or Create Customer“ würde einen gelöschten Kunden erneut anlegen.
6. Das Ergebnis und noch offene Schritte getrennt bestätigen. Die für die Zuordnung
   erhobenen Daten nach Abschluss aus der Arbeitsablage entfernen.
