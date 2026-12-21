# Korblo Plus: RevenueCat und Abo-Produkte einrichten (Schritte A5, B1, B2)

Stand: 21.12.2026 · **Anleitung für den Betreiber, Entwurf.** Diese Datei pflegt der Chat „Monetarisierung“.
Fahrplan: `docs/MONETARISIERUNG.md`, Abschnitt „Fahrplan bis zur ersten Einnahme“.

**Erst ausführen, wenn der Betreiber den Fahrplan freigegeben hat.** Anmeldungen und Verträge macht nur der
Betreiber. Bei abweichenden Menünamen die verlinkte Anleitung des jeweiligen Stores verwenden.

**Preise für Deutschland.** Das Monatsabo kostet 1,99 €, das Jahresabo regulär 12,99 €. Berechtigte Neukunden
können 14 Tage kostenlos testen. Bei Abschluss mit dem Gründerangebot innerhalb der ersten drei Monate nach
dem Start kostet das erste bezahlte Jahr 9,99 €. Die reguläre Verlängerung kostet 12,99 € pro Jahr.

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
| Regulärer Preis (Ausgangsland Deutschland) | 1,99 € | 12,99 € |
| Verfügbarkeit | Deutschland (weitere Länder erst nach Absprache) | ebenso |
| Anzeigename (Deutsch) | Korblo Plus – Monat | Korblo Plus – Jahr |
| Beschreibung (Deutsch, max. 45 Zeichen) | Familie, mehr Körbe, unbegrenzte Alarme | ebenso |
| Familienfreigabe | **aus** | **aus** |

3. Bei **beiden** Abos unter „Abo-Preise“ ein **Einführungsangebot** anlegen: Typ „Kostenlos“, Dauer
   **2 Wochen**, Länder wie oben, ohne Enddatum.
4. **Informationen für die Prüfung:** ein Screenshot der Plus-Seite mit Kauf-Knopf (kommt aus dem
   TestFlight-Build) und dieser Hinweis:
   > Korblo Plus erweitert Gruppen (bis 6 Personen, 3 Gruppen), mehrere live geteilte Körbe und unbegrenzte
   > Preisalarme. Preisvergleich und Suche bleiben kostenlos. Zum Testen: mit beliebiger E-Mail anmelden
   > (Code per Mail) oder das Testkonto in den App-Prüfungsinformationen nutzen.
5. Das **erste** Abo kann nur **zusammen mit einer neuen App-Version** zur Prüfung. Beim Einreichen der
   Version unter „In-App-Käufe und Abonnements“ beide Abos auswählen. Das macht Apps & Domain mit deiner
   Zustimmung (Fahrplan E2).

**Gründerangebot für `plus_jahr`.** In den Abopreisen einen Angebotscode für neue Abonnenten anlegen.
Deutschland, Vorauszahlung (**Pay up front**), ein Jahr zu **9,99 €** und automatische Verlängerung wählen.
Bei der Frage zur Kombination mit dem Einführungsangebot **Ja** wählen. Berechtigte Personen erhalten dann
zuerst 14 Tage Probe, danach das rabattierte Jahr und bei der nächsten Verlängerung den regulären Jahrespreis
von 12,99 €. Die Codes so befristen, dass nur Abschlüsse innerhalb der ersten drei Monate nach dem Start
möglich sind. Bei der Befristung die von Apple dafür angezeigte Zeitzone berücksichtigen.

