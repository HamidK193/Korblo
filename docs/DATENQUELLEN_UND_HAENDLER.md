# Datenquellen und Zusammenarbeit mit Händlern

Stand: 11.12.2026. Recherche zu drei Fragen des Betreibers: Bekommen wir Daten oder API-Schlüssel direkt von
Edeka, Rewe & Co.? Welche anderen Wege zu Produkt- und Preisdaten gibt es? Wie verdient Korblo Geld gemeinsam mit
Läden und Märkten? Ergänzt `docs/MONETARISIERUNG.md`, `docs/PARTNERFEEDS.md` und `docs/KASSENBON.md`.

Kennzeichen: **[B]** belegt (Quelle gelesen), **[W]** wahrscheinlich, **[U]** unklar.

## Kurz gesagt

- **Händler-APIs:** Kein deutscher Händler bietet Dritten ein Daten- oder Developer-Programm für Preise an
  (Edeka, Rewe, Lidl, Aldi, Kaufland, Penny, Netto, Norma, dm, Rossmann) [W]. Fragen kostet aber wenig, und es gibt
  ein gutes Argument (unten).
- **Gesetzliche Pflicht in Deutschland:** nicht in Sicht [W]. Andere EU-Länder zwingen dieselben Konzerne schon zu
  maschinenlesbaren Preislisten.
- **Größter Hebel für saubere Daten:** Partnerschaft mit einem Prospekt-Anbieter (Offerista oder Bonial/kaufDA).
  Das macht die heutige kaufDA-Abfrage legal und kann zusätzlich Geld bringen.
- **Geld mit Händlern bei wenigen Nutzern:** nur lokal (selbstständige Kaufleute in einer Pilotstadt). Konzerne und
  Retail-Media-Netze erst ab etwa 50.000 aktiven Nutzern im Monat [W, Schätzung].
- **Warnung:** Smhaggle (Kassenbon-Cashback mit Preisdatenbank) ist seit 02.09.2026 in vorläufiger Insolvenz;
  der Geschäftsführer nannte das Modell ein „Zuschussgeschäft“ [B].

## 1. Händler direkt anschreiben

**Lage**

- Die Retail-Media-Seiten der Händler richten sich an Werbekunden, nicht an Datennutzer [W].
- Dieselben Konzerne liefern im Ausland schon maschinenlesbare Preise, weil sie müssen:
  - **Slowakei:** Händler ab 200 Mio. € Umsatz melden seit 01.02.2025 Preise ausgewählter Waren (mit
    Packungsgröße, Grundpreis, Aktionspreis), darunter Kaufland, Lidl und Billa (Rewe Group) [B].
  - **Ungarn:** Pflichtdaten an den Árfigyelő der Wettbewerbsbehörde GVH seit 2023 [B].
  - **Kroatien:** Preislisten als XML/CSV online, täglich bis 11 Uhr, 15 Tage abrufbar; seit 17.11.2026
    dauerhafte Verordnung [B].
- So haben es andere gemacht:
  - **Bring!** arbeitet direkt mit Rewe, Edeka, Aldi, Lidl, Kaufland und Rossmann, hat aber rund 4,2 Mio. aktive
    Nutzer im Monat [B].
  - **marktguru** startete mit ProSiebenSat.1 im Rücken [B].
  - **Kassal.app** (Norwegen) zeigt für manche Ketten nur alte Preise, also wohl ohne Kooperation [W].
  - **Trolley.co.uk** wäre 2022 fast an Lizenzforderungen eines Datenhändlers gescheitert [B].
  - **Frugl** (Australien) hatte keine Händlerpartner und musste umbauen [B].
  - **heisse-preise.io** (Österreich) liest die Online-Shops aus; seine Daten nutzte sogar die Wettbewerbsbehörde
    [B]. Eine Abmahnung ist nicht bekannt [U].
- Gerichtsfälle in Deutschland betreffen die Händler-Apps selbst, nicht Vergleichs-Apps [B].

**Nächste Schritte**

