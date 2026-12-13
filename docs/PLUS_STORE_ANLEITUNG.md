# Korblo Plus: RevenueCat und Abo-Produkte einrichten (Schritte A5, B1, B2)

Stand: 13.12.2026 · **Anleitung für den Betreiber, Entwurf.** Diese Datei pflegt der Chat „Monetarisierung“.
Fahrplan: `docs/MONETARISIERUNG.md`, Abschnitt „Fahrplan bis zur ersten Einnahme“.

**Erst ausführen, wenn der Betreiber den Fahrplan freigegeben hat.** Anmeldungen und Verträge macht nur der
Betreiber. Menünamen bei Apple, Google und RevenueCat ändern sich manchmal; sieht etwas anders aus, nach dem
sinngemäßen Eintrag suchen.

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
| **Apple Small Business Program** beantragt: 15 % statt 30 % Provision im ersten Abo-Jahr. Ohne diesen Antrag gilt die Rechnung im Fahrplan nicht [W] | developer.apple.com → App Store Small Business Program | ☐ |
| Google-Zahlungsprofil (Händlerkonto) | Play Console → Einstellungen → Zahlungsprofil | ☐ |
| Umsatzsteuer-Frage geklärt (Steuerberatung bzw. Chat „Steuer“) | – | ☐ |

Google nimmt für Abos 15 % [W], dafür ist kein Antrag nötig.

## 1. RevenueCat-Konto (A5, etwa 30 Minuten)

1. Auf **app.revenuecat.com** registrieren, am besten mit `hallo@korblo.de`. Kostenlos, solange der
   Abo-Umsatz unter etwa 2.500 $ im Monat liegt [W]. Eine Kreditkarte sollte dafür nicht nötig sein; falls
   doch, abbrechen und melden.
2. Projekt **„Korblo“** anlegen.
3. Unter Projekteinstellungen den **Vertrag zur Auftragsverarbeitung (DPA)** suchen und abschließen. Notieren,
   worauf sich RevenueCat bei der Übermittlung in die USA stützt (Data Privacy Framework bzw.
   Standardvertragsklauseln). Das gehört in die Datenschutzerklärung (`docs/PLUS_RECHTSTEXTE_ENTWURF.md`, 1b).
4. **Entitlement** anlegen: Kennung `plus`, Beschreibung „Korblo Plus“.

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
| Preis (Ausgangsland Deutschland) | 1,99 € | 9,99 € (Gründer-Startpreis, Entscheidung 2 im Fahrplan) |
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

**Gründerpreis später anheben (nach 3 Monaten):** Abo `plus_jahr` → Abo-Preise → Preis ändern → 12,99 € →
**„Aktuellen Preis für bestehende Abonnenten beibehalten“** auswählen. Diese Option nicht vergessen, sonst
zahlen auch die Gründer mehr.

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
3. **Basisplan `jahr`:** automatisch verlängernd, 1 Jahr, **9,99 €**. Aktivieren.
4. Bei **jedem** Basisplan ein **Angebot `test14`** anlegen:
   - Berechtigung: „Neukunden-Akquisition – hat dieses Abo noch nie gehabt“
   - eine Phase: **kostenloser Testzeitraum, 14 Tage**
   - Aktivieren
5. Beschreibung und Vorteile (Deutsch): wie bei Apple.

**Gründerpreis später anheben:** Basisplan `jahr` → Preis 12,99 €. Bestehende Abos bleiben von sich aus in der
„Legacy-Preiskohorte“ bei 9,99 €. Die Kohorte **nicht** migrieren.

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

1. **Offering** `standard` anlegen und als „Current“ markieren. Zwei Pakete:
   - `$rc_monthly` → `plus_monat` (Apple) und `plus:monat` (Google)
   - `$rc_annual` → `plus_jahr` (Apple) und `plus:jahr` (Google)
2. **Webhook** (sobald die Zentrale die Supabase-Funktion gebaut hat, Fahrplan A6): RevenueCat → Integrations →
   Webhooks → URL der Funktion `revenuecat-webhook`. Als Authorization-Header ein langes Zufallspasswort
   eintragen. Dasselbe Passwort setzt die Zentrale als Supabase-Secret. Das Passwort nur über einen sicheren
   Weg weitergeben, nie im Chat.
3. **SDK-Schlüssel** (Projekteinstellungen → API Keys): den öffentlichen Apple-Schlüssel (`appl_…`) und den
   Google-Schlüssel (`goog_…`) an Apps & Domain geben, als GitHub-Secrets (Namen legt der Apps-Chat fest).

## 5. Prüfen (Fahrplan E1)

| Test | iPhone (TestFlight, kostet nichts) | Android (Lizenz-Tester) |
|---|---|---|
| Plus-Seite zeigt Preise aus dem Store, Test „14 Tage kostenlos“ | ☐ | ☐ |
| Kauf Monat, danach `my_plus` = Quelle `abo` | ☐ | ☐ |
| Auf zweitem Gerät bzw. Website mit demselben Konto: Plus aktiv | ☐ | ☐ |
| „Käufe wiederherstellen“ nach Neuinstallation | ☐ | ☐ |
| Kündigen → läuft bis Ende, danach kein Plus | ☐ | ☐ |
| Gruppe: andere Mitglieder bekommen Plus-Grenzen | ☐ (sobald Gruppen da sind) | ☐ |

Im Sandbox- bzw. Testbetrieb laufen Abos stark verkürzt: Ein Monat dauert dort nur Minuten [W]. Das ist kein
Fehler.
