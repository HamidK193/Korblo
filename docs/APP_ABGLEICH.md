# App-Abgleich: iPhone, Android, Website

Stand: 12.12.2026. Gemeinsames Protokoll der Sitzungen, die an `ios/`, `mobile/` und `web/` arbeiten.

Ziel (Betreiber, 12.12.2026): iPhone-App, Android-App und Website bleiben **einheitlich**. Nicht alles muss
gleich aussehen. Auf dem iPhone darf es so sein, wie Apple es macht. Wörter, Aufbau und Funktionen passen
aber zusammen, und gute Lösungen einer Plattform kommen in die anderen. Die Ergebnisse von iPhone und
Android gehen danach ausdrücklich auch an die Website.

## Regeln für die Zusammenarbeit

- iPhone-Sitzung: nur `ios/**` und `docs/IOS_ANGLEICHUNG_PLAN.md`.
- Android-Sitzung: nur `mobile/**`, `scripts/**`, `.github/workflows/android-*` und `docs/BRANDING.md` (Begriffe).
- In dieser Datei schreibt jede Sitzung nur in ihren Abschnitt. Committen mit `git add <pfad>`, nie `git add -A`.
  Vor dem Push `git pull --rebase`.
- Wörter stehen nur in [BRANDING.md](BRANDING.md) („Begriffe“). Hier wird nichts doppelt gepflegt.

## Entscheidungen des Betreibers (12.12.2026)

| Thema | Entscheidung | Gilt für |
|---|---|---|
| Einkaufsliste | Heißt **„Korb“** (Tab, Überschrift, „In den Korb“, „Körbe“). Wortliste in BRANDING.md. | alle |
| Startseite | Entschlacken: große Überschrift kleiner oder weg. Die große Einkaufsplan-Karte steht nicht mehr auf der Startseite, nur noch im Korb. „Gerade beobachtet“ überdenken, weil es Dinge zeigt, die man nicht angesehen hat. | alle |
| Suche | Weniger Filter-Chips. Filter einfacher und ruhiger. | alle |
| Angebote | Filter nicht dauernd aufgeklappt (nicht alle Märkte sichtbar), sondern kompakt und aufklappbar. | alle |
| Suche und Angebote | Umschalter Kacheln ↔ Liste. | alle |
| Korb und Profil | Mit allen Unterseiten aufräumen. | alle |
| Bilder | Nur aus der Datenbank, nichts in der App mitliefern (Produktbilder, Markt-Logos). | alle |
| Tempo | Hänger beim Tabwechsel, Flackern bei Hell/Dunkel und beim Start beheben. | Android |
| Artikel ohne Preis (14.12.) | Vorerst **in keiner Liste**: Start, Suche, Kategorie-Seiten, Angebote, „Andere Größen“, „Ähnliche Produkte“, Basics, Scanner-Trefferlisten. Ausnahme: Was die Person selbst in Korb oder Favoriten gelegt hat, bleibt dort mit „Noch keine Preisbeobachtung“. Ein Barcode-Scan öffnet die Produktseite weiter, damit man einen Preis melden kann. Kennzeichen: `has_price` aus `catalog_page` bzw. ein Preis in den Sichten. Android ab 0.0.13, Einzelheiten unter „Suche“, Punkt 5. | alle |
| Standort-Knopf (13.12.) | Heißt **„Meinen Standort verwenden“**, darunter klein „nur ungefähr, nie genau“ (ohne Zahl, die Genauigkeit hängt vom Gerät ab). Android: Einführung und Seite „Standort“ (Knopf ab 0.0.9, Zeile ab 0.0.10). Wortliste in BRANDING.md. | alle |

## Gemeinsames Konzept je Seite

Vorschlag der iPhone-Sitzung vom 12.12.2026. Er setzt die Entscheidungen oben um und ist so gewählt, dass
Android und Website ihn übernehmen können. Die Android-Sitzung prüft ihn mit ihrem Emulator-Rundgang und
trägt Abweichungen unten ein.

### Start

1. Kopf in Creme: Wortmarke links, rechts Standort-Pille (PLZ und Umkreis) und Glocke für Mitteilungen.
   Darunter das Suchfeld mit Scanner-Knopf. Keine große Überschrift.
2. Kategorien als Reihe von Pastellkreisen mit Linien-Symbol und Kurzname. Tippen öffnet die Kategorie-Seite.
3. „Angebote in deiner Nähe“: Reihe zum Wischen mit Produktkarten, rechts „Alle“ zum Tab Angebote.
4. „Günstig in deiner Nähe“: die Basics mit Bild und „ab“-Preis.
5. „Zuletzt angesehen“ statt „Gerade beobachtet“: nur Produkte, die man selbst geöffnet hat. Ohne solche
   Produkte fehlt der Abschnitt. „Gerade beobachtet“ bleibt nur als Ersatz, wenn es keine Angebote gibt.
6. Kein Einkaufsplan auf der Startseite. Die Zahl am Tab „Korb“ zeigt, was im Korb liegt.

**Start: neue Reihen, nur Karten mit Bild, kurzer Fußbereich (Betreiber 13.12.2026, Auftrag W-D; Website fertig).**
Nachbau für iPhone und Android; Vorlage `web/src/homeRows.ts` und der Start-Abschnitt in `web/src/main.tsx`.

- **Nur Karten mit Bild:** In allen Reihen der Startseite fallen Artikel ohne Bild (Schrift-Kachel) weg, auch bei den
  Basics. In Suche, Angeboten und Korb bleiben sie. Leere Reihen werden ausgeblendet. Je Reihe höchstens 12 Karten.
- **Reihenfolge auf Start:**
  1. Kategorie-Kreise (wie bisher).
  2. „Angebote in deiner Nähe“ (ohne Standort „Angebote“): Angebote (`offer_type` sale), neueste zuerst, „Alle“ → Tab Angebote.
     Ersatz ohne Angebote wie bisher „Gerade beobachtet“ (auch nur mit Bild).
  3. „Günstig in deiner Nähe“ (ohne Standort „Günstige Basics“): Basics, nur mit Bild.
  4. „Stark reduziert“, Unterzeile „Nach Rabatt laut Prospekt“: Angebote mit Normalpreis, nach Rabatt in % (höchster
     zuerst, bei Gleichstand neuestes Datum), „Alle“ → Tab Angebote. Doppelte mit Reihe 2 sind erlaubt.
  5. Zwei Karten nebeneinander (Handy untereinander):
     - **„Hilf mit“** (Butter-Ton, Symbol Hand mit Herz): „Scanne deinen Kassenbon oder melde einen Preis. Gemeinsam
       gesammelte Preise machen Korblo für alle besser.“ Knopf „Kassenbon scannen“ öffnet den Bon-Scan.
     - **„Märkte in deiner Nähe“** (Mint-Ton, Symbol Ort, nur mit Standort): „N Ketten im Umkreis von X km“, darunter die
       Logos der bis zu 5 nächsten Ketten, Knopf „Karte zeigen“ öffnet die Karte mit Filialen und Umkreis.
  6. Kategorie-Reihen in dieser Reihenfolge: „Obst & Gemüse“, „Molkerei“ (Milch, Molkerei & Eier), „Fleisch & Wurst“
     (Fleisch, Wurst & Fisch), „Getränke“. Inhalt: erst Angebote der Kategorie, dann übrige Preise der Kategorie, je
     neueste zuerst; Artikel aus den Reihen 2 und 4 und aus Kategorie-Reihen darüber kommen nicht doppelt. „Alle“ öffnet
     die Kategorie.
  7. „Deine Favoriten“ (nur wenn vorhanden), danach „Zuletzt angesehen“ (wie bisher), beide nur mit Bild.
- **Fußbereich ab 16.12.2026.** Der Link „Datenquellen und Lizenzen“ auf Start und der Eintrag „Datenquellen“ im
  Profil führen zur zentralen Seite (Web `korblo.de/datenquellen/`). Dort stehen Quellen, Urheber und Lizenzen
  gesammelt. Der Fußbereich und die Artikelansichten führen keine Quellennamen auf. Die verpflichtende
  Kartenattribution steht direkt an der interaktiven Karte.

**Android übernommen (13.12.2026, ab 0.0.10, Commit 09261e0):** Reihen, Reihenfolge, Titel mit und ohne Standort,
höchstens 12 Karten, nur Karten mit Bild, leere Reihen ausgeblendet, „Hilf mit“ und „Märkte in deiner Nähe“
(untereinander), Kategorie-Reihen ohne Doppelte, Favoriten, „Zuletzt angesehen“, kurzer Fußbereich mit Link
„Datenquellen und Lizenzen“. Regeln in `mobile/src/lib/home-rows.ts`. Abweichungen: Eine Karte zeigt bis zum Laden
ihres Bildes einen Platzhalter und verschwindet, wenn das Bild nicht lädt. Die Hinweiskarte (zum Beispiel ohne
Standort) bleibt über den Kategorie-Kreisen. Ohne Angebote steht die Ersatzreihe „Gerade beobachtet“ ohne eigene
Erklärkarte.

**Start aus einer Abfrage: RPC `start_page` (Website seit 14.12.2026; iPhone und Android bitte nachziehen).**
Plan und Felder: `docs/START_RPC.md`; Vorlage `web/src/startPage.ts` und der Start-Abschnitt in `web/src/main.tsx`.

- **Aufruf:** `rpc("start_page", { p_lat, p_lon, p_radius_km, p_chains, p_include_app })` mit der **gerundeten Mitte
  der gewählten PLZ** (2 Nachkommastellen), nie der Position des Geräts. `p_chains` = „Meine Märkte“ als `chain_id`
  (leer → `null`), `p_include_app` = Schalter App-Rabatte. Bei 57014 zweimal neu versuchen. Antwort ~13 KB gzip.
- **Reihen 1:1 aus der Antwort:** `offers` („Angebote in deiner Nähe“), sonst `observed` („Gerade beobachtet“),
  `basics` („Günstig in deiner Nähe“, Preis = `comparable_price`, „umgerechnet auf …“ nur bei `converted`),
  `reduced` („Stark reduziert“) und die vier `categories`. Kein eigenes Sortieren oder Entdoppeln; Karten weiterhin
  erst mit geladenem Bild (`image_thumb_url`), höchstens 12 je Reihe, die übrigen 4 sind Reserve für kaputte Bilder.
- **Kachel „Märkte in deiner Nähe“:** Aus `chains` nur Standardketten (`data/chains.json`, `standard`); Drogerien
  (Rossmann, dm, Budni, Müller) nicht. Liegt die eigene Filialsuche vor, gilt sie wie bisher.
- **Alle Preise erst danach:** Die große Preisabfrage (Suche, Angebote, Korb) startet 3 s nach der Antwort, sofort
  beim Verlassen von Start oder Öffnen eines Produkts. Ohne PLZ oder wenn die RPC scheitert: Start wie bisher aus
  allen Preisen (Rückfall).