| # | Schritt | Aufwand | Aussicht |
|---|---|---|---|
| 1 | Brief an Presse/Unternehmenskommunikation der zehn Ketten: „In der Slowakei, Ungarn und Kroatien liefert ihr schon Preislisten. Wir bitten um denselben Export für Deutschland, nicht exklusiv, mit Nennung.“ Nur über offizielle Kontaktformulare. Am ehesten Schwarz-Gruppe (Lidl/Kaufland) und Rewe (Billa). | 1 Tag | niedrig (< 10 %) |
| 2 | Selbstständige Edeka-/Rewe-Kaufleute vor Ort fragen, ob sie Angebote selbst eintragen (Händler-Portal aus `MONETARISIERUNG.md`) | mittel | mittel |
| 3 | Ein Feed-Format festlegen, am besten das kroatische CSV/XML-Schema, damit ein Händler ohne Zusatzarbeit liefern kann | 2 Tage | hilft allen anderen Punkten |

## 2. Andere Datenquellen

**Deutschland: keine Preis-Meldepflicht in Sicht [W]**

- Der Koalitionsvertrag 2025 enthält keine Preisbeobachtungsstelle (Bewertung des vzbv) [B].
- Die Grünen fordern eine Preistransparenzstelle (Drs. 21/6012, 19.05.2026). Ein Ergebnis ist nicht bekannt [U].
- Der Grünen-Antrag zur Marktkonzentration (21/6015) wurde am 14.10.2026 im Agrarausschuss abgelehnt [B].
- Die Bundesregierung setzt auf Wettbewerb, „gegen staatliche Lebensmittelpreise“ (Drs. 21/7134) [B].
- Österreich hat im Januar 2026 eine Preistransparenzdatenbank beschlossen. Eine Meldepflicht ist unklar [U].

**Produktstammdaten und Datenanbieter**

- **GS1 Germany / Verified by GS1:** GTIN- und Basisdaten; Konditionen für Nicht-Mitglieder nur auf Anfrage [U].
- **Offerista** (Prospekte, Daten auf Anfrage) [B]. NielsenIQ, Circana, Syndigo und 1WorldSync sind für Konzerne
  gebaut und für den MVP vermutlich zu teuer [W].
- **Payback und DeutschlandCard:** kein Datenzugang für Dritte [B].
- **Open Prices erlaubt keine gescrapten Preise** [B]. Preise aus kaufDA dürfen dort also nie gemeldet werden;
  Kassenbon-Preise der Nutzer mit deren Zustimmung schon.

**Nächste Schritte**

| # | Schritt | Aufwand | Aussicht |
|---|---|---|---|
| 1 | Kassenbon-Preise mit Zustimmung an Open Prices zurückgeben: Korblo wird sichtbarer Beitragender und kommt mit dem Open-Food-Facts-Team ins Gespräch | mittel | hoch |
| 2 | Bei Offerista und Bonial (kaufDA) nach Daten- bzw. Prospektpartnerschaft fragen; das löst die Grauzone der heutigen kaufDA-Abfrage | gering | unklar |
| 3 | Bei GS1 Germany nach Verified-by-GS1-Konditionen für Start-ups fragen | 1 Stunde | unklar |
| 4 | Kurze Stellungnahme an vzbv / Verbraucherzentrale Bayern (Vorhaben „Preistransparenzstelle“ im Lobbyregister): Korblo als Nutzer offener Preisdaten | gering | langfristig |

## 3. Geld mit Läden und Märkten

**Lage**

- **Retail Media:**
  - Rewe vermarktet über „Retail Media Connect“, Werbung außerhalb der eigenen Kanäle über cmmrcl.ly und The Trade
    Desk [B].
  - Schwarz Media (Lidl, Kaufland) bucht solche Werbung exklusiv über The Trade Desk [B].
  - Edeka setzt auf Bildschirme in den Märkten [B].
  - Ein Programm, das kleine Apps direkt als Werbefläche aufnimmt, gibt es nicht [W]. An diese Budgets käme Korblo
    nur indirekt über Werbebörsen (AdMob o. Ä.).
