# Korblo – Start-Liste: Geld, Nutzer, Förderung

Startplan vom 09.12.2026 mit Ergänzungen zu Awin, Förderung und der Tarifentscheidung vom 29.12.2026.
Der [Fahrplan zur Monetarisierung](MONETARISIERUNG.md) führt die Termine und Voraussetzungen zusammen.
Weitere Grundlagen stehen in `docs/START_VORBEREITUNG.md` und `docs/STORES.md`.

## Betreiberentscheidungen vom 09.12.2026

- **Korblo ist kein Online-Shop und vermittelt keine Online-Bestellungen.** Man schaut in Korblo nach
  und kauft vor Ort im Markt. „Online bestellen“ ist nicht geplant.
- **Plus zum Release vorbereiten.**
- **Zum Start keine Werbung.** AdMob wird geplant, aber erst eingebaut, wenn genug Nutzer da sind.
  Zeitpunkt entscheidet der Betreiber später.
- **Start in ganz Deutschland.** Nutzer in ganz Deutschland zu gewinnen hat hohe Priorität.
- **Förderung:** Der Betreiber fragt in seinem Landkreis nach; überregionale Programme prüft Claude.

### Plus-Tarife vom 29.12.2026

Für Deutschland gelten regulär 0,99 € brutto pro Monat und 9,99 € brutto pro Jahr. Berechtigte Neukunden
können 14 Tage im Store testen. Ohne fristgerechte Kündigung läuft das Abo zum gewählten Tarif kostenpflichtig
weiter. Der Verkauf braucht die Store-Abnahme und Betreiberfreigabe.

## Offen: Was wird aus Awin?

Awin war als **Preisquelle** gedacht (Produktfeeds mit Preis, Barcode, Bild). Das Konto (Publisher-ID
3182805) ist angelegt und kostet nichts. Zwei Haken, passend zur Entscheidung oben:

1. Die Feeds enthalten **Online-Preise** (REWE Lieferservice, Picnic, myTime, Flaschenpost). Die
   weichen oft von den Preisen im Markt ab. Picnic, myTime und Flaschenpost haben gar keine Märkte.
2. Shops geben ihren Feed in der Regel nur her, wenn man **auf sie verlinkt**. Das wäre ein Link „im
   Online-Shop ansehen“, also genau das, was Korblo nicht sein soll.

Möglichkeiten:

- **A (Empfehlung): Awin ruhen lassen.** Konto behalten, keine weiteren Bewerbungen. Der fertige
  Import bleibt ausgeschaltet. Preise kommen weiter aus Open Prices, Prospekten, Kassenbons und
  Nutzermeldungen.
- **B: Online-Shops als eigener, klar getrennter Bereich** („Auch online erhältlich“, Partnerlink).
  Mehr Preise und etwas Provision, aber ein zweites Konzept in der App.

**Empfehlung (13.12.2026, Chat „Monetarisierung“): A, mit einer Ausnahme.**

- Online-Shop-Feeds (REWE Lieferservice, Picnic, myTime, Flaschenpost) ruhen. Der Import bleibt ausgeschaltet,
  keine Bewerbungen bei diesen Programmen. Online-Preise sind keine Marktpreise und bräuchten einen Link zum
  Online-Shop. Beides passt nicht zu „nachschauen, vor Ort kaufen“.
- **Das Konto bleibt bestehen**, weil das **ShopFully-Partnerprogramm** bei Awin läuft (Vergütung je Klick,
  `docs/DATENQUELLEN_UND_HAENDLER.md`). Der Unterschied: Ein Klick dort öffnet den **Wochenprospekt eines
  Ladens**. Bestellt wird nichts, gekauft wird weiter im Markt. Das ist dieselbe Art Angebot, die Korblo heute
  schon zeigt, nur erlaubt und vergütet. Kennzeichnung „Partnerlink“, die Rangliste bleibt unberührt.