- **Bilder:** höchstens 4 gleichzeitig vorladen, die erste Reihe zuerst (`web/src/imageReady.ts`).
- „Deine Favoriten“ und „Zuletzt angesehen“ bleiben auf dem Gerät (aus den geladenen Preisen).
- Website gemessen (390 px, langsames 4G, 4× CPU): LCP Start 10,0 → ~3,8 s, CLS unverändert 0,07.
- **Android (14.12.):** `mobile/src/lib/start-page.ts`, `use-start-page.ts`, `start-gate.ts`. Nach „Meinen Standort
  verwenden“ speichert Android die ungefähre Position des Handys; die PLZ-Mitte bestimmt Start deshalb neu aus PLZ
  und Ort (wie bei der Eingabe) und merkt sie auf dem Gerät. `p_include_app = true`, weil Android keinen Schalter
  App-Rabatte hat und App-Preise bisher mitzählt. Die Kachel „Märkte in deiner Nähe“ bleibt bei der eigenen
  Filialsuche. Alle Preise laden 3 s nach der Antwort, sofort nach einem Fehler oder beim Öffnen eines Produkts,
  spätestens nach 10 s; gespeicherte Preise zeigt die App währenddessen.

### Suche

1. Ohne Suchwort: „Zuletzt gesucht“ als Liste und darunter die Kategorien. Keine Wolke aus Vorschlags-Chips.
2. Mit Suchwort: eine Zeile mit Trefferzahl, Knopf „Filter“ (mit Zahl der gesetzten Filter) und Umschalter
   Kacheln ↔ Liste.
3. Filter als Blatt: Sortierung, Märkte, Kategorie, „Nur Angebote“. Gesetzte Filter stehen danach als kleine
   Chips zum Entfernen unter der Zeile. Ohne gesetzten Filter steht dort nichts.
4. Treffer (Vorschlag Android 13.12.2026 als gemeinsame Regel): Gesucht wird in Name, Marke und Packung, nie im
   Kategorienamen. Artikel mit Preis in den gewählten Märkten stehen vor denen mit Preis nur in anderen Märkten
   (ganz ohne Preis: Punkt 5). Innerhalb davon kommen bei „Empfohlen“ zuerst
   Artikel, die die Sache selbst sind: jedes Suchwort ist ein ganzes Wort, auch gebeugt („banane“ → „Bananen“),
   oder das Ende eines zusammengesetzten Worts („Vollmilch“). Danach kommen Artikel, die das Suchwort nur am
   Wortanfang tragen („Milchschokolade“, „Milchreis“), sonst gilt die Reihenfolge des Katalogs. Android ab 0.0.12;
   iPhone ab 1.0.1 (4) (`SearchWords.matchRank`, gleiche Regel).
5. Ohne Preis (Betreiberentscheidung 14.12.2026, Tabelle oben): Artikel ohne `has_price` und ohne geladenen Preis
   fehlen in Suche und Kategorie, auch Basics ohne Angebot bei „Nur Basics“. Android ab 0.0.13
   (`lib/unpriced.ts`, `hasAnyPrice`):
   - Suche und Kategorie fragen `catalog_page` mit `only_priced: true` (seit 14.12.2026, Migration
     20261214130000), auch beim Blättern. Barcode, Kassenbon und alte Korb-IDs fragen ohne den Parameter.
   - Zeitüberschreitung der Datenbank (57014) beim Katalog: noch zweimal versuchen, nach 0,8 s und 1,6 s
     (`retryOnTimeout` in `lib/catalog.ts`, gleich wie die Website).
   - Artikel mit Preis nur in anderen Märkten bleiben, unter „Weitere Artikel ohne Preis in deinen Märkten“.
   - Leere Suche: „Versuche einen anderen Begriff. Artikel ohne Preis zeigt Korblo hier nicht: Scanne den Barcode,
     dann kannst du einen Preis melden.“
   - Start: „Zuletzt angesehen“ (ab 0.0.13) und „Deine Favoriten“ (nach 0.0.13, gleich wie iPhone und Website) nur
     mit Preis; Favoriten ohne Preis bleiben unter „Favoriten“ im Korb.
     „Andere Größen“ nur mit Preis. Angebote, „Günstigere Alternativen“ und „Günstig in deiner Nähe“ zeigten schon
     nur Artikel mit Preis; Android hat keine Scanner-Trefferliste (ein Treffer öffnet die Produktseite).
   - Bewusst ausgenommen: die Zuordnung beim Kassenbon sucht weiter im ganzen Katalog, weil dort neue Preise
     entstehen.

### Angebote

1. Eine kompakte Zeile: Menü „Märkte“ (zeigt „Alle Märkte“ oder „3 Märkte“), Menü „Sortierung“, Umschalter
   Kacheln ↔ Liste. Die Märkte klappen erst beim Tippen auf.
2. Darunter Kacheln in zwei Spalten oder Zeilen, je nach Umschalter. Die Wahl gilt für Suche und Angebote
   gemeinsam und bleibt gespeichert.

### Produkt

Großes Bild, Name und Packung, Karte „Günstigster Preis“ in Butter, darunter „Preise je Markt“ mit Logo,
Preis und Datum. Dann Preisverlauf, Preisalarm, andere Größen, Produktinfos, „Preis melden“. Unten fest
der Knopf „In den Korb“.

**Betreiberfeedback vom 16.12.2026 für iOS, Android und Web.** In Kacheln, Listen und Artikeldetails hebt
eine dezente warmrote Fläche den Angebotspreis hervor. Auf den großen aktuellen Preis folgen der kleinere
durchgestrichene Vergleichspreis und „−N %“ in fettem Weiß auf Aktionsrot. Bei wenig Platz wechselt das
Rabattfeld zuerst in die nächste Zeile. Bei einem Angebot ohne bezifferbaren Rabatt steht „Angebot“.
Bild- und Datenquellen stehen gesammelt unter „Datenquellen und Lizenzen“.
Der Preisverlauf zeigt Tagesbestpreise und nennt den Zeitraum einmal (iOS 90 Tage, Android und Web acht
Wochen). Hinweise haben eine einheitliche Schriftgröße und wiederholen die Erklärung zum Verlauf nicht.
Das Grundlayout und die Anzeige des Beobachtungsdatums direkt am Preis bleiben erhalten.

**Typografie und Bedienung beim Durchgehen der App und Website (16.12.2026).**

| Ansicht | Durchgängige Darstellung und Prüfung |
| --- | --- |
| Start, Suche und Angebote | Überschriften, Filter und Hinweise haben dieselben Rollen. Karten und Listen zeigen Packung, Preis, möglichen Rabatt und Beobachtungsdatum lesbar. Suche, Filter und Ansichtswechsel lassen sich auch bei wenig Platz bedienen. |
| Artikeldetail | Der aktuelle Preis ist der Blickfang. Preisverlauf und Preisalarm sind als zusammengehörige Abschnitte erkennbar. Aufklappen, Schließen und Zustände ohne Daten werden mitgeprüft. Hinweise, Beschreibungen und Statusmeldungen verwenden dieselbe Textrolle. |
| Korb und Profil | Zeilen, Sekundärtexte und Aktionen sind gleich aufgebaut. Mengensteuerung, Navigation und Öffnen und Schließen von Dialogen mit normaler und großer Schrift prüfen. |

Textrollen beibehalten, wenn der Inhalt ausklappt oder sich sein Zustand ändert. Titel und Preise bleiben
prominent. Hinweise verwenden die gut lesbare Grundgröße und wachsen mit der Systemschrift bzw. dem
Browser-Zoom. Hilfetexte und Erklärungen nur dort zeigen, wo sie für die nächste Aktion nötig sind. Die
Prüfung umfasst Hell und Dunkel sowie schmale Ansichten. Bestehende Preisbedingungen, Beobachtungsdaten
und Pflichtangaben bleiben sichtbar, wo sie zur Entscheidung benötigt werden.

Basics (Regel der Zentrale 13.12.2026): Die Reihe „Günstig in deiner Nähe“ kommt nur aus `public_basic_summary`
(nur Basics mit Preis aus den letzten 30 Tagen). Weicht die Packung von der Bezugsmenge ab, steht am Preis
„umgerechnet auf 400 g“ (Preis aus `comparable_price`); in „Preise je Markt“ zusätzlich die echte Packung mit
ihrem Preis („umgerechnet auf 400 g aus 1 kg für 7,49 €“). Packungstexte aus den Daten unverändert zeigen.
Android: ab 0.0.10. iPhone: ab 1.0.1 (4); „Preise je Markt“ wie Android in einer Zeile mit dem Artikel
(„Milbona Gouda (umgerechnet auf 400 g aus 250 g für 1,79 €)“). Die iPhone-App formatiert Packungstexte nicht um;
im Kartentitel bricht die Packung nur nicht in sich um (geschützte Leerzeichen, Text unverändert).

### Korb

Überschrift „Korb“, Umschalter „Einkauf · Favoriten“. Oben der Einkaufsplan (wo ist der Korb am
günstigsten), darunter die Artikel mit Menge. Aktionen: „Einkaufsmodus“, Märkte vergleichen, „Korb teilen“.

**„Korb leeren“ (Festlegung 13.12.2026 für alle drei Plattformen):** direkt über dem ersten Artikel links die
Anzahl („6 Artikel“), rechts der Knopf „Korb leeren“. Tippen leert ohne Rückfrage, danach etwa 5 Sekunden eine
Hinweisleiste mit „Rückgängig“. „Korb teilen“ bleibt oben, der Knopf unten entfällt.
**Android fertig (13.12.2026, ab 0.0.10, Commit fa6f89c):** wie festgelegt; bei Körben nur zum Lesen fehlt der
Knopf. „Erledigte entfernen (n)“ stand bisher in dieser Zeile und steht jetzt unter der Artikelliste.
**iPhone fertig (13.12.2026, auf `main`, Commit 4776c48, kommt mit 1.0.1 (3)):** wie festgelegt. „Korb teilen“
steht rechts neben der Überschrift „Korb“. „Korb geleert“ mit „Rückgängig“ ist eine dunkle Leiste unten, auch im
leeren Korb; mit VoiceOver bleibt sie 10 statt 5 Sekunden und wird vorgelesen. „Rückgängig“ holt Artikel, Mengen
und Haken zurück; was inzwischen neu im Korb liegt, bleibt. Der Knopf „Korb leeren“ auf „Einkauf erledigt!“ fragt
weiter nach, weil er auch „Nur erledigte entfernen“ anbietet.

**Preisalarm löschen (Festlegung 13.12.2026 für alle drei Plattformen, wie „Korb leeren“):** ohne Rückfrage, der
Alarm verschwindet sofort, danach etwa 5 Sekunden „Rückgängig“. Alarme im Konto löscht der Server erst nach Ablauf;
ein zweites Löschen macht das erste sofort endgültig.
**iPhone fertig (13.12.2026, Commit 4776c48, kommt mit 1.0.1 (3)):** auf „Mitteilungen“ als dunkle Leiste unten
(„Preisalarm für … gelöscht“), auf der Produktseite als Zeile „Preisalarm gelöscht“ mit „Rückgängig“ an der Stelle
des Alarms. Misslingt das Löschen auf dem Server, erscheint der Alarm wieder mit Meldung. Gerätealarme (ohne Konto)
kommen mit Zielpreis und Mitteilungs-Schalter zurück.

### Profil

Kopf mit Konto, Karte „Korblo Plus“, danach Gruppen mit farbigen Symbolzeilen: Standort, Meine Märkte,
Mitteilungen, Darstellung, Kassenbon, Datenquellen, Hilfe, Rechtliches.

## Android → iPhone übernehmen

_Trägt die Android-Sitzung ein (Ergebnis des Emulator-Rundgangs und der Analyse)._

