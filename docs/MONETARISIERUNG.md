# Korblo – Monetarisierung und Korblo Plus

Tarifstand: 29.12.2026. Der Fahrplan stammt vom 13.12.2026 und enthält die aktuellen Tarifvorgaben.
Die Entscheidungen zu Preisen und Gruppen sind unten mit Datum festgehalten.
Diese Datei pflegt der Chat „Monetarisierung“.
Vorher: Entwurf vom 04.10.2026 (noch unter dem Namen Korbwert).

## Fahrplan bis zur ersten Einnahme

Stand: 13.12.2026 (Chat „Monetarisierung“). Alle Daten und Dauern sind **Schätzungen**. **[B]** belegt,
**[W]** wahrscheinlich, **[U]** unklar.

### Kurzstand für den Betreiber

- **Tarifentscheidung vom 29.12.2026:** Reguläre deutsche Bruttopreise sind 0,99 € pro Monat und 9,99 €
  pro Jahr. Berechtigte Neukunden können im jeweiligen Store 14 Tage kostenlos testen. Bei ausbleibender
  fristgerechter Kündigung setzt sich das Abo zum gewählten Tarif kostenpflichtig fort.
- **Frühe Konten:** Bestätigte Konten, die vor dem öffentlichen App-Start angelegt wurden, erhalten ab
  dem Start drei Kalendermonate Plus als persönliche Freigabe. Die Freigabe läuft automatisch aus.

Die folgende Bestandsaufnahme und Zeitplanung stammen vom 13.12.2026.

- Keine Werbung, kein Online-Bestellen.
- **Schon da:** Server-Regeln für Plus und Gruppen, Preisalarme, Plus-Seiten mit „Bald verfügbar“.
- **Es fehlt:**
  - Kauf-Technik in beiden Apps
  - Abo-Produkte in den Stores
  - Apple-Vertrag und Google-Zahlungsprofil
  - geschlossener Play-Test
  - Gruppen auf dem iPhone
  - mehr Preise in den meisten Regionen
- **Zeitplanung vom 13.12.2026:** Erste Auszahlungen waren für etwa April 2027 geschätzt. Der Termin
  hängt von Freigabe, Abschlüssen und dem Abrechnungslauf der Stores ab.
- **Förderung:** kein Zuschuss für Gehalt oder Entwicklung. Beratung, Marke und Pitch-Preise schon (`docs/FOERDERUNG.md`).
- **Vorrangige Schritte aus dem Fahrplan:** Konto-Zuordnung beim Kauf und geschlossenen Play-Test mit
  12 Testern über 14 Tage vorbereiten. Die übrigen Punkte stehen in Abschnitt 6.

### 1. Wo wir stehen

**Entschieden:**

- Monats- und Jahresabo zu den regulären Bruttopreisen aus der Entscheidung vom 29.12.2026,
  jeweils mit 14 Tagen Store-Probe für berechtigte Neukunden.
- Plus gilt für die ganze Gruppe. Kostenlos sind 1 Gruppe mit 2 Personen und 1 Live-Liste (08.12.).
- Zum Start keine Werbung. Kein „Online bestellen“. Start in ganz Deutschland (09.12.).
- Offene Testphase (11.12.2026): Jedes angemeldete Konto hat Plus, solange `plus_open_phase` aktiv ist.
  Die Freimonate für frühe Konten und der Start des Store-Verkaufs haben eigene Einstellungen.
- Die Preis-Rangliste ist nie käuflich. Awin ist pausiert. Anfragen an Bonial und ShopFully sind am 12.12. raus.

**Bestandsaufnahme vom 13.12.2026:**

| Teil | Stand |
|---|---|
| Server | `has_plus`, `my_plus`, `plus_grants`, `plus_open_phase` (an) und die Gruppen-Grenzen (`plus_required`) sind fertig |
| Preisalarme (3 kostenlos, mit Plus unbegrenzt) | Server, Website, Android und iPhone fertig. Push ist vorbereitet, aber ausgeschaltet |
| Plus-Seiten | iPhone `PlusScreen.swift`, Android `mobile/src/app/plus.tsx`, Web `PlusPage.tsx`. Überall „Bald verfügbar“ ohne Kauf-Funktion |
| Store-Konten | Apple Developer aktiv, TestFlight intern und extern („Freunde & Familie“). Google Play: nur interner Test |

**Damals offen bis zur ersten Einnahme:**

| Bereich | Was fehlt |
|---|---|
| Gewerbe und Steuer | Gewerbe angemeldet? Steuernummer? Beides ist im Repo nicht vermerkt, der Betreiber bestätigt das. Dazu einmal klären, wie die Umsatzsteuer bei Apple und Google behandelt wird (Hinweis unten) |
| Apple | Vertrag für kostenpflichtige Apps, Bankkonto, Steuerformular (W-8BEN), DSA-Händlerstatus |
| Google | Zahlungsprofil (Händlerkonto). **Geschlossener Test mit 12 Testern über 14 Tage**: Ohne ihn gibt es keinen Zugang zur Produktion, also keinen Verkauf. Das ist der längste Weg |
| Abo-Produkte | in keinem Store angelegt |
| Kauf-Technik | RevenueCat-Konto, Kauf-Code in beiden Apps, Tabelle `subscriptions`, Webhook, Quelle `abo` in `my_plus` |
| Plus-Inhalt | Auf dem iPhone gibt es noch **keine Gruppen**, damit fehlt dort der Hauptgrund für Plus. Preisverlauf über 12 Monate und Ersparnis-Statistik fehlen überall. Versprochen wird nur, was gebaut ist |
| Rechtstexte | AGB-Abschnitt zum Abo, Datenschutz (RevenueCat, Store-Kauf), Abschnitt „Wie Korblo Geld verdient“ |
| Store-Angaben | Käufe in den Datenschutz-Angaben (App-Datenschutz bzw. Datensicherheit) ergänzen |

### 2. Fahrplan

Wer: **B** = Betreiber, **Apps** = Apps & Domain, **Web** = Website, **Z** = Zentrale, **M** = Monetarisierung.
Alles in Block A kann **sofort und gleichzeitig** starten.