- Bewerbung beim ShopFully-Programm erst, wenn ShopFully auf die Mail vom 12.12. nicht antwortet oder dorthin
  verweist (Nachfass-Termine im Fahrplan), und nur mit Zustimmung des Betreibers.

Entscheidung: offen (Betreiber), Empfehlung siehe oben.

## 1. Jetzt (vor dem Release, ohne Store-Konten möglich)

| # | Was | Wer | Stand |
|---|---|---|---|
| 1 | Plus-Grenzen **auf dem Server** durchsetzen: kostenlos 1 Gruppe mit 2 Personen und 1 Live-Liste, mit Plus 3 Gruppen mit je 6 Personen (Fehler `plus_required`) | Claude | **erledigt 09.12.2026** (Migration `20261209220000_plus_limits`); Anzeige der Grenzen in den Apps folgt |
| 2 | Plus-Funktionen, die es noch nicht gibt, bauen oder vorerst aus der Plus-Liste nehmen: **Preisalarme** (3 kostenlos, mit Plus unbegrenzt), Preisverlauf 12 Monate, Ersparnis-Statistik | Claude | Preisalarme: Betreiber 09.12.2026 „bauen“; Server, täglicher Job, Website, Android und iPhone fertig (`docs/PREISALARME.md`; iPhone noch ungetestet bis zum nächsten iOS-Check). Push vorbereitet, aber aus: Zum Einschalten EAS-Projekt-ID und FCM-Schlüssel (Android), Push-Berechtigung und APNs-Schlüssel (iPhone, Versand über APNs fehlt noch auf dem Server), dann `KORBLO_PUSH_ENABLED=1` setzen, die lokale Mitteilung für Konto-Treffer abschalten und die Datenschutzerklärung ergänzen. Preisverlauf 12 Monate und Statistik offen |
| 3 | Kauf-Code für Plus vorbereiten (RevenueCat in iPhone- und Android-App, Webhook → Tabelle `subscriptions`, `household_has_plus`) | Apps & Domain (Auftrag über die Koordination) | fehlt; Plus-Seiten zeigen „Bald verfügbar“. Vorgaben: „Auftrag Kauf-Technik“ im Fahrplan (`docs/MONETARISIERUNG.md`, 13.12.2026) |
| 4 | Datenschutzerklärung und AGB um das Abo ergänzen (Preis mit MwSt., Laufzeit, Test, Kündigung über den Store), dazu Abschnitt „Wie Korblo Geld verdient“ | Claude (Entwurf), Betreiber prüft | fehlt |
| 5 | **Wachstum vorbereiten** (siehe Abschnitt 4): Produktseiten für Google, Store-Texte, Einladungs-Bonus | Claude | fehlt |
| 6 | Förderprogramme prüfen (siehe Abschnitt 5) | Claude + Betreiber | offen |
| 7 | AdMob-Plan (siehe Abschnitt 3), **nur Plan, kein Einbau** | Claude | Anzeigenplätze existieren, ausgeschaltet |

## 2. Vor dem Release (braucht die Store-Konten)