- **Karte mit Filialen (Betreiberwunsch 12.12.2026, Android seit Version 0.0.7):** gleiche Zeile unter der Karte
  („14 Filialen von 6 Märkten im Umkreis von 5 km“). Abweichungen vom iPhone: Die Karte steht auf der Seite „Standort“ direkt unter den
  Umkreis-Chips (Start → Standort-Pille oder Profil → Standort & Radius), nicht in einem Blatt. Seit 0.0.10
  (13.12.2026) OpenStreetMap wie auf der Website, über MapLibre mit den freien Kacheln von OpenFreeMap; Google Maps
  blieb im Play-Build grau. Quellenzeile: „Karte: OpenFreeMap © OpenMapTiles · Daten und Filialen:
  © OpenStreetMap-Mitwirkende“. Je Filiale das Logo aus `chain_logos` auf Weiß, ohne Logo das Kürzel; dichte Filialen als eine Kachel mit
  Zähler wie auf dem iPhone (siehe unten), ohne Obergrenze. Ein Tipp zeigt Kette, Anschrift und Entfernung in einer Leiste unten auf der Karte. Beim
  Umstellen folgt der Kreis sofort; ein kleinerer Umkreis blendet Filialen sofort aus, ein größerer lädt sie im
  Hintergrund nach („· wird aktualisiert …“), gespeichert wird automatisch. Die Chips bleiben während der Suche
  bedienbar, es zählt die zuletzt gewählte Stufe.
  **TalkBack (ab 0.0.12):** MapLibre gibt seine Marker nicht an die Bedienungshilfen weiter (Rundgang 0.0.11: nur
  „Showing a Map created with MapLibre …“ im Baum). Die Karte ist darum für TalkBack ausgeblendet; läuft ein
  Screenreader, steht unter der Zeile mit der Anzahl „Nächste Filialen“ mit den zehn nächsten Filialen („Rewe,
  Königstr. 1, 70173 Stuttgart, 0,3 km“) und „und N weitere im Umkreis“. Für VoiceOver auf dem iPhone und die
  Website lohnt sich dieselbe Liste, falls deren Karten die Filialen ebenfalls nicht vorlesen.
- **Einführung fortsetzen:** Android beginnt nach einem Neustart mit gesuchtem Standort bei „Märkte“, und die
  Zurück-Taste geht einen Schritt zurück. iPhone: Den Schritt in `OnboardingView.swift` per `@AppStorage` merken
  (heute nur `@State`, danach beginnt sie wieder bei den Folien).
- **Keine Darstellungswahl in der Einführung:** Android entfernt den Umschalter Hell/Dunkel von Folie 1
  (Hauptursache für Flackern und Neuaufbau). Das iPhone hat ihn von Android übernommen und sollte ihn ebenso
  entfernen; die Wahl bleibt unter Profil → Darstellung.
- **Einführung kürzer:** Märkte als kompakte Liste mit festem Knopf „Weiter (n ausgewählt)“, Fortschritt auch beim
  Standort, keine eigene Seite „Kurze Einführung?“, danach direkt Start. Die kurze Einführung hat 5 Karten mit
  höchstens zwei Sätzen (Dein Korb, Ein Markt oder zwei, Einkaufsmodus, Teilen und Konto, Preise mit Datum) und
  kommt einmal als Hinweis-Karte „Kurze Einführung · 5 Karten, etwa eine Minute“. Die Fassung der Einführung
  hochzählen (Android: 3).
- **„Was kommt in den Korb?“ endgültig weglassen** (offener Punkt erledigt): Bei großer Schrift füllten Überschrift
  und Korb-Karte auf Android den ganzen ersten Bildschirm. `Wording.basketQuestion` kann entfallen.
- **Eine Hinweis-Karte mit fester Reihenfolge:** Standort fehlt → keine Märkte gewählt → Daten (Preise werden
  geladen, offline, Demo) → einmal die kurze Einführung. Nie zwei Karten gleichzeitig; Reihen ohne Inhalt fehlen
  ganz statt eines Leer-Hinweises.
- **Höchstens 12 Karten je Reihe auf Start** (Angebote in deiner Nähe, Günstig in deiner Nähe, Zuletzt angesehen).
- **Einkaufsplan-Karte bei großer Schrift:** oben Markt mit Logo, Name (bis zwei Zeilen) und Entfernung, darunter
  die Summe mit „Teilsumme (2 von 4 Artikeln)“, nie nebeneinander. Den Spar-Tipp in die Karte holen.
  `BasketSummary.swift` mit AX-Größen prüfen.
- **Einkaufsmodus:** Den Titel nur einmal zeigen (Kopf „Einkaufen bei …“). „Einkauf erledigt!“ mit nur einem Knopf
  „Zum Korb“, die Restzahl als Text. `ShoppingModeScreen.swift` und `ShoppingDoneScreen.swift` prüfen.
- **Kachel und Zeile:** Packung immer in eigener Zeile und nie abgeschnitten, auch bei großer Schrift; „+“ in der
  Preiszeile statt über dem Bild; ohne Preis eine ruhige Kachel „Noch kein Preis · Preis melden“ statt nichts. **iPhone fertig
  (14.12., ab 1.0.1 (4)).**
- **Angebote: Kategorie im Filter** als Vorschlag: Android führt Sortierung und Kategorie (nur Kategorien mit
  Angeboten, mit Anzahl) im Blatt „Filter“; bei über 250 Angeboten hilfreich.
- **Produktseite:** „Preis melden“ im festen Fuß nur, solange es keinen Preis gibt; sonst in der Gruppe „Stimmt
  etwas nicht?“ mit „Angebot schon vorbei?“ und „Fehler melden oder Vorschlag senden“.
- **Mitteilungen:** eine Seite für Eingang, Preisalarme und am Ende „Mitteilungen einstellen“; nur Schalter, die
  wirklich wirken (Preisalarme, Wochenangebote, Nachtruhe).
- **Profil:** Meine Märkte mit Detail „Alle“ bzw. „3 von 8“, Standort ohne PLZ „Ganz Deutschland“; „Einrichtung
  erneut starten“ unter Hilfe; Knopf „Anmelden“ statt „Mit E-Mail anmelden“, sobald Apple oder Google angeboten
  werden (`PriceAlertsScreen.swift:54`). Unter Rechtliches → „Deine Daten“ prüfen, ob „Daten exportieren“ und
  „Alle Daten löschen“ fehlen.
- **Start-Animation:** erst nach dem Launch Screen starten, erstes Bild deckungsgleich mit dem Startbild, nie auf
  das Netz warten (gespeicherten Stand zeigen, Preise im Hintergrund laden).
- **Markt-Logos:** dieselbe Tabelle `chain_logos` (Bucket `logos`, `chains/<chain_id>-v<n>.png`), die URL-Liste
  auf dem Gerät merken und als Ersatz ein Kürzel in Kettenfarbe zeigen; danach `Assets.xcassets/store-*.imageset`
  löschen.

## iPhone → Android übernehmen

_Trägt die iPhone-Sitzung ein._

**Android-Stand 14.12.2026 (geprüft im Code und im Rundgang mit 0.0.11):** Alle Punkte unten sind auf Android
umgesetzt. „Zuletzt angesehen“ (Gerät, „Gerade beobachtet“ nur als Ersatz ohne Angebote), „Meine Märkte“ für alle
gezeigten Preise, Daten-Hinweis als Karte im Inhalt, Butter-Karte mit „Du sparst bis zu …“ und „Preise je Markt“,
Favoriten mit Herz und „In den Korb“, Nachfrage bei „Einkauf fertig“, Filter-Blatt mit Chips und „N Treffer
zeigen“, „ob ein Markt reicht“, Karte mit Gruppen, Bitte um Bewertung, Einstieg ohne „Preise in deiner Nähe“ und
der Standort-Text („… und die Preise, die es dort schon gibt“). Abweichung beim Scanner: Android liest EAN-8,
EAN-13 und UPC und öffnet bei einem Treffer gleich die Produktseite; ohne Treffer gibt es „Erneut scannen“ und
„Nach Namen suchen“.

- „Zuletzt angesehen“ statt „Gerade beobachtet“ (siehe Start, Punkt 5). Auf dem iPhone merkt sich die App die
  zwölf zuletzt geöffneten Produkte auf dem Gerät.
- „Meine Märkte“ wirkt auf dem iPhone auf alle gezeigten Preise: Mit Standort zählen nur gewählte Ketten im
  Umkreis, ohne Standort nur die gewählten Ketten. Korb und Favoriten behalten alle gespeicherten Preise.
- Hinweise zu Demo-Daten, Offline-Stand und Standort stehen als kleine Karte im Inhalt der Seite, nicht als
  Streifen über der ganzen App. Mit frischen Live-Daten steht dort nichts.
- Produktseite: Butter-Karte „Günstigster Preis“ mit „Du sparst bis zu …“ und darunter „Preise je Markt“ mit
  Markt-Logo; je Markt steht der Abstand zum günstigsten Preis („günstigster“, „gleich günstig“, „+0,20 €“).
- Favoriten: jede Zeile hat sichtbar ein Herz zum Entfernen und „In den Korb“, nicht nur langes Drücken.
- „Einkauf fertig“ fragt auf dem iPhone nach („Alle n Artikel entfernen“ oder „Nur erledigte entfernen“), statt
  abgehakte Artikel still aus dem Korb zu nehmen.
- Filter als ein Blatt (Sortierung, Märkte, Kategorie, Eigenschaften) mit „N Ergebnisse zeigen“ unten fest;
  gesetzte Filter stehen als Chips zum Entfernen über den Treffern. „Nur Basics“ steht im Filter.
- Scanner auf der Startseite sucht das Produkt (auch EAN-8) und öffnet die Suche mit dem Code.
- Einführung, Folie 2: auf Android steht „ob sich ein Markt reicht“; richtig ist „ob ein Markt reicht“.
- **Karte mit Filialen und Umkreis (Betreiberwunsch 12.12.2026, abends):** Der Betreiber will die Karte aus der
  Expo-Fassung wieder in beiden Apps. iPhone: im Standort-Blatt unter den Umkreis-Chips eine Karte (Apple Karten)
  mit dem Umkreis als Kreis und einer Markt-Kachel je Filiale; ein anderer Umkreis wirkt sofort, auch vor dem
  Speichern. Ein Tipp auf eine Filiale zeigt Anschrift und Entfernung, darunter „14 Filialen von 6 Märkten im
  Umkreis von 5 km“ und die Zeile „Karte: Apple Karten · Filialen: © OpenStreetMap-Mitwirkende“. Android hat die
  Karte seit 0.0.7 auf der Seite „Standort“ (Abweichungen unter „Android → iPhone übernehmen“).