- **Prospekte:** kaufDA berechnet Händlern nur angeklickte Prospekte [B]. Euro-Beträge je Klick sind nicht öffentlich
  [U]. Bring! rechnet je 1.000 Einblendungen ab [B].
- **Cashback:** Scondoo bindet Partner-Apps per API an; die Provision ist nicht öffentlich [B/U]. Smhaggle zeigt,
  dass Bon-Cashback ohne Händlergeld nicht trägt [B].

**Nächste Schritte**

| # | Schritt | Ab wann | Aussicht |
|---|---|---|---|
| 1 | Lokale Kaufleute in einer Pilotstadt: Angebotsfeld als „Anzeige“, fester Monatspreis oder je 1.000 Einblendungen; nie in der Rangliste | einige tausend Nutzer in der Stadt | mittel, einziger realistischer Weg mit wenigen Nutzern |
| 2 | Offerista- oder Bonial-Partner werden: Prospekte gegen Umsatzbeteiligung einbinden (zugleich Datenquelle, siehe oben) | sofort anfragen | unklar |
| 3 | Scondoo-Cashback, Anfrage bei Retail Media Connect (Rewe) und Schwarz Media | ca. 50.000 aktive Nutzer/Monat | erst dann sinnvoll |
| 4 | Förderung: Prototype Fund (Open Source, Wohnsitz Deutschland, Gemeinwohl); Bewerbungsrunde direkt prüfen | jetzt | unklar |

Rote Linie bleibt: Die Preis-Rangliste ist nie käuflich (`MONETARISIERUNG.md`).

## 4. Offerista und Bonial, einfach erklärt

Beide Firmen sind **Prospekt-Plattformen**. Supermärkte schicken ihnen jede Woche ihre Werbeprospekte, sie
zerlegen diese in einzelne Angebote (Produkt, Preis, Gültigkeit, Filialen) und zeigen sie in Apps, auf
Webseiten und bei Partnern. **Die Händler bezahlen dafür**, meist je Klick oder Einblendung. Für Nutzer und
Partner-Apps ist das kostenlos.

| | Bonial | Offerista (seit 2025 Teil von ShopFully) |
|---|---|---|
| Bekannt durch | kaufDA, MeinProspekt | eigenes Partnernetz; Prospekte stecken in vielen fremden Apps und Seiten |
| Woher das Geld kommt | Händler zahlen je Klick auf ihre Prospekte | Händler zahlen für die Reichweite im Partnernetz |
| Was wir davon hätten | erlaubte Angebotsdaten statt der heutigen kaufDA-Abfrage (Grauzone) | Prospekte und Angebote als Datenfeed; mögliche Umsatzbeteiligung |
| Wie anfragen | Partner-/Business-Kontakt auf bonial.com | Partnerprogramm (u. a. über Awin), Kontaktformular auf der Webseite von ShopFully bzw. Offerista |

Warum das für Korblo wichtig ist: Supermärkte haben keine offene Preis-Schnittstelle (Abschnitt 1). Die
Prospekt-Firmen haben die Angebote aber schon sauber aufbereitet und dürfen sie weitergeben. Eine Partnerschaft
löst zwei Dinge auf einmal: **legale Angebotsdaten** und **eine erste Einnahme**, wenn Nutzer auf
Prospekte tippen. Grenzen: Es sind nur Angebote aus Prospekten, keine Normalpreise; Rangliste und
Kennzeichnung bleiben wie bisher (Angebote mit Datum, „Anzeige“ nur bei bezahlter Platzierung).

Ehrliche Erwartung: Mit wenigen Nutzern sagen beide vielleicht „später“. Die Anfrage kostet nichts, und die
Antwort zeigt, welche Nutzerzahl sie verlangen.

### Anfragen (Absender hallo@korblo.de, beide gesendet am 12.12.2026, 14:20)

Antworten kommen in das IONOS-Postfach `hallo@korblo.de`.

**Nachfass-Termine (13.12.2026):**