| # | Was | Wer |
|---|---|---|
| 1 | Apple: **Vertrag für kostenpflichtige Apps** in App Store Connect unterschreiben, Bank- und Steuerdaten hinterlegen. Ohne das gibt es keine Abos. | Betreiber |
| 2 | Google Play: **Zahlungsprofil** anlegen (Bank, Steuer) | Betreiber |
| 3 | Store-Entwürfe für Deutschland vorbereiten. Apple `plus_monat` und Play `plus` / `monat` zu 0,99 € brutto, Apple `plus_jahr` und Play `plus` / `jahr` zu 9,99 € brutto. Für jede Laufzeit 14 Tage Probe bei Berechtigung vorsehen. | Betreiber nach der [Store-Anleitung](PLUS_STORE_ANLEITUNG.md) |
| 4 | RevenueCat-Konto (kostenlos bis zu einer Umsatzgrenze), mit den Stores verbinden | Betreiber, Claude hilft |
| 5 | Kauf, Wiederherstellen, Kündigung und Test auf echten Geräten prüfen (TestFlight, interne Google-Test-Spur) | Betreiber + Claude |
| 6 | Zum öffentlichen App-Start den Stichtag für drei Kalendermonate kostenloses Plus bei bestätigten, vorher angelegten Konten setzen. Die [Aktivierung](APP_STORE_RELEASE.md#drei-gratismonate-für-frühe-konten) läuft serverseitig. | Betreiber beim Start |
| 7 | Store-Einträge: Titel, Untertitel, Stichwörter, Screenshots, Datenschutz-Angaben | Claude (Texte), Betreiber (Konto) |

Für den Plus-Verkaufsstart gehören Einrichtung und Abnahme aus 1–5 zusammen. Bei Google setzt der
Produktionszugang den **geschlossenen Test mit 12 Testern über 14 Tage** voraus (`docs/STORES.md`).
Werbung (AdMob) kommt später.

## 3. AdMob-Plan (für später)

- **Wann:** frühestens ab einigen tausend aktiven Nutzern im Monat. Vorher bringen Anzeigen nur
  Cent-Beträge und kosten gute Bewertungen.
- **Was nötig ist:**
  - AdMob-Konto und je App eine App-ID.
  - Ein Einwilligungsdialog nach EU-Regeln (Googles UMP, TCF 2.2), auf dem iPhone zusätzlich die
    Tracking-Abfrage.
  - Ohne Einwilligung nur nicht personalisierte Anzeigen.
  - Eintrag in Datenschutzerklärung und Store-Datenschutzangaben.
  - `app-ads.txt` auf korblo.de.
- **Wo:** höchstens 1 Anzeige pro Seite, nur auf Start und unter Suchergebnissen bzw. Produktdetail.
  Nie in Korb, Liste, Einkaufsmodus, Preisliste oder Onboarding. Immer „Anzeige“.
- **Technik:** Die Plätze gibt es schon (`AdSlot`, ausgeschaltet über `ADS_ENABLED`). Später ein
  Schalter in `app_config`, damit Werbung ohne neues App-Update an- und ausgeht. Plus-Gruppen sehen
  nie Werbung.
- **Direkte Werbepartner** (lokale Märkte, Marken): erst mit Reichweite. Ein Infoblatt „Für Händler“
  kann vorher entstehen.

## 4. Nutzer in ganz Deutschland gewinnen

Korblo startet ohne Werbebudget. Darum zählen Kanäle, die wenig Geld kosten:

| Kanal | Idee | Aufwand |
|---|---|---|
| **Google über die Website** | Eine Seite je Basics-Produkt („Butter 250 g – Preise diese Woche“) mit den aktuellen Preisen und Datum. Wer „Butter Preis Aldi Lidl“ sucht, landet bei Korblo. Die Daten gibt es schon. | mittel, wirkt langfristig |
| **Store-Suche** | Titel und Stichwörter auf Suchbegriffe wie „Preisvergleich Lebensmittel“, „Einkaufsliste günstig“, „Supermarkt Angebote“ | gering |
| **Geteilte Listen** | Jede verschickte Liste zeigt Korblo. Ist schon gebaut und bleibt kostenlos. | – |
| **Einladen-Bonus** | „Freund lädt Freund ein“ → beide 1 Monat Plus (über `plus_grants` bzw. Angebotscodes) | gering |
| **Kurzvideos** | TikTok, Instagram Reels, YouTube Shorts: „Was kostet Butter diese Woche bei Aldi, Lidl, Rewe?“, wöchentlich aus den eigenen Daten | regelmäßig |
| **Spar-Communitys** | mydealz, Reddit (r/Finanzen, r/sparen), Spar-Gruppen auf Facebook, Familien- und Studentenforen. Ehrlich als Entwickler vorstellen, Regeln der Gruppen beachten. | gering |
| **Presse** | Monatlicher „Korblo-Korb“: Was kostet der Standard-Einkauf? Lebensmittelpreise sind ein Dauerthema. Lokalzeitungen und Verbraucherportale bekommen ihn kostenlos. | mittel |
| **Hochschulen, Familienzentren, Tafeln, Schuldnerberatung** | Flyer oder Hinweis; dort sparen die Menschen am meisten | gering |

Wichtig dabei:

- **Ehrlich bleiben.** Preise sind Beobachtungen mit Datum, keine Live-Preise. In Gegenden mit
  wenigen Preisen hilft „Preis melden“ und der Kassenbon-Scan. Jeder neue Nutzer macht die Daten
  besser.
- **Kennzahlen:** aktive Nutzer, geteilte Listen, gemeldete Preise und Kassenbons je Woche. Erfasst
  werden sie ohne Tracking-SDK, nur als Zählung auf dem Server.

## 5. Förderung (Baden-Württemberg, geprüft 09.12.2026, aktualisiert 13.12.2026)

**Vollständiger Überblick seit 13.12.2026 (F-1): `docs/FOERDERUNG.md`.** Die Tabelle unten ist der Stand vom 09.12.

**Update 13.12.2026:**

- **SME Fund:** Die Runde 2026 lief vom 02.02. bis 04.12.2026 und ist geschlossen. Für 2027 gibt es noch keine
  Ankündigung. 2025 und 2026 begann die Runde jeweils Anfang Februar, also wohl auch 2027 [W]. Plan: Im
  Februar 2027 die EUIPO-Seite prüfen, Antrag stellen, **nach der Zusage** die Marke „Korblo“ anmelden.
  Quellen: [economie.fgov.be](https://economie.fgov.be/en/news/sme-fund-2026-now-open),
  [EU IP Helpdesk](https://intellectual-property-helpdesk.ec.europa.eu/news-events/news/applications-are-open-2026-sme-fund-2026-02-10_en).
- **Prototype Fund (Deutschland):** Bewerbung jeweils im Herbst (zuletzt bis 30.11.2025), eine Runde 2027 ist
  noch nicht angekündigt. Er bleibt ein „Nein“: Gefördert wird nur Open-Source-Software. Das Repo ist nur
  vorübergehend öffentlich und hat keine offene Lizenz. Ab 01.01.2027 soll es wieder privat sein. Quelle:
  [prototypefund.de](https://prototypefund.de/en/apply).
- **Landkreis:** Der Betreiber wollte im Landkreis Calw nachfragen. Ein Ergebnis ist hier noch nicht
  vermerkt. Die Fragen unten gelten weiter.
- Sonst unverändert. Wichtigster nächster Schritt bleibt die **kostenlose EXI-Einstiegsberatung beim
  CyberForum**. Sie öffnet auch die Tür zu Acceleratoren und Pitches. Anfragen nur mit Zustimmung des
  Betreibers.


Kurz: Kein für Korblo erreichbarer Zuschuss zahlt den Lebensunterhalt. Das tun nur EXIST (braucht eine
Hochschule) und der Gründungszuschuss (braucht Arbeitslosengeld I). Realistisch sind kostenlose oder
verbilligte Beratung, ein Zuschuss zur Markenanmeldung, Coaching und Sichtbarkeit.

| Programm | Was es gibt | Passt? | Wie |
|---|---|---|---|
| **EXI-Gründungsgutschein / Vorgründungscoaching** (Land BW) | Einstiegsberatung kostenlos, längere Beratung mit kleinem Eigenanteil | ja, solange Korblo noch kein Vollerwerb ist | direkt beim Anbieter, für Digitales das CyberForum (CyberLab Karlsruhe); [startupbw.de](https://www.startupbw.de/beratung-coaching/vorgruendungscoaching/individuelle-beratung) |
| **SME Fund** (EUIPO, über DPMA) | 75 % der Markengebühren, bis 700 € | ja, für die Marke „Korblo“ | 2026 geschlossen, 2027 angekündigt. **Erst Zusage, dann Marke anmelden**, sonst gibt es nichts zurück. [dpma.de](https://www.dpma.de/english/services/sme/smefund/index.html) |
| **BAFA Unternehmensberatung** | 50 % Zuschuss, bis 1.750 € je Beratung, 2 pro Jahr | ja, nach der Gründung (z. B. Marketing, Datenschutz-Organisation) | Antrag vor dem Beratervertrag; ab 2027 über ELSTER/BundID; [bafa.de](https://www.bafa.de/DE/Wirtschaft/Beratung_Finanzierung/Unternehmensberatung/unternehmensberatung_node.html) |
| **Start-up BW Elevator Pitch** | Pitch vor Jury und Investoren, Presse | ja | über regionale Vorentscheide, Landesfinale Sommer 2027 |
| **Start-up BW Acceleratoren** (z. B. CyberLab, FoodBRYCKE) | kostenloses Coaching, Mentoren, Netzwerk | vielleicht | eigene Bewerbungsrunden |
| **Beratungen für den Mittelstand** (Land BW) | 350 € je Beratungstag, bis 2 Tage | vielleicht | über RKW BW u. a. |
| **Innovationsgutschein BW** | 50 % bis 7.500 € für externe Forschung | eher nein (keine normale Programmierung, kein Marketing) | L-Bank |
| **StartGeld (KfW) / Startfinanzierung 80 (L-Bank)** | Kredit bis 200.000 € | erst bei konkretem Bedarf, z. B. erste Einstellung | über die Hausbank |
| **Start-up BW Pre-Seed, INVEST** | Beteiligungskapital | nein, braucht UG/GmbH und Mitinvestor | später |
| **EXIST, Gründungszuschuss, Prototype Fund** | Stipendium / Zuschuss | nein (Hochschule / ALG I / Open Source nötig) | – |

Nächste Schritte:

1. EXI-Gutschein beim CyberForum anfragen (kostenlose Einstiegsberatung, Tür zum Accelerator).
2. Marke „Korblo“: SME Fund 2027 abwarten (wohl ab Anfang Februar 2027), dann anmelden. Abzuwägen gegen die Empfehlung, die Marke
   vor dem Store-Start anzumelden (`docs/START_VORBEREITUNG.md`, 1.5).
3. Nach der Gründung BAFA-Beratung beantragen.
4. Beim Elevator Pitch BW antreten.

Fragen an IHK bzw. Wirtschaftsförderung des Landkreises:

- Gelte ich mit bestehendem Gewerbe noch als Gründer für den EXI-Gutschein? Welcher Anbieter ist für
  eine Verbraucher-App zuständig?
- Gibt es im Landkreis eigene Zuschüsse, Gründerräume oder einen Regional Cup? Vermitteln Sie an einen
  Accelerator?
- Wird eine Beratung zu Datenschutz und Marke gefördert? Ab wann lohnt eine UG?

Nicht offiziell geprüft (Seiten gesperrt): INVEST-Laufzeit, Prototype Fund. Bedingungen und Fristen
ändern sich; vor einer Bewerbung die aktuelle Seite lesen.

## 6. Später (nach dem Release)

| Wann | Was |
|---|---|
| einige tausend Nutzer | AdMob einschalten (Abschnitt 3), lokale Werbepartner, Händler-Portal, Preisindex für die Presse |
| ca. 50.000 aktive Nutzer im Monat | Prospekt-Partner, Marken-Kampagnen („Gesponsert“), anonyme Markt-Reports |
| mit Datenbasis | Daten-API, Lizenzen für den Preisindex |