- **Karte: dichte Filialen als eine Kachel mit Zähler (iPhone, 13.12.2026).** Bei 10 km in einer Großstadt lagen
  180 Kacheln übereinander. Jetzt gilt: Würden sich zwei Kacheln überdecken (weniger als 36 Punkte Abstand beim
  aktuellen Maßstab), steht nur die nächste Filiale als Kachel, mit einer dunklen Marke „+3“ an der Ecke für die
  weiteren. Ein Tipp darauf vergrößert die Karte auf diese Filialen; liegen sie so dicht, dass auch der kleinste
  Ausschnitt (etwa 330 m) sie nicht trennt, wählt jeder Tipp der Reihe nach eine von ihnen. Die gewählte Filiale
  steht immer für sich. Nach jedem Zoomen oder Schieben wird neu gruppiert. Dadurch entfällt die Obergrenze
  „höchstens N Marker“: Gezeigt werden alle Filialen im Ausschnitt. Für Android und Website zum Übernehmen.
  **Android übernommen (13.12.2026, ab 0.0.9):** gleiche Regel (36 Punkte, die nächste Filiale führt, dunkle
  Marke „+3“ oben rechts, Tipp zoomt bis etwa 330 m, danach der Reihe nach wählen, gewählte Filiale steht für
  sich und ist rot umrandet, neu gruppiert nach jedem Zoomen oder Schieben, keine Obergrenze). Eigene Umsetzung in
  `mobile/src/lib/map-clusters.ts`. Abweichungen: Die gewählte Filiale zeigt Anschrift und Entfernung in einer Leiste
  unten auf der Karte (seit 0.0.10; bis 0.0.9 in Googles Info-Fenster); die gewählte Kachel ist doppelt so groß
  (44 statt 22 Punkte); ein Tipp auf die freie Karte hebt die Wahl auf.
- **Bitte um Bewertung und „Korblo weiterempfehlen“ (Auftrag A5 aus `docs/MARKETING.md`, iPhone 13.12.2026, auf
  `main`, noch in keinem Build).** Regel zum Übernehmen, damit beide Apps gleich fragen:
  - Ein Einkauf zählt als abgeschlossen, wenn im Einkaufsmodus der Abschluss „Einkauf erledigt!“ erschienen ist
    und der Einkaufsmodus danach zugeht. Je geöffnetem Einkaufsmodus zählt das höchstens einmal.
  - Gefragt wird nur in diesem Moment: etwa eine Sekunde, nachdem der Einkaufsmodus zu ist und der Korb wieder
    steht. Nie beim Start, nie auf einer anderen Seite, nicht über einem offenen Blatt und nicht, wenn die App
    inzwischen im Hintergrund ist oder der Korb verlassen wurde (dann verfällt die Anfrage nach fünf Sekunden).
  - Bedingungen: mindestens zwei abgeschlossene Einkäufe auf diesem Gerät, und die letzte Anfrage liegt
    mindestens 122 Tage zurück (ein Drittel Jahr, also höchstens drei Anfragen in zwölf Monaten).
  - Nur die Abfrage des Systems, kein eigener Dialog davor. iPhone: `requestReview` aus StoreKit; Android:
    In-App-Review von Google Play. Ob das System die Abfrage wirklich zeigt, entscheidet es selbst; Apple zeigt
    sie in TestFlight-Builds gar nicht, erst in der Store-Version.
  - Die App merkt sich dafür nur zwei Werte auf dem Gerät: die Zahl der abgeschlossenen Einkäufe und den
    Zeitpunkt der letzten Anfrage. Nichts davon geht an den Server. Mit Beispieldaten wird nie gefragt.
  - „Korblo weiterempfehlen“: Profil, Gruppe „Hilfe“, zwischen „Hilfe & Feedback“ und „Einrichtung erneut
    starten“ (Zeichen „Teilen“, grün). Der Eintrag öffnet das Teilen des Systems mit genau diesem Text:
    „Korblo: Supermarkt-Angebote vergleichen, Korb planen, gemeinsam Preise sammeln. https://korblo.de“
    (Korrektur der Koordination vom 13.12.2026: kein Versprechen „Preise in deiner Nähe“, siehe Kernbotschaft in
    `docs/MARKETING.md`, Abschnitt 1). Wort und Text stehen in der Wortliste in BRANDING.md.
  - iPhone: Regel in `ReviewPrompt` (PreisfuchsKit, mit Tests), Speicher in `ReviewPromptStore`, Auslöser im Korb
    (`ShoppingScreen`). Abweichungen von Android bitte unter „Android → iPhone übernehmen“ eintragen.
  - **Android übernommen (13.12.2026, ab 0.0.10):** gleiche Regel (zwei Einkäufe, 122 Tage, eine Sekunde nach der
    Rückkehr in den Korb, verfällt nach fünf Sekunden, nicht im Hintergrund, nie mit Beispieldaten), Teilen-Text
    „Korblo: Supermarkt-Angebote vergleichen, Korb planen, gemeinsam Preise sammeln. https://korblo.de“ (Koordination
    13.12.). Umsetzung: `mobile/src/lib/review-prompt.ts`, `use-review-prompt.ts`, Abfrage über `expo-store-review`.
    Abweichungen: Android zählt die gespeicherten Einkäufe („Einkauf abschließen“ mit mindestens einem Haken; ohne
    Haken gibt es keinen Abschluss) statt eines eigenen Zählers; „Alle Daten löschen“ setzt beides zurück. Als
    Beispieldaten gelten Demo-Preise und „offline ohne Zwischenspeicher“. Ein offenes Blatt im Korb prüft Android
    nicht.
- **Einstieg, erste Seite ohne „Preise in deiner Nähe“ (Koordination 13.12.2026, iPhone auf `main`, kommt mit
  Build 1.0.1 (3)).** Titel „Angebote vergleichen, bevor du losgehst“, Text „Sieh die Angebote der großen
  Supermärkte und wo Butter, Milch und Co. nach den bekannten Preisen am günstigsten sind.“ Seiten 2 und 3
  bleiben. Unverändert bleiben auch „Angebote in deiner Nähe“ und „Günstig in deiner Nähe“ auf Start sowie „In
  deiner Nähe“ auf der Produktseite: Sie erscheinen nur mit Standort und zeigen dann gefilterte Daten. Android:
  `mobile/src/components/onboarding.tsx`, gleicher Wortlaut (Wortliste in BRANDING.md). Aus demselben Grund
  verspricht auch der Standort keine Preise mehr: Schritt „Wo kaufst du ein?“ sagt „Gib deine Postleitzahl ein
  oder nutze deinen ungefähren Standort. Korblo zeigt dir die Supermärkte im Umkreis.“ (wie Android in
  `location-setup.tsx`), das Standort-Blatt „Korblo zeigt dir die Supermärkte rund um deine Postleitzahl und die
  Preise, die es dort schon gibt.“ Offen für Android: `einstellungen/standort.tsx` sagt noch „… und vergleicht
  ihre Preise“. **Android erledigt** (Stand 14.12.): Die Seite sagt „… und die Preise, die es dort schon gibt“.

## Verbesserungen aus dem Durchgang 13.12.

Auftrag der Koordination vom 13.12.2026: Jede Plattform geht alle Seiten durch, behebt Kleines sofort mit Tests
und trägt Größeres hier ein, mit Aufwand (klein, mittel, groß) und Empfehlung.

### iPhone

Grundlage: die Bilder aus `ios-checks` (hell, dunkel, größte Schrift, erster Start, echte Daten, Karte; neu dafür
`WalkthroughScreenshotTests` mit Marktvergleich, Einkaufsmodus, Profil-Unterseiten, Filter und Preisdetails) und
eine Durchsicht aller Dateien der App.

**Sofort behoben** (auf `main`, Commits a7a9b93, 71bfc32, dda8848, 6341c2b, 65be48d; kommt mit Build 1.0.1 (3)):

- **Suche:** Der Kategoriename zählt nicht mehr als Treffer. „milch“ fand vorher alles aus „Milch, Molkerei &
  Eier“ (164 Treffer mit Schokolade, Joghurt und Butter). Jetzt wie in der Android-App: Name, Marke, Packung.
  Treffer mit Preis stehen vor denen ohne Preis.
- **Suche, Kopf:** Nach dem Wischen fehlte der Titel und das Suchfeld rutschte nach unten.
- **Korb:** Bei Menge 1 ist das Minus ein Papierkorb und nimmt den Artikel heraus, wie Android und Web. Vorher
  war es ausgegraut; Entfernen ging nur per Wischen oder über das Blatt des Artikels.
- **Produktseite:** Schließen, Merken und Teilen bleiben beim Rollen oben stehen. Der Inhalt rollt nicht mehr
  unter den Greifer des Blatts.
- **Texte:** „Artikel entfernen“ statt „Alle 1 Artikel entfernen“, „1 Artikel … ist nicht eingerechnet“,
  „1 Zeile erkannt“. Zielpreis im Preisalarm mit zwei Nachkommastellen („1,50“ statt „1,5“). „Im Profil unter
  Mitteilungen“ statt „unter Alarme“. Die Einführung nennt keinen Kreis zum Abhaken mehr, den es im Korb nicht
  gibt. Der Knopf im Filter-Blatt heißt bei „Nur Basics“ „Basics zeigen“ (vorher stand dort die Zahl der Artikel).
- **Zustände:** Satz über „Katalog erneut laden“. „Erneut laden“ bei Preisalarmen nach einem Ladefehler.
  Bestätigung nach „Neuen Code senden“. Eine alte Fehlermeldung der Anmeldung steht beim nächsten Öffnen nicht
  mehr da. Nachfrage, bevor ein geprüfter Kassenbon verworfen wird. Doppelter Satz im Standort-Blatt entfernt.

**Danach fertig** (13.12. abends, auf `main`, kommt mit Build 1.0.1 (3)):

- **Anmelden mit Apple und Google** (Commit 08c0669): Reihenfolge Apple, Google, E-Mail wie Android. Apple nativ,
  Google im Anmeldefenster des Systems. Alle Knöpfe heißen „Anmelden“ statt „Mit E-Mail anmelden“. Abweichung von
  Android: Preis melden und Kassenbon bieten ebenfalls alle drei Wege an.
- **„Korb leeren“ und „Preisalarm löschen“** ohne Rückfrage mit „Rückgängig“ (Commit c94d59f, siehe „Korb“ oben).

**Größere Punkte** (Reihenfolge = Empfehlung):