- **Mo 05.01.2027:** 1. Nachfassen, also nach den Feiertagen statt genau nach zwei Wochen. Bonial auch über
  das Kontaktformular, ShopFully über das Formular auf shopfully.com.
- **Mo 19.01.2027:** 2. und letztes Nachfassen.
- **Ab 02.02.2027 ohne Antwort:** als „später“ ablegen und ab 5.000 aktiven Nutzern im Monat neu anfragen.

Nachfass-Text und Schema zum Einordnen der Antworten: `docs/MONETARISIERUNG.md`, „Fahrplan“, Abschnitt 4.
**Stand der Antworten:** noch keine vermerkt (13.12.2026). Für ShopFully besteht seit 09.12.2026 schon ein
Awin-Publisher-Konto (Bestätigung im selben Postfach).

**An Bonial (kaufDA)** – `kontakt@bonial.de` (Impressum bonial.com; alternativ das Kontaktformular
auf bonial.com/de/kontakt):

> Betreff: Partnerschaft für Angebotsdaten – Preisvergleichs-App Korblo
>
> Guten Tag,
>
> ich entwickle Korblo, eine App für den Lebensmittel-Preisvergleich in ganz Deutschland (iPhone, Android, Web).
> Nutzer sehen für Standardprodukte, wo sie am günstigsten einkaufen; jeder Preis steht mit Datum da.
>
> Wir würden gern aktuelle Prospektangebote der Lebensmittelhändler einbinden, mit Quellenhinweis und Link zum
> Prospekt auf kaufDA. Gibt es dafür ein Partnerprogramm oder einen Datenfeed (API), und zu welchen
> Bedingungen? Eine Umsatzbeteiligung je Klick würde uns ebenfalls interessieren.
>
> Gern stelle ich die App in einem kurzen Gespräch vor.
>
> Viele Grüße  
> Abdulhamid Karatas  
> Korblo – https://korblo.de – hallo@korblo.de

**An ShopFully/Offerista** – `contact@offerista.com` (Adresse der früheren Offerista-Seite; die Seite leitet
heute auf shopfully.com um, die Adresse ist also nicht frisch bestätigt). Zweiter Weg: das
ShopFully-Partnerprogramm bei Awin (Vergütung je Klick):

> Betreff: Prospektdaten für die Preisvergleichs-App Korblo
>
> Guten Tag,
>
> Korblo ist eine neue App für den Lebensmittel-Preisvergleich in ganz Deutschland. Wir möchten die
> Wochenangebote der Supermärkte und Discounter zeigen und suchen dafür einen Datenpartner.
>
> Bieten Sie Publishern einen Angebots- oder Prospektfeed (z. B. per API) an? Welche Voraussetzungen
> (Nutzerzahlen, Darstellung, Kennzeichnung) gelten, und wie sieht die Vergütung aus?
>
> Über eine kurze Rückmeldung freue ich mich.
>
> Viele Grüße  
> Abdulhamid Karatas  
> Korblo – https://korblo.de – hallo@korblo.de

## Offene Punkte

- Euro-Preise je Klick bei kaufDA und marktguru
- Verified-by-GS1-Konditionen für Nicht-Mitglieder
- Datenquellen von Checkjebon, Supercheck, Grocerygo
- Abstimmungsergebnis zu Drs. 21/6012; ob Österreich eine Meldepflicht plant

## Quellen

- Slowakei, Verordnung 15/2025: https://www.mfsr.sk/files/archiv/2/Decree_15-2025-Coll-on-notifying-price-information-on-selected-goods.pdf
- Slowakei, Preis-Tracker: https://spectator.sme.sk/business/c/slovakia-rolls-out-food-price-tracker
- Ungarn, GVH Árfigyelő: https://gvh.hu/en/press_room/press_releases/press-releases-2023/the-price-monitoring-system-has-been-up-and-running-for-a-week-more-improvements-coming-soon
- Kroatien: https://www.esmmagazine.com/retail/croatian-retailers-face-new-base-price-and-digital-price-list-rules-326399,
  https://cms.law/en/hrv/legal-updates/new-croatian-price-transparency-measures, https://www.wko.at/aussenwirtschaft/kroatien-preisangabe