Im Sandbox-Test den Code im angemeldeten Korblo-Konto einlösen. Im Kaufdialog müssen Laufzeit, erste Abbuchung
und Verlängerung korrekt stehen. Anschließend die Zuordnung zum selben Korblo-Konto im SDK nach Kauf und
Wiederherstellung prüfen. Die Anzeige des Gründerangebots setzt einen bestandenen Test dieses Ablaufs voraus.
[Apple zur Einrichtung von Angebotscodes](https://developer.apple.com/help/app-store-connect/manage-subscriptions/set-up-subscription-offer-codes/)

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
2. **Basisplan `monat`:** automatisch verlängernd, Abrechnungszeitraum 1 Monat, Preis Deutschland **1,99 €**.
   Kulanzzeitraum und Kontopause bleiben auf der Voreinstellung. Länder wie bei Apple. Aktivieren.
3. **Basisplan `jahr`:** automatisch verlängernd, 1 Jahr, **12,99 €**. Aktivieren.
4. Bei **jedem** Basisplan ein **Angebot `test14`** anlegen:
   - Berechtigung: „Neukunden-Akquisition – hat dieses Abo noch nie gehabt“
   - eine Phase: **kostenloser Testzeitraum, 14 Tage**
   - Aktivieren
5. Beschreibung und Vorteile (Deutsch): wie bei Apple.

**Gründerangebot für `jahr`.** Ein separates Angebot für Neukunden mit der Kennung `gruender` für Deutschland
anlegen. In Phase 1 gelten 14 Tage Probe. In Phase 2 werden **9,99 € einmalig für zwölf Monate** eingezogen.
Anschließend verlängert sich das Abo zum regulären Basisplanpreis von **12,99 € pro Jahr**. Der Android-Client
muss bei Auswahl des Gründerangebots das passende Store-Angebot verwenden, wenn gleichzeitig `test14`
angeboten wird. Drei Monate nach dem Start das Gründerangebot für neue Abschlüsse deaktivieren und den
regulären Basisplan mit `test14` weiterführen. Den Ablauf vorher mit einem Lizenz-Testkonto prüfen.
[Google Play zu Basisplänen und Angebotsphasen](https://support.google.com/googleplay/android-developer/answer/12154973)

### 3b. RevenueCat mit Google verbinden

1. In **Google Cloud** (Projekt „Korblo Play“ gibt es schon) diese zwei APIs aktivieren: „Google Play Android
   Developer API“ und „Google Play Developer Reporting API“.
2. **Dienstkonto** anlegen, Name „revenuecat“, ohne Rollen in Google Cloud. Einen **JSON-Schlüssel**
   erzeugen und herunterladen.
3. Play Console → **Nutzer und Berechtigungen** → die E-Mail des Dienstkontos einladen. Rechte für die App
   Korblo:
   - „App-Informationen ansehen“
   - „Finanzdaten ansehen“
   - „Bestellungen und Abos verwalten“
4. RevenueCat → **Apps → Play Store** hinzufügen: Name „Korblo Android“, Paket `de.korblo.app`, JSON-Schlüssel
   hochladen. Bis Google die Rechte freischaltet, können **bis zu 36 Stunden** vergehen [W]. Fehlermeldungen
   am ersten Tag sind normal.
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
| Plus-Seite zeigt Preise aus dem Store, „14 Tage kostenlos“ bei Berechtigung | ☐ | ☐ |
| Regulärer Abo-Kauf wird vom SDK dem angemeldeten Korblo-Konto zugeordnet | ☐ | ☐ |
| Gründerangebot zeigt Probe, erstes Jahr 9,99 € und Verlängerung zu 12,99 € im Kaufdialog | ☐ | ☐ |
| Nach Ende der Aktion wird für neue Abschlüsse der reguläre Jahrespreis angezeigt | ☐ | ☐ |
| SDK bestätigt „Käufe wiederherstellen“ nach Neuinstallation mit demselben Konto | ☐ | ☐ |
| Kauf oder Wiederherstellung unter anderem Korblo-Konto überträgt die Berechtigung nicht | ☐ | ☐ |
| `my_plus()` erteilt aufgrund des Sandbox-Kaufs keine Berechtigung mit Quelle `abo` | ☐ | ☐ |

Im Sandbox- bzw. Testbetrieb laufen Abos stark verkürzt: Ein Monat dauert dort nur Minuten [W]. Das ist kein
Fehler.

### Serverprüfung und kontrollierter Produktionskauf

Lokal mit synthetischen Testereignissen arbeiten. Die lokale Testantwort der RevenueCat API bestätigt einen
Produktionskauf, während die Anwendung dieselben Serverregeln wie im Betrieb ausführt. Folgende Abläufe prüfen:

- Das Konto der bestätigten UUID erhält von `my_plus()` Quelle `abo`. Ein fremdes Konto erhält diese
  Berechtigung nicht. Beide Apps und die Website erkennen den Status nach erneutem Laden im berechtigten Konto.
- Kündigung beendet den Zugang erst nach Ablauf. Erstattung oder Entzug entfernt den Abo-Zugang nach bestätigt
  geändertem Store-Status. Andere gültige Freigaben werden weiterhin berücksichtigt.
- Gruppenmitglieder erhalten die korrekten Plus-Grenzen. Dasselbe synthetische Ereignis kann ohne doppelte
  Auswirkungen wiederholt verarbeitet werden.

Echte Abbuchung und eine damit erzeugte Serverberechtigung `abo` erst im ausdrücklich freigegebenen,
kontrollierten Produktionskauf abnehmen.