| # | Schritt | Wer | Dauer | Hängt ab von |
|---|---|---|---|---|
| **A** | **Grundlagen (jetzt starten)** | | | |
| A1 | **Geschlossenen Test bei Google Play starten** und mindestens 12 Tester 14 Tage lang angemeldet halten (z. B. „Freunde & Familie“, auch Android-Nutzer aus dem Bekanntenkreis). Danach den Zugang zur Produktion beantragen | Apps (Release), B (Tester einladen) | 14 Tage + etwa 1 Woche Prüfung durch Google [W] | – |
| A2 | Gewerbe und Steuernummer bestätigen bzw. nachholen (`docs/GEWERBE_ANMELDUNG.md`) | B | 1–4 Wochen | – |
| A3 | Apple: Vertrag für kostenpflichtige Apps unterschreiben, Bankkonto, W-8BEN, DSA-Händlerstatus, **Small Business Program** beantragen (15 % statt 30 %) | B | 1 Std., dann 1–3 Tage Prüfung [W] | Bankkonto. Die Steuernummer lässt sich nachtragen |
| A4 | Google: Zahlungsprofil anlegen | B | 1 Std. | Bankkonto |
| A5 | RevenueCat-Konto anlegen (kostenlos bis 2.500 $ Umsatz im Monat [W]) | B nach `docs/PLUS_STORE_ANLEITUNG.md` | 30 Min. | – |
| A6 | Server: Tabelle `subscriptions`, RevenueCat-Webhook, `my_plus` mit Quelle `abo` | Z oder Apps (teilt die Koordination zu) | 1–2 Tage | – (Vorgaben unten) |
| **B** | **Produkte** | | | |
| B1 | Abo-Produkte in beiden Stores anlegen (Werte unten) | B nach `docs/PLUS_STORE_ANLEITUNG.md` | 1–2 Std. | A3, A4. Google erlaubt Abos erst, wenn ein Build mit Abrechnungs-Berechtigung hochgeladen ist [W] |
| B2 | RevenueCat mit beiden Stores verbinden: In-App-Kauf-Schlüssel von Apple, Dienstkonto bei Google. Schlüssel kommen nur in RevenueCat, nie ins Repo | B, M hilft | 1 Std. | A5, B1 |
| **C** | **Technik** | | | |
| C1 | iPhone: RevenueCat einbauen, Plus-Seite mit Kauf, „Käufe wiederherstellen“ | Apps | 2–4 Tage | A6. Testen ab B2 |
| C2 | Android: `react-native-purchases` einbauen, gleicher Umfang. Funktioniert nicht in Expo Go, nur im Play-Test | Apps | 2–4 Tage | A6. Testen ab B2 |
| C3 | Plus-Inhalt vervollständigen: Gruppen auf dem iPhone, sonst Plus-Liste kürzen. Preisverlauf 12 Monate und Statistik bauen oder als „bald“ kennzeichnen | Apps | offen | – |
| C4 | Website: Status „Abo aktiv“ zeigen. Text „Kaufen in der App“ statt „Bald verfügbar“ | Web | 0,5 Tag | A6 |
| **D** | **Texte** | | | |
| D1 | Entwurf AGB-Abschnitt Abo, Datenschutz-Ergänzung, „Wie Korblo Geld verdient“: **Entwurf fertig** in `docs/PLUS_RECHTSTEXTE_ENTWURF.md` (13.12.) | M (Entwurf), B prüft, Web veröffentlicht | 1 Tag + Prüfung | – |
| D2 | Datenschutz-Angaben in beiden Stores um Käufe ergänzen | Apps | 1 Std. | C1, C2 |
| **E** | **Testen und Start** | | | |
| E1 | Kaufen, Wiederherstellen, Kündigen und Gruppen-Plus testen: Sandbox in TestFlight (kostet nichts), Lizenz-Tester bei Google | B + Apps | 2–3 Tage | B2, C1, C2 |
| E2 | App Store: Das erste Abo muss **zusammen mit einer App-Version** zur Prüfung [B, Apple-Regel]. Einreichen nur mit Zustimmung von B | Apps | 1–3 Tage Prüfung | E1, D1 |
| E3 | Beim öffentlichen App-Start den tatsächlichen Startzeitpunkt für die drei Plus-Freimonate früher Konten setzen. Die Aktivierung steht im [Release-Handbuch](APP_STORE_RELEASE.md#drei-gratismonate-für-frühe-konten). | Apps, B stimmt zu | – | E2, A1 |
| E4 | Ende der Testphase **14 Tage vorher ankündigen** (in der App, auf der Website) | B entscheidet das Datum, Apps/Web | – | E3 |
| E5 | Offene Testphase zum freigegebenen Termin beenden und den Store-Verkauf nach der Abnahme freigeben. Berechtigte Neukunden erhalten 14 Tage Store-Probe. Persönliche Freigaben gelten bis zu ihrem jeweiligen Ende. | B | – | E1–E4 |
| E6 | **Erste Abbuchungen** bei Abschluss ohne Probe bzw. nach der Probe ohne fristgerechte Kündigung. Auszahlung folgt dem Abrechnungslauf des Stores. | – | – | E5 |

**Zeitlinie vom 13.12.2026 (Schätzung):** Der Fahrplan rechnete mit einem öffentlichen Start beider Apps
Mitte bis Ende Januar 2027, dem Ende der offenen Testphase Ende Februar und ersten Auszahlungen etwa im April.
Die tatsächlichen Termine hängen von Test, Freigabe und Verkaufsstart ab.

#### Werte für die Abo-Produkte

| | App Store | Google Play |
|---|---|---|
| Gruppe/Produkt | Abo-Gruppe „Korblo Plus“ | Abo `plus` |
| Monat | Produkt `plus_monat`, 0,99 € brutto | Basisplan `monat`, 0,99 € brutto |
| Jahr | Produkt `plus_jahr`, 9,99 € brutto | Basisplan `jahr`, 9,99 € brutto |
| Probe für berechtigte Neukunden | Kostenloses Einführungsangebot für 2 Wochen bei beiden Produkten | Je Basisplan ein Kundenakquiseangebot `test14`, 14 Tage kostenlos |
| Familienfreigabe | aus | – |

Produkt-IDs bei Apple lassen sich nie wieder verwenden, also vorher nicht „zum Test“ anlegen und löschen.

Apple erlaubt eine Einlösung je Abo-Gruppe. Bei Google Play ist jedes Akquiseangebot einem Basisplan
zugeordnet. Beide Stores prüfen die Berechtigung. Einrichtung und Kündigung stehen in der
[Store-Anleitung](PLUS_STORE_ANLEITUNG.md).

#### Auftrag Kauf-Technik (für Apps & Domain, über die Koordination)

1. **RevenueCat**, Entitlement `plus`, Offering `standard` mit Monat und Jahr. iPhone: Swift-SDK über Swift
   Package Manager in `ios/project.yml`. Android: `react-native-purchases`.
2. **Kauf nur mit Korblo-Konto.** RevenueCat-`appUserID` = Supabase-User-ID. Nach der Anmeldung `logIn`,
   nach der Abmeldung `logOut`. So gilt ein Abo auf allen Geräten, in der Gruppe und auf der Website.
3. **Server** (`supabase/`): Tabelle `subscriptions` (user_id, store, product_id, status, period_end, will_renew,
   updated_at). Supabase-Edge-Function `revenuecat-webhook` mit geheimem Authorization-Header, schreibt nur
   über service_role. `has_plus` ist wahr bei aktivem Abo mit `period_end` in der Zukunft, plus 3 Tage
   Kulanz für Zahlungsprobleme. `my_plus` meldet dann `{"source": "abo", "until": period_end}`. Freigaben und
   Testphase bleiben wie heute.
4. **Plus-Seite** (Apple-Regel 3.1.2 und `MONETARISIERUNG.md`):
   - Den lokalisierten Bruttopreis und die Laufzeit aus dem Store anzeigen. In Deutschland sind die Zielpreise
     0,99 € pro Monat und 9,99 € pro Jahr.
   - Bei berechtigten Neukunden die 14 Tage Probe und den kostenpflichtigen Übergang zum angezeigten Tarif
     bei ausbleibender fristgerechter Kündigung erklären. Die Vertragsdetails stehen im Store-Kaufdialog.
   - „Abo verwalten“ mit dem Kündigungsweg des jeweiligen Stores anbieten. Die
     [Store-Anleitung](PLUS_STORE_ANLEITUNG.md#kündigung-und-ablauf) beschreibt die Plattformdetails.
   - „Käufe wiederherstellen“.
   - Links zu Nutzungsbedingungen und Datenschutz.
   - Schließen-Knopf sichtbar, kein Countdown, kein vorausgewähltes Jahresabo ohne Preis.
5. **Schalter:** Der Kauf-Knopf erscheint nur, wenn der Server es erlaubt (neuer Wert, z. B.
   `plus_purchase_enabled`, für alle lesbar). So geht der Verkauf ohne App-Update an. Während der Testphase
   zeigt die Plus-Seite „Du hast Plus gerade kostenlos (Testphase)“ und, sobald bekannt, das Enddatum.
6. **Erinnerung vor Testende:** 2 Tage vorher, per Push sobald Push an ist, sonst als Hinweis in der App.
7. **Erst testen, dann freigeben:** Sandbox (TestFlight) und Lizenz-Tester (Play). Prüfen: Kauf,
   Wiederherstellen auf einem zweiten Gerät, Kündigung, Ablauf, Gruppen-Plus für die anderen Mitglieder.

**Hinweis Steuer (nur für den Betreiber, nichts davon ins Repo):** Apple und Google verkaufen im eigenen Namen
und führen die Umsatzsteuer an die Kundschaft ab [W]. Offen ist, wie die Auszahlungen beim Betreiber zu
behandeln sind (Kleinunternehmer, Reverse Charge). Einmal mit der Steuerberatung bzw. im Chat „Steuer“ klären,
**bevor** die Steuerangaben in den Stores eingetragen werden.

### 3. Reihenfolge der Einnahmequellen

| # | Quelle | Wann | Warum in dieser Reihenfolge |
|---|---|---|---|
| 1 | **Korblo Plus** | nach Freigabe des Store-Verkaufs | von Reichweite unabhängig, Store-Abnahme steht vor dem Verkauf |
| 2 | **Prospekt-Partner** (Bonial oder ShopFully), mit Klick-Vergütung | sobald einer zusagt | bringt erlaubte Angebotsdaten und Geld zugleich. Der Klick führt zum **Prospekt des Ladens**, gekauft wird weiter vor Ort. Gekennzeichnet als „Partnerlink“, Rangliste unverändert |
| 3 | **Förderung** (kein Umsatz) | jetzt anfragen | Beratung und Marke günstiger (Abschnitt 5 in `START_LISTE.md`) |
| 4 | **Korblo-Preisindex** als Pressearbeit | ab genug Daten in mehreren Regionen | zuerst kostenlos für Reichweite, später als Lizenz |
| 5 | **Lokale Werbepartner, Händler-Portal** | einige tausend Nutzer | „Anzeige“ bzw. „Partner“, nur im Umkreis |
| 6 | **AdMob** | einige tausend aktive Nutzer, Zeitpunkt entscheidet B | Plan in `START_LISTE.md`, Abschnitt 3 |
| 7 | **Marken, Markt-Reports, Daten-API** | ca. 50.000 aktive Nutzer im Monat | erst mit Reichweite |

„Korblo unterstützen“ (freiwilliger Einmalkauf) erst nach dem Plus-Start, damit es Plus nicht Käufer abnimmt.

### 4. Datenpartner: Nachfassen und Antworten einordnen

Gesendet am 12.12.2026 an Bonial (`kontakt@bonial.de`) und ShopFully/Offerista (`contact@offerista.com`).

**Ergänzung 13.12.2026:** ShopFully schon jetzt über das Kontaktformular auf shopfully.com anschreiben, weil die
Offerista-Adresse unsicher ist (zweiter Zustellweg). Plan „Mehr Preise bis zum Start“:
`docs/DATENQUELLEN_UND_HAENDLER.md`, Abschnitt 5.

| Termin | Was | Wer |
|---|---|---|
| bis 04.01.2027 | Postfach `hallo@korblo.de` wöchentlich prüfen. Antworten an M geben (Inhalt in den Chat, nicht ins Repo) | B |
| **Mo 05.01.2027** | 1. Nachfassen (zwei Wochen sind am 26.12. erreicht, über die Feiertage liest niemand). Bonial zusätzlich über das Kontaktformular, ShopFully über das Kontaktformular auf shopfully.com, weil die Offerista-Adresse unsicher ist | B sendet, M liefert den Text |
| **Mo 19.01.2027** | 2. und letztes Nachfassen. Bei ShopFully alternativ den Kontakt über das ShopFully-Programm bei Awin suchen (nur mit Zustimmung von B) | B |
| ab 02.02.2027 | Ohne Antwort: als „später“ ablegen. Neu anfragen, sobald Korblo 5.000 aktive Nutzer im Monat hat oder 10.000 Installationen | M merkt es vor |

Nachfass-Text (kurz, gleiche Absenderadresse):

> Betreff: AW: Partnerschaft für Angebotsdaten – Preisvergleichs-App Korblo
>
> Guten Tag,
>
> ich wollte kurz an meine Anfrage vom 12.12. erinnern. Korblo ist inzwischen als iPhone-App (TestFlight),
> Android-App (Play-Test) und als Web-App auf korblo.de verfügbar. An wen kann ich mich für eine
> Partnerschaft zu Prospekt- und Angebotsdaten wenden?
>
> Viele Grüße
> Abdulhamid Karatas
> Korblo – https://korblo.de – hallo@korblo.de

**Antworten einordnen:**

| Antwort | Bedeutung | Nächster Schritt |
|---|---|---|
| Feed oder API mit Bedingungen | Treffer | Bedingungen hier zusammenfassen (Kennzeichnung, Nutzerzahl, Vergütung, Bilder). Entscheidung von B, dann Auftrag an Z (Import) und Apps |
| „Ja, aber ab X Nutzern“ | später | X notieren, Termin setzen, Kontaktperson festhalten |
| Nur Werbe-Platzierung (Korblo zahlt) | passt nicht | höflich absagen. Kein Geld ausgeben, solange es kein Budget gibt |
| Hinweis auf Awin-Programm | möglich | Programm-Bedingungen lesen. Bewerben nur mit Zustimmung von B (siehe Awin unten) |
| Absage oder Verbot der heutigen kaufDA-Abfrage | Risiko | Abfrage sofort stoppen (Auftrag an Z), Quelle aus der App nehmen |

### 5. Grobe Rechnung (aktualisiert, Schätzung, keine Zusage)

Rechenwerte:

- **Modellwert je zahlende Person und Jahr: rund 5,30 €.** Annahmen: 19 % MwSt., 15 % Store-Anteil,
  je zur Hälfte Jahresabos mit ca. 7,14 € und Monatsabos mit ca. 0,71 € pro bezahltem Monat bei
  fünf bezahlten Monaten. Die Angaben sind Planungswerte vor weiteren Kosten.
- **Annahme: 2–4 % der aktiven Nutzer zahlen.** Das ist eine Annahme, gemessen ist es nicht. RevenueCat nennt
  etwa 2 % der Downloads in Westeuropa.

| Aktive Nutzer im Monat | Zahlende | Plus netto/Jahr | Prospekt-Klicks [U] | Anzeigen (erst später) |
|---|---|---|---|---|
| 1.000 | 20–40 | 106–212 € | unbekannt | – |
| 5.000 | 100–200 | 530–1.060 € | 1.200–6.000 € | 1.800–7.200 € |
| 20.000 | 400–800 | 2.120–4.240 € | 4.800–24.000 € | 7.200–28.800 € |

- **Prospekt-Klicks:** 2 Klicks pro Nutzer und Monat, 0,01–0,05 € je Klick. Die Vergütung ist **nicht bekannt**,
  die Spalte zeigt nur, wovon das Ergebnis abhängt.
- **Anzeigen:** 30 Einblendungen pro Nutzer und Monat, 1–4 € je 1.000 Einblendungen.

**Feste Kosten (Schätzung):**

| Posten | Kosten |
|---|---|
| Apple | 99 €/Jahr |
| Supabase Pro | etwa 25 $/Monat, sobald gebucht (etwa 280 €/Jahr) |
| Domain und E-Mail | einige € im Monat |
| Google | 25 $ einmalig, bezahlt |
| RevenueCat, Cloudflare | kostenlos |

Bei **etwa 450 € Fixkosten pro Jahr** liegt die rechnerische Kostendeckung bei ungefähr **85 Zahlenden**.
Unter der angenommenen Quote von 2–4 % entspricht das rund 2.100–4.300 aktiven Nutzern.

**Fazit:** Plus deckt die laufenden Kosten, macht aber niemanden reich. Mehr Geld kommt erst mit Reichweite,
über Prospekt-Partner, lokale Werbung und Anzeigen. Die wichtigste Kennzahl bleibt die Zahl der aktiven
Nutzer.

### 6. Entscheidungen für den Betreiber

| # | Frage | Empfehlung |
|---|---|---|
| 1 | **Wann endet die Testphase?** | 4 Wochen nach dem Start in beiden Stores, Ziel Ende Februar 2027, mit 14 Tagen Ankündigung. Vorher müssen Kauf-Technik und Plus-Inhalt fertig sein (Gruppen auf dem iPhone) |
| 2 | **Tarife und Probe** | Am 29.12.2026 entschieden und unten mit Datum dokumentiert |
| 3 | **Was wird aus Awin?** | Online-Shop-Feeds ruhen lassen (Möglichkeit A), Import bleibt aus. Konto behalten, weil das ShopFully-Programm über Awin laufen kann (Prospekt-Klicks = Einkauf vor Ort). Details in `START_LISTE.md` |
| 4 | **Geschlossenen Play-Test jetzt starten?** Mit wem? | Ja, sofort. Das ist der längste Weg zur ersten Einnahme. 12 Tester aus „Freunde & Familie“ mit Android-Handy |
| 5 | **Kauf nur mit Korblo-Konto, kein Kauf auf der Website?** | Ja. Plus gilt für die Gruppe und auf allen Geräten. Website-Kauf (z. B. Stripe) erst später prüfen |
| 6 | **Gewerbe, Steuer, Bank:** Ist das Gewerbe angemeldet, gibt es ein eigenes Konto? | Bestätigen. Vor den Store-Steuerangaben einmal die Steuerberatung bzw. den Chat „Steuer“ zur Umsatzsteuer befragen |
| 7 | **Förderung:** IHK-Termin, EXI-Gutschein und SME Fund für die Marke (Überblick: `docs/FOERDERUNG.md`)? | Ja. EXI-Einstiegsberatung beim CyberForum anfragen. SME-Fund-Antrag, sobald die Runde 2027 öffnet (erwartet Anfang Februar [W]), danach die Marke anmelden |

### 7. Gratis-Plus per QR-Code (Café-Flyer)

Auftrag F-1 (13.12.2026). Das Marketing plant mit einem Café Flyer „einen Monat Plus gratis“. **Während der
Testphase** braucht es dafür nichts, Plus ist für alle frei. Der Flyer sollte trotzdem **jetzt schon** auf eine
feste Adresse zeigen, z. B. `korblo.de/cafe` (eine Seite der Website). Dann bleibt der gedruckte QR-Code
gültig, egal was dahinter passiert.

**Die Regel:** Apple-Richtlinie 3.1.1 verbietet eigene Wege, in der iPhone-App Funktionen freizuschalten,
ausdrücklich auch per QR-Code oder Lizenzschlüssel. Erlaubt sind nur:

- Apples eigene **Offer Codes**,
- Inhalte, die auf einer **anderen Plattform** erworben wurden (Richtlinie 3.1.3(b), „Multiplatform
  Services“). Auch dann muss Plus zusätzlich in der App kaufbar sein, und die App darf auf den anderen Weg
  nicht hinweisen [W].

Promo-Codes für In-App-Käufe hat Apple am 26.03.2026 abgeschafft [B].

| Weg | So funktioniert es | Für Nutzer | Aufwand | Risiko |
|---|---|---|---|---|
| **A. Gutschein auf der Website** (über `plus_grants`) | QR → `korblo.de/cafe` → anmelden → Code wird eingelöst → `plus_grants` mit Ablauf in 30 Tagen. Die Apps lesen das schon heute über `my_plus()` | **ohne Zahlungsmittel, endet von selbst**, gilt sofort auf iPhone, Android und Website | Zentrale 1 Tag (Tabelle für Codes mit Limit, RPC „einlösen“, einmal je Konto). Website 1 Tag (Seite). **Apps: nichts** | gering [W]: In der App gibt es keine Code-Eingabe. Apple könnte trotzdem nachfragen. Dann hilft Weg B |
| **B. Store-Codes** | **Apple:** ein Custom Offer Code (z. B. `CAFE2027`, bis 25.000 Einlösungen) mit Einlöse-Link. **Google:** Custom Promo-Code (mind. 2.000 Einlösungen, Testzeit 3–90 Tage, nur in der App einlösbar, nur für Neukunden) [B] | Store-Konto mit Zahlungsmittel nötig. **Das Abo verlängert sich danach kostenpflichtig**, wenn man nicht kündigt | Betreiber 1 Std. je Store. Apps 1–2 Tage („Code einlösen“ in der App, z. B. über RevenueCat). Eine Landingpage verteilt nach iPhone und Android | keins (offizieller Weg), aber zwei Codes, zwei Abläufe |

**Empfehlung: A.**

- Ein Code für alle Plattformen.
- Kein Zahlungsmittel nötig, kein Abo, das sich heimlich verlängert. Das passt zum Versprechen „fair, ohne
  Dark Patterns“.
- Kein App-Update nötig.
- Das Café bekommt einen eigenen Code. So lässt sich zählen, wie viele über den Flyer kommen. Das geht ohne
  Tracking, nur über die Zahl der Einlösungen.

Vorgaben für A:

- Jeder Code bekommt ein Limit (z. B. 500 Einlösungen) und ein Enddatum. Jedes Konto löst höchstens einen
  Gutschein in 12 Monaten ein.
- Auf dem Flyer steht klar „1 Monat Korblo Plus gratis, endet automatisch, kein Abo“.
- Vor Ablauf zeigt die App einen Hinweis „Dein Gratis-Monat endet am …“ mit dem normalen Weg zum Abo.

**Wenn Apple bei A Einwände erhebt**, kommt Weg B für das iPhone dazu, und Android und Website bleiben bei A.

**Aufwand gesamt:** etwa 2 Arbeitstage (Zentrale und Website). Wird erst gebraucht, wenn die Testphase endet.

## Grundregeln

- Die Preis-Rangliste ist **nie käuflich**. Werbung und Partner-Inhalte sind immer klar
  markiert („Anzeige“, „Gesponsert“, „Partnerlink“) und verändern keine Sortierung, keinen
  Preisindikator und keinen Marktvergleich.
- **Alles, was beim Sparen hilft, bleibt kostenlos.** Suche, Preisvergleich, Warenkorb,
  Marktvergleich und Preis melden sind nie hinter Plus. Eine Spar-App, die das Sparen
  verkauft, verliert Vertrauen. Plus verkauft Komfort, Familie und Tiefe.
- Kein Cashback-Modell (hohe Kosten für Belegprüfung und Auszahlung, Abhängigkeit von
  Marken-Budgets – Lehre aus der Smhaggle-Insolvenz 09/2026).
- Keine personenbezogenen Daten verkaufen. Was „im Hintergrund“ verdient wird, ist
  aggregiert, anonym und in der Datenschutzerklärung beschrieben (siehe unten).

## Was der Markt zeigt

| App | Womit sie Geld verdient | Lehre für Korblo |
|---|---|---|
| **Bring!** (Einkaufsliste, DACH) | Hauptsächlich Werbung von Händlern und Marken im Einkaufskontext, digitale Prospekte (Profital). Premium-Abo 1,99 €/Monat oder 9,99 €/Jahr, enthält im Wesentlichen nur Werbefreiheit und Support. | „Die Industrie zahlt mehr als der Nutzer.“ Bring! hatte gemeinsame Listen hinter ein Abo gestellt und das nach Protest **zurückgenommen**. |
| **kaufDA / MeinProspekt** (Bonial, Axel Springer) | Für Nutzer kostenlos. Händler zahlen für die Reichweite ihrer Prospekte, früher pro Klick. | Händler-Reichweite ist das eigentliche Produkt. |
| **marktguru** (ProSiebenSat.1) | Drive-to-Store-Marketing für Hersteller und Händler, „Deal Monitor“ mit Preis-Insights für Händler. | Aggregierte Preisdaten lassen sich als B2B-Produkt verkaufen. |
| **AnyList** (USA) | Reines Abo: 9,99 $/Jahr einzeln, 14,99 $/Jahr für den Haushalt. | Ein Haushaltstarif kostet kaum mehr als ein Einzeltarif. Familie verkauft sich gut. |
| **Listonic, OurGroceries** | Werbung, dazu ein kleines Abo oder ein Einmalkauf, um sie abzuschalten. | „Werbefrei“ allein bringt wenig Geld, ist aber ein bewährter Einstieg. |
| **Smhaggle** | Cashback auf Kassenbons, von Marken bezahlt. | Insolvent 09/2026. Nicht nachmachen. |
| **Too Good To Go** | Provision je verkaufter Tüte, die die Partnerbetriebe zahlen. | Provisionen für vermittelte Käufe funktionieren, wenn ein echter Kauf dahintersteht. |

Zahlen zu Abo-Apps (RevenueCat, State of Subscription Apps 2026):

- Westeuropa: etwa **2 %** der Downloads werden innerhalb von 35 Tagen zahlende Kunden.
  Ein zahlender Nutzer bringt im ersten Jahr im Mittel rund 25 $.
- Längere Testphasen wandeln besser um: ab 17 Tagen im Median 42,5 %, bei höchstens
  4 Tagen 25,5 %. 14 Tage sind ein guter Mittelweg.
- Monatsabos in Westeuropa werden relativ oft wieder aufgenommen (21,7 %). Wer ein
  Jahresabo kündigt, kommt dagegen fast nie zurück.

## Preis für Korblo Plus

| Tarif | Regulärer Bruttopreis in Deutschland |
|---|---|
| Monat | **0,99 € pro Monat** |
| Jahr | **9,99 € pro Jahr** |

Berechtigte Neukunden können beide Laufzeiten 14 Tage kostenlos testen. Bei ausbleibender fristgerechter
Kündigung setzt sich das Abo zum gewählten Tarif kostenpflichtig fort. Im Kaufdialog stehen Bruttopreis,
Abrechnungszeitraum und Vertragsdetails. Ein Plus-Abo gilt für die Gruppe gemäß den Plus-Grenzen.

### Testphase vor der Bezahlschranke

Betreiberentscheidung 11.12.2026: Solange Korblo getestet wird (TestFlight, Play-Test, erste
Store-Version), hat **jedes angemeldete Konto Plus**. Die offene Phase wird über `public.plus_open_phase`
und den Workflow „Plus grants“ mit `testphase-an` (optional mit Enddatum) oder `testphase-aus` gesteuert.
`my_plus()` meldet dafür die Quelle `testphase`. Über das Ende und den Store-Verkauf entscheidet der Betreiber.

### Store-Probe und Freimonate

- Die Store-Probe dauert 14 Tage für berechtigte Neukunden. Apple begrenzt die Einlösung auf einmal
  je Abo-Gruppe. Google Play prüft die Kriterien des Akquiseangebots. Tarif, Folgepreis und Kündigungsweg
  sind vor Abschluss sichtbar.
- Eine Erinnerung zwei Tage vor Ablauf der Store-Probe ist geplant. Die Kündigung erfolgt beim Store.
- Frühe, bestätigte Konten erhalten ab dem öffentlichen App-Start drei Kalendermonate Plus als
  persönliche Freigabe. Diese endet automatisch ohne Abo oder Abbuchung.
  [Aktivierung zum App-Start](APP_STORE_RELEASE.md#drei-gratismonate-für-frühe-konten)

## Kostenlos und Plus im Detail

| Funktion | Kostenlos | Plus |
|---|---|---|
| Suche, Preisvergleich, Marktvergleich, Warenkorb | ✓ | ✓ |
| Preise melden | ✓ | ✓ |
| Eigene (private) Listen | unbegrenzt | unbegrenzt |
| Liste **als Kopie senden** (WhatsApp, Link, Text) | ✓ unbegrenzt | ✓ unbegrenzt |
| **Gruppe (Familie/WG)** | **1 Gruppe, höchstens 2 Personen** | bis zu 3 Gruppen, **je bis 6 Personen** |
| **Live synchronisierte Listen** in der Gruppe | **1 Liste** | unbegrenzt |
| Wer hat was abgehakt, wer ist gerade einkaufen | – | ✓ |
| Artikel einer Person zuweisen („Tom holt Getränke“) | – | ✓ |
| Preisalarme | 3 | unbegrenzt |
| Preisverlauf | 8 Wochen | 12 Monate |
| Einkauf auf Märkte aufteilen | 2 Märkte | 3 Märkte |
| Ersparnis-Statistik | Summe des Monats | Verlauf, je Markt und Kategorie, Export |
| Werbung | höchstens 1 Anzeige pro Seite | werbefrei |

### Teilen ohne Sync: wie es funktioniert

Die Idee „Listen teilen ja, synchronisieren nein“ wird so umgesetzt:

- **Teilen (immer kostenlos):** „Liste senden“ erzeugt eine **Kopie**, also eine feste
  Momentaufnahme. Sie geht als Text (WhatsApp, SMS) oder als Link
  `korblo.de/l/<code>` raus. Der Link öffnet eine schreibgeschützte Webseite mit der Liste,
  den aktuell günstigsten Märkten und „In Korblo öffnen“. Wer die Liste übernimmt, bekommt
  eine eigene Kopie. Spätere Änderungen kommen bei niemandem an.
  *Stand 09.12.2026:* Die Seite `korblo.de/l/<code>` gibt es nicht. Alle Plattformen teilen den Link
  `https://korblo.de/app/?cart=<id>:<menge>,…`, der die Liste in der Web-App öffnet (Format in
  `docs/PRIVACY_DATA_FLOW.md`, Abschnitt „Geteilte Listen“).
- **Synchronisieren (Gruppe):** Nur in einer Gruppe sind Listen live verbunden. Wer etwas
  abhakt, sieht das sofort bei allen anderen.

**Warum Teilen nie kosten darf:** Jede geteilte Liste ist kostenlose Werbung für Korblo,
weil der Empfänger die App kennenlernt. Teilen ist unser wichtigster Wachstumskanal.

**Warum Paare kostenlos synchronisieren sollten:** Der häufigste Fall sind zwei Personen in
einem Haushalt. Bring!, Listonic und OurGroceries synchronisieren für alle kostenlos, und
Bring! musste den Versuch, gemeinsame Listen kostenpflichtig zu machen, zurücknehmen. Wenn
ein Paar bei Korblo nicht gemeinsam einkaufen kann, wechselt es die App, bevor es Plus
überhaupt sieht. Deshalb: 2 Personen und 1 gemeinsame Liste sind kostenlos. Plus lohnt sich
ab der Familie mit Kindern, der WG oder mehreren Listen (Wocheneinkauf, Drogerie, Party).

Alternative, falls der Betreiber strenger sein will: kostenlos nur Kopien, Sync nur mit Plus.
Davon wird abgeraten (siehe oben). Eine verzögerte Synchronisierung (z. B. nur alle
30 Minuten) wirkt wie ein Fehler und ist keine Lösung.

### Regeln für Gruppen und Plus

- Eine Gruppe ist „Plus“, wenn **ein Mitglied** ein aktives Plus-Abo hat und die Gruppe
  dafür ausgewählt hat. Mit einem Abo können bis zu 3 Gruppen Plus sein.
- Die Grenzen gelten auf dem Server, nicht nur in der App: Ohne Plus scheitert die dritte
  Einladung (Fehler `plus_required`), und die App zeigt dann die Plus-Seite.
- **Wenn Plus endet:** Niemand wird hinausgeworfen und nichts wird gelöscht. Alle Mitglieder
  bleiben drin, aber es gibt keine neuen Einladungen und keine neuen gemeinsamen Listen. Nur
  die älteste gemeinsame Liste bleibt live. Die anderen sind lesbar und lassen sich als
  eigene Kopie übernehmen. Wird Plus wieder aktiv, ist sofort alles wie vorher.
- Apple-Familienfreigabe für Abos bleibt aus. Korblo-Gruppen funktionieren über iPhone und
  Android hinweg, die Apple-Familie nicht.

### Wann die App Plus zeigt

Plus erscheint nur in passenden Momenten und lässt sich immer schließen:

- beim Einladen der dritten Person,
- beim Anlegen der zweiten gemeinsamen Liste,
- beim vierten Preisalarm,
- beim Tippen auf „12 Monate“ im Preisverlauf,
- einmal nach dem ersten sichtbaren Spar-Erfolg („Du hast diesen Monat 14 € gespart“),
- dauerhaft als Karte unter Profil.

**Nie:** im Onboarding vor dem ersten Preisvergleich, im Einkaufsmodus, mit Countdown oder
künstlichem Zeitdruck, mit versteckter Schließen-Taste.

## Einnahmequellen im Überblick

### Vordergrund (sichtbar in der App)

| # | Quelle | Ab wann | Bemerkung |
|---|---|---|---|
| 1 | **Korblo Plus** | Launch | siehe oben |
| 2 | **Native Anzeigen** („Anzeige“) | nach dem Start | Eine [Direktanzeige](#technik) unter „Angebote“ ist vorbereitet. AdMob ist eine spätere Option. |
| 3 | **Partnerlinks** („Partnerlink“) | nicht geplant (09.12.2026) | „Online bestellen“ bei Online-Supermärkten und Drogerien über Awin, Adcell und Amazon PartnerNet |
| 4 | **Lokale Werbepartner** | einige tausend Nutzer | selbstständige Edeka-/Rewe-Kaufleute, Getränkemärkte, Bioläden, Bäckereien; Anzeige nur in deren Umkreis |
| 5 | **Händler-Prospekte** („Partner“) | ca. 50.000 aktive Nutzer/Monat | Händler zahlen für die Platzierung ihres Wochenprospekts unter „Angebote“ (kaufDA-Modell) |
| 6 | **Marken-Kampagnen** („Gesponsert“) | ca. 50.000 aktive Nutzer/Monat | eigener Slot über den Suchergebnissen oder als Rezeptvorschlag, getrennt von der Rangliste. Ersetzt nie einen Artikel auf der Liste des Nutzers (Bring!-Modell) |
| 7 | **Korblo unterstützen** | optional | freiwilliger Einmalbetrag per In-App-Kauf (z. B. 2,99 €), ohne Gegenleistung. Bringt wenig, passt aber zu einer fairen Spar-App |

### Hintergrund (nicht in der App sichtbar, aber in der Datenschutzerklärung offen beschrieben)

| # | Quelle | Ab wann | Was genau |
|---|---|---|---|
| 8 | **Korblo-Preisindex für Presse** | sobald die Daten tragen | Monatlicher „Korblo-Korb“: Was kostet der Standard-Einkauf in Region X? Kostenlos als PR, als Widget oder Datenlieferung an Lokalzeitungen und Portale gegen Lizenzgebühr |
| 9 | **Markt-Reports für Marken und Händler** | ca. 50.000 aktive Nutzer/Monat | Aggregierte Nachfrage („wie oft steht Haferdrink auf Listen, nach Region und Monat“) und Preisentwicklung. So arbeiten Bring! und marktguru („Deal Monitor“) |
| 10 | **Händler-Portal** | einige tausend Nutzer | Selbstständige Kaufleute pflegen eigene Angebote und Öffnungszeiten. Grundfunktion kostenlos, „hervorgehobene Angebote“ als Monatsabo (markiert als „Partner“) |
| 11 | **Daten-API** | später | Zugang zu aggregierten Preisdaten für Forschung, Verbraucherschutz und andere Apps |
| 12 | **Förderung** | jetzt prüfen | Prototype Fund (Open Source, Gemeinwohl), EXIST-Gründerstipendium, Landesprogramme, Stiftungen im Verbraucherschutz. Kein Umsatz, aber Geld für die Anfangszeit |

Regeln für den Hintergrund:

- **Nur aggregiert, nie einzelne Personen.** Zahlen gibt es erst ab einer Mindestgröße der
  Gruppe (z. B. mindestens 50 Nutzer je Zelle aus Region, Monat und Produkt). Keine
  Geräte-IDs, keine Standortspuren, keine Weitergabe von Rohdaten.
- **Lizenzen beachten:** Open-Prices-Daten stehen unter ODbL. Eine daraus abgeleitete
  Datenbank muss wieder unter ODbL stehen. Frei verkaufen lassen sich nur daraus erzeugte
  Werke (Berichte, Grafiken, Index-Werte) mit Namensnennung. Für Nutzermeldungen müssen
  die Nutzungsbedingungen die Lizenz regeln. Vor dem ersten Datenverkauf rechtlich prüfen.
- In der Datenschutzerklärung steht ein eigener Abschnitt „Wie Korblo Geld verdient“.

### Rote Linien

- Kein Verkauf oder Tausch personenbezogener Daten, kein Tracking-SDK von Datenhändlern.
- Keine gekaufte Platzierung in Rangliste, Preisindikator oder Marktvergleich.
- Keine Anzeigen, die wie ein Preis oder ein Treffer aussehen.
- Kein Cashback mit eigener Auszahlung.
- Keine Dark Patterns: keine versteckte Kündigung, kein falscher Countdown, kein
  vorausgewähltes Jahresabo ohne klaren Preis.

## Grobe Rechnung

Die Modellrechnung mit den Tarifen vom 29.12.2026 steht im „Fahrplan bis zur ersten Einnahme“, Abschnitt 5.

## Reihenfolge

| Phase | Wann | Was |
|---|---|---|
| 0 | jetzt | Grenzen für Gruppen und Listen auf dem Server (kostenlos: 2 Personen, 1 Live-Liste), „Liste senden“ als Kopie und Link, Förderung prüfen |
| 1 | Öffentlicher App-Start und später freigegebener Store-Verkauf | Drei Freimonate für frühe Konten. Store-Abos für Monat und Jahr mit 14 Tagen Probe bei Berechtigung. Keine Anzeigen oder Partnerlinks zu Online-Shops zum Start (09.12.2026). |
| 2 | einige tausend Nutzer | lokale Werbepartner, Händler-Portal, Preisindex als PR |
| 3 | ca. 50.000 aktive Nutzer/Monat | Prospekt-Partner, Marken-Kampagnen, Markt-Reports |
| später | mit Datenbasis | Daten-API, Lizenzen für den Preisindex |

## Technik

- **Abos:** RevenueCat über StoreKit 2 und Google Play Billing, in Expo mit
  `react-native-purchases` (braucht einen Development Build statt Expo Go). Kostenlos bis zu
  einer Umsatzgrenze. Entitlement `plus`.
- **Server:** RevenueCat-Webhook → Supabase-Tabelle `subscriptions` (Nutzer, Status, gültig
  bis), als zweite Quelle in `has_plus`. **Grenzen seit 09.12.2026 auf dem Server**
  (Migration `20261209220000_plus_limits.sql`, Test `supabase/tests/plus_limits.test.sql`):
  - Eine Gruppe ist Plus, wenn ein Mitglied Plus hat und sie zu dessen 3 ältesten Gruppen gehört
    (`household_has_plus`). Eine Auswahl „diese Gruppe auf Plus heben“ kann später dazukommen.
  - Gruppe anlegen oder beitreten, Einladung (Code und E-Mail) und zweite gemeinsame Liste
    (Anlegen oder Verschieben) prüfen die Grenzen. Überschreitung: `plus_required`; mit Plus an der
    Obergrenze `household full` (6) bzw. `too many groups` (3).
  - Ohne Plus bleibt nur die älteste gemeinsame Liste änderbar; Artikel in den anderen lassen
    sich lesen und entfernen, aber nicht hinzufügen oder abhaken.
  - `my_household_limits()` liefert den Apps je Gruppe Plus, Belegung, Grenzen und Live-Liste.
  - Die Website und die Android-App zeigen bei `plus_required` einen Plus-Hinweis. Die iPhone-App
    hat noch keine Gruppen.
- **Plus ohne Abo (Betreiber, Testkonten):** Tabelle `plus_grants` (E-Mail, Notiz, optional
  gültig bis), Migration `supabase/migrations/20261208210000_plus_grants.sql`. Pflege über den
  Workflow „Plus grants“ (`.github/workflows/plus-grants.yml`: list, add, remove). Die App fragt
  `my_plus()` nach der Anmeldung ab; Server-Funktionen nutzen `has_plus(user)`. Gilt nur für
  bestätigte Adressen; bei „Mit Apple anmelden“ mit verborgener Adresse die Relay-Adresse eintragen.
  Adressen stehen nur in der Datenbank, nie im Repository.
- **Liste senden:** Tabelle `list_snapshots` (Code, Artikel, erstellt am, läuft nach 30 Tagen
  ab), öffentliche Seite `korblo.de/l/<code>` ohne Anmeldung, keine Namen der Absender.
- **Direktanzeigen auf iPhone und Android (01.01.2027).** Nur unter „Angebote“ kann bei mindestens
  zehn gefilterten Treffern genau eine separate Karte „Anzeige“ nach dem achten Produkt erscheinen.
  Sie verändert weder Trefferzahl noch Rangfolge. Zugelassen sind bestätigte Gäste und Konten,
  für die weder persönliches Plus noch Gruppen-Plus aktiv ist. Bei ungeklärtem Status oder
  Abruffehlern bleibt die Karte verborgen. „Anzeige melden“ öffnet eine E-Mail mit Kampagnenkennung.
  Die Apps verwenden dafür weder AdMob noch ein Tracking-SDK. Die Produktionskonfiguration ist leer
  (`OfferFeedCampaign.booked` auf iOS, `CAMPAIGN` auf Android). Eine gebuchte Kampagne muss mit
  Laufzeit eingebunden und in einer geprüften neuen App-Version veröffentlicht werden.
- **Späterer Netzwerkplan.** Vor einem möglichen Einsatz von AdMob die Steuerung über `app_config`,
  die Einwilligung etwa über Google UMP und die Datenschutzangaben beider Stores prüfen.
  Auf iOS bei Tracking zusätzlich App Tracking Transparency berücksichtigen.
- **Partnerlinks:** Link-Vorlagen mit Partner-ID in `app_config`, Klicks ohne Personenbezug
  zählen.
- **Preise anzeigen:** Bruttopreis aus dem Store mit Abrechnungszeitraum, etwa „0,99 € pro Monat“ oder
  „9,99 € pro Jahr“. Unter Profil → Plus den Kündigungsweg zum jeweiligen Store anbieten.

## Benötigte Screens (Block 8 im Screen-Plan)

1. Datenschutz-Einwilligung (Onboarding)
2. Korblo Plus – Paywall mit Tarifwahl, Testphase und Vergleichstabelle (Expo:
   `mobile/src/app/plus.tsx`, Stand dieses Plans; Kauf noch ohne Funktion)
3. Plus verwalten (Profil): Status, Gruppen mit Plus auswählen, Kündigung erklärt
   - Website (seit 08.12.2026): Seite `korblo.de/app/#plus` (`web/src/PlusPage.tsx`) mit Vorteilen,
     Vergleich und Tarifen; Profil-Karte „Korblo Plus“ mit Status aus `my_plus()`, Eintrag im
     Kontomenü, Abschnitt „Preise“ auf der Startseite. Gekauft wird nur in den Store-Apps; bis
     dahin „Bald verfügbar“ (`PLUS_PURCHASE_AVAILABLE` in `web/src/plus.ts`).
4. Hinweis „Plus nötig“ beim Einladen der dritten Person und beim Anlegen der zweiten Live-Liste
5. „Liste senden“ mit Vorschau der Kopie, dazu die Webseite `korblo.de/l/<code>`
6. Werbe-Slot-Varianten auf Start und in Suchergebnissen
7. „Online bestellen“-Partnerlink auf Produktdetail

## Betreiberentscheidungen

Entschieden am 08.12.2026. Für die damaligen Preis- und Einstiegsentscheidungen unter 1 und 2 gilt
seit dem 29.12.2026 der neue Tarifstand.

1. **Preis:** 1,99 €/Monat und 12,99 €/Jahr, 14 Tage kostenlos testen.
2. **Einstieg:** Gründerangebot, erstes Jahr 9,99 € (erste 3 Monate nach Launch). Kein
   0,99-€-Einführungspreis.
3. **Sync kostenlos:** 1 Gruppe mit 2 Personen und 1 Live-Liste; „Liste senden“ als Kopie
   immer kostenlos.
4. **Plus:** bis zu 6 Personen je Gruppe, bis zu 3 Gruppen je Abo.

Entschieden am 09.12.2026 (Liste und nächste Schritte in `docs/START_LISTE.md`):

5. **Plus zum Launch:** ja, ab Version 1.0 kaufbar, mit 14 Tagen Test.
6. **Anzeigen ab Launch:** nein. AdMob wird geplant und erst eingebaut, wenn genug Nutzer da sind.
7. **Kein „Online bestellen“:** Korblo ist zum Nachschauen da, gekauft wird vor Ort. Partnerlinks zu
   Online-Shops (Quelle 3 oben, Screen 7 unten) sind damit nicht geplant. Ob Awin-Feeds als
   getrennter Bereich „Auch online erhältlich“ kommen, ist offen (`docs/START_LISTE.md`).

Entschieden am 29.12.2026:

8. **Reguläre Bruttopreise in Deutschland:** 0,99 € im Monat und 9,99 € im Jahr. Berechtigte Neukunden
   erhalten 14 Tage Store-Probe. Ohne fristgerechte Kündigung läuft das Abo zum gewählten Tarif kostenpflichtig weiter.
9. **Frühe Konten:** Bestätigte Konten, die vor dem öffentlichen Start angelegt wurden, haben ab dem Start drei
   Kalendermonate Plus als persönliche Freigabe. Sie endet automatisch ohne Abo oder Abbuchung.

## Quellen

- Bring! im App Store (Premium-Preise): https://apps.apple.com/de/app/bring-einkaufsliste-rezepte/id580669177
- Bring! nimmt Bezahlpflicht für gemeinsame Listen zurück: https://www.appgefahren.de/?p=114815
- Bring!: „Die Industrie zahlt mehr als der Nutzer“: https://www.iphone-ticker.de/einkaufsliste-bring-die-industrie-zahlt-mehr-als-der-nutzer-140176/
- Bring! Labs, Werbeplattform: https://www.horizont.net/schweiz/nachrichten/interview-mit-marco-cerqui-ceo-bring-labs-ag-die-integration-digitaler-handzettel-in-die-bring-app-ist-fuer-werbetreibende-vorteilhaft-223628
- kaufDA, Erlösmodell: https://www.deutsche-startups.de/2013/05/27/kaufda-umsatz-mobile/
- marktguru, Angebote für Händler: https://ohn.haendlerbund.de/themen/unternehmen-maerkte/25014-prosiebensat1-schnaeppchen-app-marktguru
- AnyList Complete: https://www.anylist.com/complete
- RevenueCat, Länge der Testphase: https://www.revenuecat.com/blog/growth/free-trial-length
- RevenueCat, Zahlen 2026: https://ppc.land/ai-apps-earn-41-more-per-user-but-churn-30-faster-revenuecat-finds/
- [Apple zum Einführungsangebot je Abo-Gruppe](https://developer.apple.com/help/app-store-connect/manage-subscriptions/set-up-introductory-offers-for-auto-renewable-subscriptions/)
- [Google Play zu Basis-Abos und Akquiseangeboten](https://support.google.com/googleplay/android-developer/answer/140504?hl=de)