| Nr. | Befund | Aufwand | Empfehlung |
|---|---|---|---|
| 1 | **Erledigt 14.12. (ab 1.0.1 (4)).** **Kachel:** Bei langen Namen fällt die Packung weg („Bio-Jogurt mild 3,8 % Fett Andechser Natur…“), der Umbruch trennt „20 × / 0,5 l“. Das „+“ liegt über dem Bild und auf Schrift-Kacheln in derselben Farbe. Kacheln ohne Preis sind kürzer (unruhiges Raster) und bieten kein „Preis melden“. | mittel | Als Nächstes, zusammen mit der Android-Kachel (steht schon unter „Android → iPhone übernehmen“): Packung in eigener Zeile, „+“ neben dem Preis. |
| 2 | **Große Schrift:** Die App deckelt die Schrift bei der größten Standardstufe; die fünf Stufen der Bedienungshilfen wirken nicht. Schon an der Grenze wird es im Korb eng (Name neben Preis und Mengenwähler) und in der Zeile über den Angeboten. | mittel | Vor der Einreichung im App Store zwei Stufen mehr zulassen und Korb, Produktseite und Angebote dafür umbauen. Android deckelt genauso; gemeinsam entscheiden. |
| 3 | **Erledigt 14.12. (ab 1.0.1 (4)): Tippfläche 44 pt, „Ganzer Umkreis“, mehr Rand beim Vergrößern, „Erneut versuchen“. Gruppen-Kachel bleibt beim Logo der nächsten Filiale wie Android: neutral stand in der Stadt fast kein Logo mehr auf der Karte.** **Karte:** Kacheln haben 30 pt Tippfläche (Regel 44 pt). Nach dem Tipp auf eine Gruppe sind Kacheln am Rand abgeschnitten und verdecken die Rechtszeile der Karte; es gibt keinen Weg zurück zum ganzen Umkreis. Eine Gruppe zeigt ein Logo, steht aber für mehrere Ketten. Bei einem Ladefehler fehlt „Erneut versuchen“. | mittel | Ein Paket nach 1.0.1 (3): Tippfläche, Knopf „Ganzer Umkreis“, Rand beim Vergrößern, neutrale Gruppen-Kachel. |
| 4 | **Einstieg:** Bis zu 13 Bildschirme. Drei der sieben Karten wiederholen frühere Seiten (aufteilen, Preise mit Datum, Märkte). Auf „Deine Märkte“ tun „Weiter (alle Märkte)“ und „Märkte später auswählen“ dasselbe; „Märkte suchen“ hat keinen Ladezustand. | mittel | Auf fünf Karten kürzen wie Android (steht schon unter „Android → iPhone übernehmen“), Darstellung von Seite 1 nehmen, Schritt zurück anbieten. |
| 5 | **Köpfe:** Suche und Kategorie haben den schwarzen Systemtitel, alle anderen Seiten den Kopf in Fredoka. Auf der Kategorie-Seite steht der Name zweimal. Das Suchfeld des Systems hat einen blassen Platzhalter (Kontrast 3,0:1) und einen anderen Text als auf Start („Lebensmittel suchen“ / „Produkt oder Marke suchen“). | mittel | Eigener Kopf mit eigenem Suchfeld wie auf Start; ein Text für alle drei Plattformen in die Wortliste. |
| 6 | **Tempo:** Korb, Favoriten und Einkaufsplan werden bei jedem Zugriff neu berechnet (jeder Tipp auf Menge oder Haken); die Angebotsliste bei jedem Neuzeichnen; die Suche rechnet bei jedem Buchstaben; Katalogseiten laden beim Zurückkommen neu; der Preisverlauf lädt bei jedem Aufklappen. | mittel | Zuerst Einkaufsplan und Angebote zwischenspeichern (im Einkaufsmodus spürbar), dann die Suche entprellen. |
| 7 | **Plus-Seite:** Die Tabelle nennt Gruppen, live geteilte Körbe, „Preisverlauf 8 Wochen / 12 Monate“, „Aufteilen auf Märkte 2 / 3“ und „Werbefrei“. Das gibt es auf dem iPhone nicht oder anders (Preisverlauf zeigt allen 90 Tage, Werbung gibt es keine). „Bald verfügbar“ steht neben „Testphase: Plus ist gerade für alle frei“, darunter „für jedes angemeldete Konto“. | klein–mittel | Entscheidung der Monetarisierung: Tabelle auf das kürzen, was es gibt, oder als Ausblick kennzeichnen. Betrifft Android genauso. |
| 8 | **Altes Datum nur über Farbe:** Ein Datum älter als 30 Tage ist braun statt grauviolett, sonst gleich. Wer Farben schlecht unterscheidet, sieht es nicht. | klein | Für alle drei Plattformen ein zweites Zeichen festlegen (z. B. Uhr-Symbol vor dem Datum), dann überall gleich. |
| 9 | **Restliche Zustände:** „Preis als ungeprüft melden“ bleibt grau, ohne zu sagen, was fehlt. „Andere Größen“ tut bei einem Ladefehler nichts. | klein | Nächste Runde, je ein kleiner Eingriff. |
| 10 | **Hinweis zum Umkreis:** „Preise von Ketten mit Filiale bis 5 km um 70173“ steht auf Start, Suche, Angebote, Korb und Produktseite und kostet jedes Mal eine Zeile; auf Start sagt es die Marke oben schon. | klein | Auf Start weglassen, sonst lassen. Entscheidung für alle Plattformen. |
| 11 | **Zeile „Deutschland“ unter der Kette** auf der Produktseite (wenn zum Preis kein Ort bekannt ist). Android zeigt sie nicht. | klein | Weglassen, wenn kein Ort bekannt ist. |
| 12 | **Angebote ohne Gültigkeit:** Karten in Listen zeigen nicht, bis wann ein Angebot gilt. Die Produktseite zeigt es („Angebot, gültig bis …“), aber nur, wenn die Daten ein Enddatum liefern; bei vielen Angeboten fehlt es. | klein–mittel | Entscheidung: „bis 20.12.“ an Angebotskarten zulassen (AGENTS.md erlaubt am Preis nur das Datum der Beobachtung). Enddatum in den Daten: Zentrale. |
| 13 | **Daten** (für die Zentrale): „Andere Größen“ zeigt „7,92 l“ und „7,931 l“ statt „24 × 0,33 l“; Packungen uneinheitlich („1,25L“, „100g“, „1l“, „1000 ml“); Namen mit Emoji („… Milch 🍀“), doppelter Marke („Andechser Heumilch Andechser Natur“) oder nur der Marke („Bree Weine“); in „Günstig in deiner Nähe“ ein Preis von vor 80 Tagen und ein Basic ohne Preis. | – | Auftrag an die Zentrale; die App zeigt, was die Daten liefern. |

Weiter offen und oben schon beschrieben: Ort statt Postleitzahl (mittel), Plus-Testphase vom
Server lesen (klein–mittel), Preis-Einordnung ohne Aufklappen (klein–mittel), Kategorie-Filter bei Angeboten,
„Stimmt etwas nicht?“ auf der Produktseite, ein Titel und ein Knopf „Zum
Korb“ im Einkaufsmodus, Eingang für Mitteilungen, „Deine Daten“ unter Rechtliches.

Geprüft und in Ordnung: Wortliste (Korb, Mitteilungen, Automatisch/Hell/Dunkel, „Meinen Standort verwenden“), nur
das Datum am Preis, keine Quelle am Preis, kein KI-Kennzeichen am Bild, keine Werbung, kein Versprechen von
Live-Preisen, deutsche Zahlen- und Datumsformate, dunkle Darstellung ohne eigene Fehler.

### Android

Geprüft mit Tests, Code-Durchsicht und dem Emulator-Rundgang auf 0.0.9 (ohne Port 8081). Gleich behoben, alles ab
0.0.10:

- ae97176: Titel auf Start je nach Standort, Warntexte in lesbarem Braun, Umbruch statt Abschneiden in Einkauf
  fertig, Datenquellen und Markt-Seite, Produkt „nicht gefunden“ mit Zurück und Erklärung, Vorlese-Rollen und
  -Beschriftungen für Eingabefelder und Knöpfe, Löschen im Preisalarm mindestens 44 Punkte.
- 0527af1: Gruppe teilt einen Korb über eine Auswahl im Blatt statt Systemdialog; Scanner „Nach Namen suchen“
  führt zur Suche; Marktvergleich zeigt „1 Artikel“ statt einer rohen ID; toter Code entfernt.
- dca3f0f: Externe Links melden, wenn sie sich nicht öffnen lassen; Einkaufsmodus zeigt beim Laden „Korb wird
  geladen …“ statt „0 von 0“.
- 99b2352: Wochenangebote in den Mitteilungen nie mit einem Datum in der Zukunft (sonntags); „im Markt kann der Preis
  abweichen“ in Einstieg und Einführung wie auf dem iPhone; Kontozeile im Profil zweizeilig statt abgeschnitten.
- 09261e0, fd7d980: neue Startseite (siehe „Start“ oben), Rundgang angepasst.

Größere Punkte, noch offen (Aufwand, Empfehlung):

| Punkt | Aufwand | Empfehlung |
|---|---|---|
| Produktseite unterscheidet „keine Verbindung“ nicht von „nicht gefunden“ (`mobile/src/lib/catalog.ts` verschluckt den Fehler) | mittel | Fehlerzustand „Keine Verbindung“ mit „Erneut laden“ wie bei den Preisalarmen; vor dem geschlossenen Test — **Android fertig (13.12., ab 0.0.12)** |
| Tippflächen unter 48 dp: Vorschläge in „Korb bearbeiten“, Chip in „Korrektur“, „Erkannten Text ansehen“ beim Kassenbon, Plus/Minus im Preisalarm (44), Abgleich-Zeile im Korb (etwa 32) | klein | in einem Durchgang auf 48 dp, mit Bildprüfung im Rundgang — **Android fertig (13.12., ab 0.0.12)**: dazu „Foto entfernen“ in „Korrektur“ und das X der Karte; alle über `TOUCH` (48 dp auf Android) |
| Preisalarm löschen ohne Rückfrage und ohne „Rückgängig“ (Blatt und Seite des Alarms) | klein | wie „Korb leeren“: sofort löschen, 5 Sekunden „Rückgängig“; für alle Plattformen festlegen — **Android fertig (13.12., ab 0.0.12)**: „Mitteilungen“, Alarm-Seite und Blatt ohne Rückfrage; unten „Preisalarm gelöscht · Rückgängig“ über allen Seiten; Konto-Alarme löscht der Server erst nach 5 s oder wenn die App in den Hintergrund geht |
| Dunkler Modus: Produktbilder stehen als weiße Kästen auf dunklem Grund | mittel | Bild auf heller Karte mit Rundung und feinem Rand, gleiche Lösung wie iPhone — **Android fertig (13.12., ab 0.0.12)**: im dunklen Modus liegt jedes Foto auf heller Fläche mit der Rundung des Rahmens und feinem Rand; ohne Foto bleibt die dunkle Schrift-Kachel |
| Große Schrift (1,3): Umschalter Kacheln ↔ Liste in „Angebote“ rutscht in eine eigene Zeile, Platzhalter der Suche und Kategorienamen abgeschnitten, eine Marktkarte füllt den Bildschirm | mittel | Kopfzeilen ab Schrift 1,3 zweizeilig planen, Kategorienamen zweizeilig — **Android fertig (13.12., ab 0.0.12)**: „Angebote“ ab Schrift 1,1 oder unter 380 dp Breite in zwei Zeilen (Märkte und Filter, darunter Anzahl und Umschalter); Kategorienamen der Suche bis drei Zeilen; Platzhalter „Produkt oder Marke“ ohne „suchen“. Marktkarte (Einkaufsplan-Karte im Korb, Rundgang 0.0.11): ab Schrift 1,1 Knopf kurz „Einkaufen“ (TalkBack: „Einkaufen bei …“) neben „Märkte vergleichen ›“, eine Zeile weniger; Schwelle für alles in `lib/font-scale.ts` |
| Suche „Milch“: allgemeine Milch steht hinter Treffern wie Milchschokolade | mittel | wie iPhone (41e5bef): Treffer am Wortanfang und mit Preis zuerst; gemeinsame Regel festhalten — **Android fertig (13.12., ab 0.0.12)**, **iPhone fertig (14.12., ab 1.0.1 (4))**, Regel unter „Suche“ Punkt 4 |
| Korb beim ersten Start mit 4 Beispielartikeln | mittel | leer starten; der leere Korb zeigt schon Vorschläge — **Android fertig (13.12., ab 0.0.12)**: leer und ohne vorgegebene Favoriten; ältere Installationen behalten ihren Korb |
| Einstieg und Einführung: Schrift und Lage von „Überspringen“ verschieden | klein | eine gemeinsame Kopfzeile — **Android fertig (13.12., ab 0.0.12)**: `components/skip-header.tsx`, „Überspringen“ fett 15, rechts am Seitenrand (20 dp), links optional der Kicker |
| Entfernungen mal „4 km“, mal „0,3 km“; drei Stellen formatieren selbst | klein | überall `formatKm` — **Android fertig (13.12., ab 0.0.12)**: Einstieg, Preisvergleich, Marktvergleich, Korb und Marktseite nutzen `formatKm` („4 km“, „0,3 km“) |
| Blätter uneinheitlich (Greifer oder X, Schriftgrößen, Emoji) | mittel | ein Blatt-Baustein für alle Blätter — **Android fertig (13.12., ab 0.0.12)**: `components/sheet-header.tsx` in allen acht Blättern (Preisalarm, Preis melden, Korrektur, Meine Körbe, Korb bearbeiten, Korb teilen, Filter): Titel Fredoka 22, rechts „Schließen“; kein Emoji mehr im Titel („„Wocheneinkauf“ teilen“) |
| Einkaufsmodus „ca. 2,69 €“ ist eine Teilsumme ohne Hinweis; Hinweis zur Teilsumme im Korb doppelt | klein | „Teilsumme (2 von 4 mit Preis)“ wie im Korb; doppelten Hinweis streichen — **Android fertig (13.12., ab 0.0.12)**: Einkaufsmodus zeigt unter „1 von 4 erledigt · ca. 2,69 €“ „Teilsumme (2 von 4 Artikeln)“; im Korb steht die Anzahl nur noch unter der Summe, darunter „Für Milch fehlt ein Preis“ |
| Konto: Titel „Anmelden“ doppelt (Kopf und Inhalt); Plus-Tabelle mit leerer Zelle und ungleich dicken Haken | klein | Überschrift im Inhalt streichen; Tabelle angleichen — **Android fertig (13.12., ab 0.0.12)**: „Anmelden oder registrieren“ fehlt auf der Seite „Anmelden“ (bleibt bei Kassenbon und Korrektur); Haken und „nicht enthalten“ als gleich große Symbole in beiden Spalten, jede Zeile als ein Satz für TalkBack |
| Rundgang öffnet die Produktseite nicht (tippt auf eine feste Stelle) | klein | im Rundgang über den Text der ersten Karte tippen — **fertig (13.12.)**: `first_result()` in `scripts/play_screenshots.py` sucht die oberste antippbare Karte mit dem Suchwort; Rundgang und Store-Bilder nutzen es |