- Griechenland, PosoKanei: https://en.protothema.gr/2026/06/17/how-posokanei-works-22-questions-answers-about-the-new-digital-platform-how-it-differs-from-e-katanalotis/
- Österreich: https://bmf.gv.at/presse/pressemeldungen/2026/jaenner-2026/inflation-senken-aufschwung-ermoeglichen.html,
  https://www.statistik.at/preisradar/index_en.html
- EU AFCO: https://agriculture.ec.europa.eu/common-agricultural-policy/agri-food-supply-chain/afco_en
- vzbv zum Koalitionsvertrag: https://vzbv.de/sites/default/files/2025-04/25-04-17_vzbv_Verbraucherpolitische%20Bewertung%20KoaV%20von%20Union%20und%20SPD.pdf
- Bundestag: https://www.bundestag.de/presse/hib/kurzmeldungen-1183088, https://www.bundestag.de/presse/hib/kurzmeldungen-1224750,
  https://www.bundestag.de/presse/hib/kurzmeldungen-1195268, https://www.bundestag.de/resource/blob/1209406/WD-8-0006-0013_preisbeobachtungsstellen.pdf
- vzbv zur Monopolkommission: https://www.vzbv.de/pressemitteilungen/monopolkommission-mehr-transparenz-der-lebensmittellieferkette-noetig
- Lobbyregister Preistransparenzstelle: https://www.lobbyregister.bundestag.de/media/22/16/823100/Lobbyregister-Regelungsvorhaben-Detailansicht-RV0016144-2026-07-30_16-36-20.pdf
- Bring! Labs: https://www.bringlabs.com/en/retail, https://lebensmittelpraxis.de/handel-aktuell/41800-angebotskommunikation-bring-integriert-handzettel-von-kaufland-penny-und-netto.html
- marktguru: https://www.turi2.de/?p=4120563
- Smhaggle: https://www.dealdoktor.de/magazin/aus-fuer-smhaggle/
- Kassal.app: https://kassal.app/api
- Trolley.co.uk: https://www.techradar.com/news/one-of-the-uks-fastest-growing-ecommerce-websites-could-close-within-days
- Frugl: https://thesentiment.com.au/frugl-restructures-business-after-seeing-low-returns-for-its-grocery-price-tracking-app,
  https://smallcaps.com.au/article/frugl-app-compare-grocery-prices-between-woolworths-coles-supermarkets
- heisse-preise.io: https://github.com/zickb/heissepreise
- Rechtsfälle Händler-Apps: https://lebensmittelpraxis.de/handel-aktuell/49059-rabatt-werbung-verbraucherschuetzer-ziehen-klage-gegen-rewe-zurueck.html
- GS1 Germany: https://gs1-germany.de/en/prices
- Offerista: https://datarade.ai/data-providers/offerista/profile, https://lebensmittelpraxis.de/handel-aktuell/35035-bonusprogramm-offerista-kooperiert-mit-deutschland-card.html
- Open Prices: https://wiki.openfoodfacts.org/Prices, https://github.com/openfoodfacts/open-prices
- Retail Media: https://www.bvdw.org/wp-content/uploads/2025/08/2508011_RM_Provider_Overview_final.pdf,
  https://www.thetradedesk.com/press-room/retail-media-schwarz-media-and-the-trade-desk-enter-strategic-partnership,
  https://invidis.com/news/2026/03/retail-media-alliance-edeka-launches-germany-wide-retail-media-network/
- kaufDA/Bonial: https://www.horizont.net/medien/nachrichten/interview-mit-bonial-ceo-christoph-eck-schmidt-ueberflieger-oder-dann-doch-ueberschaetzt-wie-viel-potenzial-hat-kaufda.de-201308
- Scondoo: https://docs.loyjoy.com/bpmn/subprocesses/scondoo/
- Prototype Fund: https://prototypefund.de/en/apply