Zum Prüfen auf dem Handy (im Emulator nicht sicher zu sehen): Einstieg auf kleinem Handy mit Schrift 1,25, Plus-Tabelle
bei großer Schrift, Höhe der Standort-Fläche ohne Karte (fest 120), Vorlesen des Löschknopfs in den Mitteilungen,
ob die Karte auf der Seite „Standort“ das Rollen schluckt.

Daten (für die Zentrale): Barilla Spaghetti zeigt ein Bild von Penne; einige Namen und Einheiten sind kryptisch;
bei einem Hähnchenartikel stehen ein Fisch-Platzhalter und vertauschte Marke und Name.


### Android am 18.12.2026

- Start zeigt „Oft gekauft“ auch bei fehlendem Packshot mit der vorhandenen Schrift-Kachel. Bei Basics stammen
  die Preise aus derselben Abfrage wie im Korb. Korbzugänge und Haken sind im lokalen Verlauf unterscheidbar.
- Start und Korb verwenden die gleiche Marktauswahl je Korb. Ohne eigene Auswahl gilt der günstigste Markt mit
  vollständiger Abdeckung. Bei Lücken steht „Teilsumme (x von y Artikeln)“. Ein Tipp auf einen benannten Korb
  aktiviert die bestehende Liste samt Mengen und öffnet „Korb“. In „Meine Körbe“ legt „Für Einkauf kopieren“
  eine eigene aktive Liste mit denselben Artikeln und Mengen ohne Haken an. Der Abschluss entfernt erledigte
  Artikel aus der Kopie. Der Ursprungskorb bleibt für den nächsten Einkauf verfügbar.
- Nach erfolgreicher Katalogantwort übernimmt die Android-Textsuche die Serverreihenfolge innerhalb der
  Treffergruppen. Sechs Einträge je Gruppe, „Mehr zeigen“ sowie Preis-, Angebots- und Nutzerfilter bleiben.
  Sobald der Katalog `search_kind` liefert, steht die bestätigte Produktart bei der Packungsmenge in der
  Textsuche. Antworten ohne bekannte Art und exakte GTIN nutzen die bisherige Metazeile.
  Die öffentliche Abfrage mit `only_priced` lieferte am 18.12. 21 Treffer für Wasser, 4 für Stilles Wasser,
  12 für Sprudelwasser und 11 für Katzenfutter. Whiskas und GTIN 3057640186158 geprüft.
- Auf kleinen Bildschirmen steht der Preis in der Suchzeile unter Name und Metazeile. Der native Rundgang
  prüfte Start, Korb, Suche und den erneuten Einkauf aus demselben gespeicherten Korb in Hell und Dunkel.
  [Android-Checks mit 737 Tests](https://github.com/HamidK193/Korblo/actions/runs/50323647063) ·
  [Emulatorbilder und UI-Bäume](https://github.com/HamidK193/Korblo/actions/runs/50324766403/artifacts/17242139904).
- **Interner Google-Play-Test:** 0.0.27, Versionscode 32, aus `main` (654a782). Die Suchvorschläge stehen
  unter der ersten Sechsergruppe für Schokolade, Schokolade & Riegel, Wasser und Katzenfutter. Die aktive Version
  wurde am 18.12.2026 im Track `internal` bestätigt.
  [Android-Checks mit 742 Tests](https://github.com/HamidK193/Korblo/actions/runs/50365025635) ·
  [Emulatornachweise](https://github.com/HamidK193/Korblo/actions/runs/50366568759/artifacts/17259718220) ·
  [Build und Tracknachweis](https://github.com/HamidK193/Korblo/actions/runs/50366568759/job/155403427593).

### Android am 20.12.2026

Aus der Einführung führt „Produkte suchen“ direkt zur Suche ohne Konto oder Standort. Im leeren Korb
erklärt ein Satz „In den Korb“ und der Hauptknopf führt zur Suche. Vorschläge verwenden nur eigene
Favoriten. Die Korbsumme zeigt Preisabdeckung und ältestes Beobachtungsdatum, bei Lücken weiterhin
die Teilsumme. Angebote unterscheiden Laden, Fehler mit Wiederholung und eine geladene leere Liste.
Bei der erneuten Abfrage desselben Suchworts bleiben Katalogtreffer sichtbar. Eine Freigabe über
die Mitteilungseinstellungen ist erst bei einem vorhandenen Preisalarm möglich.

„Körbe verwalten“ steht im Korb-Kopf und im Profil unter „Einkauf“. Die Übersicht zeigt eigene
und gemeinsame Körbe, öffnet nach der Auswahl den Korb-Tab und führt direkt zu Gruppenmitgliedern,
zum Einladungslink und zur Code-Eingabe. Gruppen ohne Korb erscheinen ebenfalls in der Übersicht.

### iPhone UX v3 (18.12.2026)

- Mehrere Körbe sind ab TestFlight **1.0.1 (8)** verfügbar. Beim Update bleiben die Artikel, Mengen, Haken
  und die Marktwahl des bisherigen Korbs erhalten. „Körbe verwalten“ öffnet die gespeicherten Körbe.
  „Für Einkauf kopieren“ übernimmt Artikel und Mengen ohne Haken in einen aktiven Korb „(Einkauf)“.
  Der gespeicherte Korb bleibt für den nächsten Einkauf verfügbar.
- Der iPhone-13-Lauf bestand 111 App-Unit-Tests und drei UI-Tests. Der Montagskorb ließ sich nach dem
  Einkaufsabschluss erneut kopieren. Die Live-Suche zeigte belegte Produktarten und Packungsgrößen und
  prüfte Marke sowie exakte GTIN. [iPhone-13-Abnahme](https://github.com/HamidK193/Korblo/actions/runs/50316090405) ·
  [Screenshots](https://github.com/HamidK193/Korblo/actions/runs/50316090405/artifacts/17236658222)
- Am 18.12.2026 bestätigte Apple die Beta-Freigabe und externe Verfügbarkeit von Build 8 in der bestehenden
  Gruppe „Freunde & Familie“. [TestFlight-Build](https://github.com/HamidK193/Korblo/actions/runs/50321806384) ·
  [Bestätigter Beta-Status](https://github.com/HamidK193/Korblo/actions/runs/50325441034)

### iPhone am 20.12.2026

„Produkte suchen“ führt aus der Einführung direkt in die Suche. Ohne Treffer lassen sich gesetzte
Filter zurücksetzen und das Suchwort bleibt erhalten. Bei einer Wiederholung bleiben die geladenen
Treffer derselben Katalogabfrage sichtbar. Angebote zeigen einen eigenen Lade- und Fehlerzustand,
im Korb ist bei einem Preisfehler eine Wiederholung möglich. Vollständige Korbsummen zeigen die
Anzahl der bepreisten Artikel neben dem vorhandenen Beobachtungsdatum.

„Körbe verwalten“ steht im Korb-Kopf und im Profil unter „Einkauf“. Eigene Körbe sind auch
als Gast zugänglich. Die Übersicht zeigt Gruppen samt gemeinsamen Körben und Mitwirkenden
und führt zu Mitgliedern, Einladungslink und Code-Eingabe. Nach der Auswahl öffnet sich der Korb-Tab.

## Offene Punkte

- **Markt-Logos aus der Datenbank:** iPhone und Android liefern keine Logos mehr mit. Beide lesen die Tabelle
  `chain_logos` (Spalten `chain_id` wie in `data/chains.json`, `logo_url` mit https, Bilder im öffentlichen Bucket
  `logos`) und speichern die Logos auf dem Gerät. Ohne Eintrag oder ohne Netz steht ein Kürzel in Kettenfarbe
  (Android `mobile/src/data/chain-badges.ts`, iPhone `ChainBadge` mit denselben Werten). Die Zentrale pflegt
  Tabelle und Bilder (`data/chain_logos/`, Workflow `publish-chain-logos.yml`); die Adresse eines Logos ändert
  sich mit dem Bild, also immer `logo_url` aus der Tabelle lesen. Das iPhone liest PNG, JPEG und WebP, kein SVG.
- **Kontenabgleich mehrerer Körbe:** Der angemeldete Durchlauf mit demselben Testkorb auf iPhone, Android
  und Web steht aus. Die vorhandenen Prüfpfade verwenden Demo-Daten oder simulierte Konten. Ein dafür
  freigegebenes gemeinsames Testkonto ist im Projekt nicht dokumentiert.
- **Plus-Testphase auf dem iPhone:** Die App zeigt „Plus ist gerade für alle frei“ über eine feste Einstellung
  (`PlusScreen.isOpenPhase`), sie liest den Server-Schalter `plus_open_phase` noch nicht.
- **Standort auf dem iPhone:** Postleitzahl und Umkreis, seit 13.12.2026 (Build 1.0.1 (2)) auch „Meinen Standort
  verwenden“ im ersten Start und im Standort-Blatt: ungefährer Standort, einmal je Tipp, Apple rechnet ihn in
  die Postleitzahl um, an Korblo geht nur die Postleitzahl. Knopf und kleine Zeile darunter („nur ungefähr,
  nie genau“) heißen wie auf Website und Android (Wortliste in BRANDING.md; auf dem iPhone ab
  Build 1.0.1 (3)). Apple nennt für den ungefähren
  Standort keine feste Zahl; auf dem Land kann er gröber sein. Ort statt PLZ fehlt auf dem iPhone noch.
- **Preis-Einordnung auf der Produktseite (iPhone):** erscheint erst, wenn der Preisverlauf aufgeklappt wurde.
- **Startseiten-Zeile „Was kommt in den Korb?“:** endgültig nach der Android-Analyse. Auf dem iPhone derzeit
  nicht gezeigt.

## Für die Website

Übergabe an `web/`. Abhaken, wenn es auf der Website umgesetzt ist.

**UX v3 (18.12.2026) in `/app/`:**

- Start zeigt den aktuellen Korb mit Einkaufsaktion sowie bis zu zwei vorhandene Kontokörbe. Der Browser zählt
  Zugänge zum Korb und abgeschlossene Einkäufe getrennt. „Oft gekauft“ übernimmt ohne Verlauf Favoriten und
  zuletzt angesehene Artikel. Angebote berücksichtigen diese Kategorien und die Märkte abgeschlossener Einkäufe.
- Im Korb stehen die Vergleichssumme und bis zu zwei Alternativen über der Artikelliste. „Einkaufen“ ist die
  Hauptaktion. Teilen, Verwalten, Bon-Scan, Marktauswahl, Karte, Route, Vergleich und Leeren stehen im Menü.
  „Für Einkauf kopieren“ öffnet eine persönliche Kopie des aktiven gespeicherten Korbs. Artikel und Mengen
  bleiben in der Vorlage, und in der Kopie beginnt der Einkauf ohne Haken.
- Die Suche zeigt zuerst sechs Kategorien. Texteingaben auf der Suchseite verwenden die Reihenfolge von
  `catalog_page`, sofern die Sortierung auf „Empfohlen“ steht. Preis- und Nutzerfilter greifen auf die
  Preisbeobachtungen der exakten Artikel zu. Die Liste beginnt mit sechs Treffern und kann über „Mehr zeigen“
  erweitert werden. Exakte Barcodes lassen sich per Nummer suchen oder auf unterstützten Browsern scannen.
  Bei kalter Suche bekommt die Katalogseite Vorrang. Offene Start- und Sammelpreisabfragen werden bei Bedarf
  abgebrochen. Fertig geladene Preise bleiben beim Tabwechsel verfügbar.
  Liefert die Katalogsuche eine belegte Produktart (`search_kind`), steht sie bei Texteingaben im vorhandenen
  Untertitel. Ist die Bezeichnung bereits im Produktnamen sichtbar, erscheint sie dort einmal.
- Öffnet man einen Artikel von Start, bleibt sein Kartenbild verfügbar, während die Details geladen werden.

- [x] Wörter: „Korb“ statt „Liste“ in allen sichtbaren Texten nach BRANDING.md (Web-App und Info-Seite, 12.12.2026).
      Interne Namen, Anker (`#listen`) und Speicherschlüssel bleiben.
- [x] Start: keine große Überschrift, kein Einkaufsplan, „Angebote in deiner Nähe“, „Günstig in deiner Nähe“,
      „Zuletzt angesehen“ (zwölf Produkte, nur im Browser). „Gerade beobachtet“ nur als Ersatz ohne Angebote.
- [x] Suche und Angebote: Tabs wie in den Apps (Start · Suche · Angebote · Korb · Profil). Suche ohne Suchwort mit
      „Zuletzt gesucht“ und Kategorien; mit Suchwort Zeile mit Trefferzahl, „Filter (n)“ und Kacheln ↔ Liste;
      gesetzte Filter als Chips zum Entfernen. Angebote mit Menü „Märkte“, Sortierung und Umschalter; die Ansicht
      gilt für beide und bleibt gespeichert.
- [x] Hinweis-Karte statt Streifen für Demo und Standort (mit Live-Daten und Standort steht dort nichts).
- [x] Korb und Profil aufgeräumt: Korb mit Einkaufsplan oben und Artikeln darunter; Profil als Konto, Plus-Karte und
      Gruppen mit Symbolzeilen, Unterseiten mit gemeinsamem Kopf.
- [x] Produktseite wie auf dem iPhone (13.12.2026): Karte „Günstigster Preis“ mit „Du sparst bis zu …“ (Abstand
      zum teuersten Markt, bei verschiedenen Packungen je Einheit), darunter „Preise je Markt“ mit Logo aus
      `chain_logos` und dem Abstand zum günstigsten Preis je Markt; Datum klein unten rechts, keine Quelle am Preis.
- [x] Profil wie in der Android-App (13.12.2026): Titel „Profil“, Konto-Karte, Plus-Karte, dann Gruppen Einkauf
      (Standort, Meine Märkte, Mitteilungen, angemeldet Meine Körbe und Familie & Gruppen, Preis melden per
      Kassenbon), App (Darstellung, Datenquellen, Rechtliches als Unterseite mit Impressum und Datenschutz), Hilfe
      (Einführung ansehen = Info-Seite, Hilfe & Feedback = Support-Seite) und angemeldet Konto (Abmelden, Konto
      löschen). „Meine Körbe“ bleibt im Profil, weil die Website keinen Korb-Wähler im Kopf hat.
- [x] Favoriten mit sichtbarem Herz zum Entfernen und „In den Korb“ je Zeile (13.12.2026): im Korb der Umschalter
  „Einkauf · Favoriten“, im Produkt das Herz oben rechts. Favoriten bleiben im Browser (wie in den Apps auf dem Gerät).
- [x] Einkaufsmodus (13.12.2026): im Korb „Einkaufen bei …“ unter dem Einkaufsplan; Artikel nach Markt („Zuerst …“,
  „Dann …“) und Gang, Abhaken per Tippen, Fortschritt, der Bildschirm bleibt an. „Einkauf abschließen“ nimmt die
  abgehakten Artikel aus dem Korb (mit „Rückgängig“), danach „Einkauf erledigt!“ mit geschätzter Summe. Die Haken
  bleiben im Browser; mit der App werden nur die Korb-Artikel abgeglichen, nicht die Haken.
- [x] Artikelkatalog ohne Suchen erreichbar (13.12.2026): Suche ohne Suchwort zeigt unter den Kategorien die Karte
  „Artikelkatalog“.
- [ ] Punkte aus „Android → iPhone übernehmen“, sobald sie dort stehen.
- [x] Markt-Logos aus der Datenbank (13.12.2026): Tabelle `chain_logos` (`chain_id` wie in `data/chains.json`,
  `logo_url`), die zuletzt geladene Liste liegt im Browser. Ohne Eintrag, ohne Netz oder wenn das Bild nicht lädt,
  steht das Kürzel in Kettenfarbe (Werte wie `mobile/src/data/chain-badges.ts`). Die neun mitgelieferten Logos
  sind aus `web/` entfernt.
- [x] Karte mit Filialen (Betreiberwunsch 13.12.2026, 02:12 Uhr: OpenStreetMap, nicht Apple Maps): im
  Standort-Panel und unter Profil → Standort direkt unter der Umkreis-Auswahl. Leaflet mit OSM-Kacheln
  (`tile.openstreetmap.org`, kein Schlüssel), der Umkreis als Kreis geht sofort mit; je Filiale der
  Standardketten das Logo aus `chain_logos` (sonst Kürzel). Ein Klick zeigt Kette, Anschrift und Entfernung.
  Seit 18.12. passt das vollständige Logo in die 32-px-Kachel. Darunter öffnet die kurze Zusammenfassung
  „13 Filialen · 7 Ketten“ alle Adressen nach Entfernung. Die Liste ist auch per Tastatur erreichbar.
  „© OpenStreetMap-Mitwirkende“ steht auf der Karte. In der Mitte liegt die Postleitzahl. Leaflet lädt erst mit
  der Karte. Kachel-Regeln der OSM Foundation: Namensnennung auf der Karte, kein Vorabladen, nur der
  Zwischenspeicher des Browsers. Wird ein anderer Kachel-Anbieter nötig (Last, Regeln), hier vermerken.
- [x] Karte: dichte Filialen als eine Kachel mit Zähler (13.12.2026, wie iPhone): Leaflet.markercluster mit
  36 px Radius (seit 18.12.); die Kachel zeigt das Logo der nächsten Filiale und eine dunkle Marke „+N“ an der Ecke, ein Klick
  vergrößert auf die Gruppe. Abweichung: Liegen Filialen auch im kleinsten Ausschnitt übereinander, fächern sie
  sich auf, statt per Klick der Reihe nach gewählt zu werden. Keine Obergrenze mehr: alle Filialen im Umkreis
  (Marktsuche bis 400 statt 80 Märkte; 70173 bei 10 km: 178 Filialen von 8 Märkten).
- [ ] **Korb ohne Namen:** Ein Korb ohne Namen heißt auf dem Server jetzt „Korb“ (Android `serverListName` in
  `mobile/src/lib/cloud-lists.ts`, seit Commit 9939f11). Die Website legt neue Körbe schon mit „Korb“ an
  (`useCloudBasket.ts`). Beim Umbenennen (`cloudLists.ts`, `p_name: name.trim().slice(0, 40)`) ebenso `|| "Korb"`
  setzen, damit nie ein leerer Name auf dem Server landet, und einen leeren Namen in der Anzeige als „Korb“ zeigen.
- [x] **Markt-Logos aus der Datenbank** (Website seit 13.12.2026, siehe oben). Zur Quelle: Quelle der Wahrheit ist
  die Supabase-Tabelle `public.chain_logos` mit `chain_id text primary key` (Ketten-ID aus `data/chains.json`:
  lidl, aldi, aldi_nord, rewe, edeka, kaufland, penny, netto, norma), `logo_url text not null` (nur https) und
  `updated_at timestamptz`. RLS: Lesen für anon und authenticated, Schreiben nur service_role (wie `basic_images`).
  `retailers.id` passt nicht, weil Netto aus zwei Händlern besteht und die Apps Ketten zeigen. Die Dateien liegen
  im öffentlichen Bucket `logos` (nur image/png, höchstens 64 KB) unter `chains/<chain_id>-v<n>.png` als
  256 × 256 Quadrat-Kachel mit `Cache-Control max-age=31536000`; eine neue Fassung bekommt einen neuen Dateinamen.
  URL-Schema: `https://<projekt>.supabase.co/storage/v1/object/public/logos/chains/<chain_id>-v<n>.png`. Android
  (`mobile/src/lib/chain-logos.ts`) lädt die 9 Zeilen einmal je Start, speichert die Liste in AsyncStorage
  `korblo-chain-logos-v1` und lädt die Bilder per expo-image vor (memory-disk); `StoreBadge` zeigt sie an. Die
  Ausweichanzeige erscheint ohne URL, offline vor dem ersten Laden und bei Ladefehler: ein abgerundetes Quadrat in
  Kettenfarbe mit Kürzel (22 dp, z. B. „Li“) bzw. kurzem Namen (44 dp, z. B. „REWE“) aus
  `mobile/src/data/chain-badges.ts`, später aus `data/chains.json` `badge`; `accessibilityLabel` ist immer der
  Kettenname. Die App liefert keine Logo-Dateien mehr mit.
- [x] **Gemeinsame Schlüssel:** Android nutzt `korblo-view-v1` (Werte `grid` / `list`, Standard Kacheln) und
  `korblo-recent-products-v1` (12 Produkte) mit denselben Namen wie die Website (`web/src/recent.ts`).
- [ ] **Start:** höchstens 12 Karten je Reihe; die Überschrift „Was kommt in den Korb?“ ist endgültig gestrichen
  (bestätigt).
- [ ] **Hinweis-Karte:** Reihenfolge Standort fehlt → keine Märkte → Daten (lädt, offline, Demo) → einmal die
  Einführung; höchstens eine Karte, leere Reihen fehlen ganz.
- [ ] **Angebote:** bei rund 286 Einträgen stückweise zeichnen (z. B. 40, dann „Mehr laden“). Optional „Kategorie“
  im Filter wie auf Android (Sortierung und Kategorie im Blatt „Filter“, Märkte als eigene Pille).
- [ ] **Kachel und Zeile:** Packung in eigener Zeile und nie abgeschnitten; unten links die Kette, unten rechts nur
  das Datum; ohne Preis „Noch kein Preis · Preis melden“ statt nichts (`web/src/ProductCard.tsx` prüfen).
- [ ] **Profil:** „Familie & Gruppen“ in der Gruppe Einkauf (wie Android). Mitteilungen als eine Seite mit Eingang,
  Preisalarmen und „Mitteilungen einstellen“; nur Schalter mit Wirkung. Datenschutz unter Rechtliches → „Deine
  Daten“, keine Einwilligungs-Schalter, solange es keine Werbung gibt.
- [ ] **Plus-Karte:** abgemeldet „Testphase: mit Konto gerade für alle frei.“ und Knopf „Anmelden und Plus nutzen“;
  „Werbefrei“ nicht als Vorteil nennen, solange es keine Werbung gibt.
- [ ] **Produktseite (optional):** „Preis melden“ unten nur ohne Preis, sonst in der Gruppe „Stimmt etwas nicht?“
  (gilt auch für `ProductDetailDialog.tsx`).
- [x] **Korb:** „Einkauf · Favoriten“ gibt es auf der Website seit 13.12.2026 (siehe oben); Android hat dazu einen
  Umschalter unter dem Kopf „Korb ˅“ mit „Korb teilen“.

Entscheidungen der Website-Sitzung (12.12.2026, leicht zurückzunehmen): Der Artikelkatalog ist kein eigener Tab mehr,
sondern hängt an der Suche („Im ganzen Artikelkatalog suchen“ und die Karte „Artikelkatalog“ ohne Suchwort). Die
Kategorie wirkt in der Suche als Filter. Seit 13.12.: Einkaufsmodus ohne Rückfrage bei teilweise abgehakten
Artikeln (Android fragt); „Rückgängig“ ersetzt die Frage.

## Stand je Plattform

| Punkt | iPhone | Android | Website |
|---|---|---|---|
| Wörter „Korb“ | fertig (12.12., `ios/Preisfuchs/App/Wording.swift`) | in Arbeit | fertig (12.12.) |
| Start entschlackt | fertig (12.12.) | Analyse läuft | fertig (12.12.) |
| Filter kompakt, Kacheln ↔ Liste | fertig (12.12.) | Analyse läuft | fertig (12.12.) |
| Korb und Profil aufgeräumt | fertig (12.12.) | Analyse läuft | fertig (12.12.) |
| Start-Animation und Einführung | fertig (12.12.) | vorhanden | – |
| Bilder nur aus der Datenbank | fertig (12.12.; Logos aus `chain_logos`, sonst Kürzel) | in Arbeit | fertig (13.12.; Logos aus `chain_logos`, sonst Kürzel) |
| Mehrere Körbe | verfügbar in [TestFlight 1.0.1 (8)](https://github.com/HamidK193/Korblo/actions/runs/50325441034) | vorhanden | vorhanden |
| Karte mit Filialen und Umkreis | fertig (12.12., Standort-Blatt) | fertig (12.12., Seite „Standort“, ab 0.0.7; ab 0.0.10 OpenStreetMap statt Google Maps) | fertig (13.12., Standort-Panel und Profil, OpenStreetMap) |
| Karte für Screenreader: Karte ausgeblendet, darunter „Nächste Filialen“ (10 nächste: Kette, Anschrift, Entfernung; „und N weitere im Umkreis“) | nicht nötig (14.12.): VoiceOver liest jede Kachel der Karte, eine Filiale als „Kette, Anschrift, Entfernung“, eine Gruppe als „N Filialen: Ketten“ mit dem Hinweis „Vergrößert die Karte“. Bei 70173 und 5 km sind alle 67 Filialen in 10 Kacheln erreichbar. Geprüft mit `LiveScreenshotTests/testLiveMapVoiceOver` samt Xcodes Prüfung der Bedienungshilfen | fertig | fertig (14.12.; vorher las der Screenreader nur 2 von 13 Filialen, Gruppen als „+4“) |
| Artikel ohne Preis nirgends anzeigen (Betreiber 14.12.2026): Start, Suche, Kategorien, Angebote, Katalog, „Andere Größen“, „Ähnliche Produkte“, Basics, Scanner-Treffer nur mit Preis (has_price bzw. Preis in den Sichten); Korb und Favoriten behalten eigene Artikel mit „Noch keine Preisbeobachtung“; Barcode ohne Preis öffnet weiter die Produktseite | fertig auf `main` (14.12., ab 1.0.1 (5)): Suche und Vorschläge, Kategorie, Katalog (`catalog_page` mit `only_priced`, nach einem Scan ohne; bei Zeitüberschreitung 57014 bis zu zwei neue Versuche, 0,8 s und 1,6 s), Server-Treffer ohne `best_price`, „Andere Größen“, Start-Reihen „Deine Favoriten“/„Zuletzt angesehen“ nur mit Preis; Angebote, „Ähnliche Produkte“ und Basics hatten schon nur Preise; Scan findet nur Artikel ohne Preis → dessen Produktseite öffnet sich; Kassenbon-Zuordnung und „Preis melden“ finden weiter alle Artikel | fertig (14.12., ab 0.0.13): Suche und Kategorie über `catalog_page` mit `only_priced` (Barcode, Kassenbon und alte Korb-IDs ohne), bei 57014 bis zu zwei neue Versuche (0,8 s und 1,6 s); „Nur Basics“ ohne Basics ohne Angebot; „Andere Größen“ und „Zuletzt angesehen“ nur mit Preis, „Deine Favoriten“ auf Start nur mit Preis erst nach 0.0.13; Angebote, „Günstigere Alternativen“ und Basics auf Start hatten schon nur Preise; keine Scanner-Trefferliste (ein Treffer öffnet die Produktseite); Kassenbon-Zuordnung findet alle Artikel | fertig (14.12.: Schalter „Auch Artikel ohne Preis“ und Abschnitt „Im Katalog, noch ohne Preis“ entfernt; Artikelkatalog über catalog_page only_priced, genauer Barcode bleibt; „Andere Größen“ nur mit Preis; Start-Reihen „Deine Favoriten“/„Zuletzt angesehen“ nur mit Preis; „Ähnliche Produkte“ gibt es auf der Website nicht) |
| Basics je Kette aus chain_name (14.12.2026): Kettenname aus public_basic_prices.chain_name (Rückfall Händlername), je Kette der günstigste Preis mit seinem Datum, Netto nie doppelt, „X Märkte“ zählt Ketten | fertig (14.12.): Kette aus `chain_name` (Rückfall Händlername), Netto-Händler aus `retailer_id` bzw. Händlername für den Umkreis; je Kette der günstigste Preis mit seinem Datum (`comparisonPrices`), Netto einmal, Name aus `data/chains.json`; Tests `chainNames`, `cheapestPerChainName` | fertig auf `main` (14.12., nach 0.0.13): Kette aus chain_name (Rückfall Händlername), Netto-Händler aus `retailer_id` für den Umkreis; je Kette der günstigste Preis mit seinem Datum (`scopedToNearby`); Name aus `data/chains.json`, für die acht Ketten gleich chain_name (Test); „in N Märkten“ zählt Ketten | fertig (14.12.) |
| Combi als zehnte Standardkette (14.12.2026): Eintrag in `data/chains.json` nach Norma, Kürzel „Co“ in Weiß auf Rot (#E30613) bis zum Logo, Kassenbon-Auswahl mit Combi | fertig (14.12., kommt mit dem nächsten Build) | fertig (14.12.) | fertig (14.12.) |
| Standort per Knopf (ungefähr, einmalig) | fertig (13.12., „Meinen Standort verwenden“, ab 1.0.1 (2)) | vorhanden (ab 0.0.9 „Meinen Standort verwenden“) | vorhanden („Meinen Standort verwenden“) |
| Bitte um Bewertung, „Korblo weiterempfehlen“ (A5) | fertig auf `main` (13.12., noch in keinem Build) | fertig auf `main` (13.12., ab 0.0.10) | Weiterempfehlen live (13.12.; `navigator.share`, sonst Zwischenablage mit „Text kopiert“); Bewertung – |
| Start: neue Reihen, nur Karten mit Bild, kurzer Fußbereich (W-D) | fertig auf `main` (13.12., ab 1.0.1 (4)) | fertig (13.12., ab 0.0.10) | fertig (13.12.; Reihen und Regeln unter „Start“ oben) |
| Start aus einer Abfrage: RPC `start_page` mit gerundeter PLZ-Mitte, alle Preise erst danach (Regeln unter „Start“ oben) | fertig auf `main` (14.12., 2be0c52 und f312e24, kommt mit dem nächsten Build): `StartPageQuery` mit PLZ-Mitte auf 2 Nachkommastellen, Umkreis 1 bis 50 km, „Meine Märkte“ als `p_chains`, `p_include_app` false wie bisher auf Start; `StartPageLoader` mit 10 Minuten Zwischenspeicher und zwei neuen Versuchen (0,8 s, 1,6 s), danach Reihen wie bisher aus allen Preisen (Rückfall); alle Preise 3 s nach der Antwort (höchstens 10 s), sofort bei anderem Tab oder geöffnetem Produkt; Kachel aus eigener Filialsuche, bis dahin Standardketten aus `chains`; Favoriten und Zuletzt angesehen lokal. Tests `StartPageTests`, `StartPageHomeTests`, Messung `testLiveStartTiming` (CI-Simulator, PLZ 70173, ohne gespeicherten Stand, App-Start bis zur ersten Reihe mit Bildern): vorher 16,0 s und 15,2 s, nachher 3,7 s und 3,0 s | fertig auf `main` (14.12., kommt mit dem nächsten Build) | fertig (14.12.) |
| „Korb leeren“ über dem ersten Artikel (links „N Artikel“), ohne Rückfrage, 5 s „Rückgängig“; Preisalarm löschen genauso (W-G) | fertig auf `main` (13.12., beides, ab 1.0.1 (3)) | fertig (13.12., ab 0.0.10; Preisalarm ab 0.0.12) | fertig (13.12.) |
| Anmelden mit Apple und Google (Reihenfolge Apple, Google, E-Mail) | fertig auf `main` (13.12., ab 1.0.1 (3)) | vorhanden | – |
