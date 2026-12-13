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

### Suche

1. Ohne Suchwort: „Zuletzt gesucht“ als Liste und darunter die Kategorien. Keine Wolke aus Vorschlags-Chips.
2. Mit Suchwort: eine Zeile mit Trefferzahl, Knopf „Filter“ (mit Zahl der gesetzten Filter) und Umschalter
   Kacheln ↔ Liste.
3. Filter als Blatt: Sortierung, Märkte, Kategorie, „Nur Angebote“. Gesetzte Filter stehen danach als kleine
   Chips zum Entfernen unter der Zeile. Ohne gesetzten Filter steht dort nichts.

### Angebote

1. Eine kompakte Zeile: Menü „Märkte“ (zeigt „Alle Märkte“ oder „3 Märkte“), Menü „Sortierung“, Umschalter
   Kacheln ↔ Liste. Die Märkte klappen erst beim Tippen auf.
2. Darunter Kacheln in zwei Spalten oder Zeilen, je nach Umschalter. Die Wahl gilt für Suche und Angebote
   gemeinsam und bleibt gespeichert.

### Produkt

Großes Bild, Name und Packung, Karte „Günstigster Preis“ in Butter, darunter „Preise je Markt“ mit Logo,
Preis und Datum. Dann Preisverlauf, Preisalarm, andere Größen, Produktinfos, „Preis melden“. Unten fest
der Knopf „In den Korb“.

### Korb

Überschrift „Korb“, Umschalter „Einkauf · Favoriten“. Oben der Einkaufsplan (wo ist der Korb am
günstigsten), darunter die Artikel mit Menge. Aktionen: „Einkaufsmodus“, Märkte vergleichen, „Korb teilen“.

### Profil

Kopf mit Konto, Karte „Korblo Plus“, danach Gruppen mit farbigen Symbolzeilen: Standort, Meine Märkte,
Mitteilungen, Darstellung, Kassenbon, Datenquellen, Hilfe, Rechtliches.

## Android → iPhone übernehmen

_Trägt die Android-Sitzung ein (Ergebnis des Emulator-Rundgangs und der Analyse)._

- **Karte mit Filialen (Betreiberwunsch 12.12.2026, Android seit Version 0.0.7):** gleiche Zeile unter der Karte
  („14 Filialen von 6 Märkten im Umkreis von 5 km“) und gleiche Quellen („Karte: Google Maps · Filialen:
  © OpenStreetMap-Mitwirkende“). Abweichungen vom iPhone: Die Karte steht auf der Seite „Standort“ direkt unter den
  Umkreis-Chips (Start → Standort-Pille oder Profil → Standort & Radius), nicht in einem Blatt. Google Maps statt
  Apple Karten. Je Filiale das Logo aus `chain_logos` auf Weiß, ohne Logo das Kürzel; höchstens 100 Marker (die
  nächsten), auf dem iPhone 250. Ein Tipp öffnet Googles Info-Fenster mit Kette, Anschrift und Entfernung. Beim
  Umstellen folgt der Kreis sofort; ein kleinerer Umkreis blendet Filialen sofort aus, ein größerer lädt sie im
  Hintergrund nach („· wird aktualisiert …“), gespeichert wird automatisch. Die Chips bleiben während der Suche
  bedienbar, es zählt die zuletzt gewählte Stufe.

## iPhone → Android übernehmen

_Trägt die iPhone-Sitzung ein._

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

## Offene Punkte

- **Markt-Logos aus der Datenbank:** iPhone und Android liefern keine Logos mehr mit. Beide lesen die Tabelle
  `chain_logos` (Spalten `chain_id` wie in `data/chains.json`, `logo_url` mit https, Bilder im öffentlichen Bucket
  `logos`) und speichern die Logos auf dem Gerät. Ohne Eintrag oder ohne Netz steht ein Kürzel in Kettenfarbe
  (Android `mobile/src/data/chain-badges.ts`, iPhone `ChainBadge` mit denselben Werten). Die Zentrale pflegt
  Tabelle und Bilder (`data/chain_logos/`, Workflow `publish-chain-logos.yml`); die Adresse eines Logos ändert
  sich mit dem Bild, also immer `logo_url` aus der Tabelle lesen. Das iPhone liest PNG, JPEG und WebP, kein SVG.
  Offen ist hier nur noch die Website.
- **Mehrere Körbe:** Android und Website haben mehrere Körbe. Die iPhone-App hat einen. Folgt nach dem Umbau.
- **Plus-Testphase auf dem iPhone:** Die App zeigt „Plus ist gerade für alle frei“ über eine feste Einstellung
  (`PlusScreen.isOpenPhase`), sie liest den Server-Schalter `plus_open_phase` noch nicht.
- **Standort auf dem iPhone:** nur Postleitzahl und Umkreis; Ort statt PLZ und ungefährer Gerätestandort fehlen noch.
- **Preis-Einordnung auf der Produktseite (iPhone):** erscheint erst, wenn der Preisverlauf aufgeklappt wurde.
- **Startseiten-Zeile „Was kommt in den Korb?“:** endgültig nach der Android-Analyse. Auf dem iPhone derzeit
  nicht gezeigt.

## Für die Website

Übergabe an `web/`. Abhaken, wenn es auf der Website umgesetzt ist.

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
- [ ] Produktseite wie auf dem iPhone: Karte „Günstigster Preis“ mit „Du sparst bis zu …“, darunter „Preise je
      Markt“ mit dem Abstand zum günstigsten Preis je Markt.
- [ ] Profil: „Mitteilungen“ statt „Alarme“; Gruppen Einkauf (Standort, Meine Märkte, Mitteilungen, Preis melden),
      App (Darstellung, Datenquellen, Rechtliches), Hilfe (Einführung, Hilfe & Feedback) und Konto.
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
  Standardketten das Logo aus `chain_logos` (sonst Kürzel), höchstens 100 Marker. Ein Klick zeigt Kette, Anschrift
  und Entfernung; darunter „14 Filialen von 6 Märkten im Umkreis von 5 km“ und „Karte und Filialen:
  © OpenStreetMap-Mitwirkende“. Mitte ist die Postleitzahl, kein eigener Standort-Punkt. Leaflet lädt erst mit
  der Karte. Kachel-Regeln der OSM Foundation: Namensnennung auf der Karte, kein Vorabladen, nur der
  Zwischenspeicher des Browsers. Wird ein anderer Kachel-Anbieter nötig (Last, Regeln), hier vermerken.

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
| Mehrere Körbe | offen | vorhanden | vorhanden |
| Karte mit Filialen und Umkreis | fertig (12.12., Standort-Blatt) | fertig (12.12., Seite „Standort“, ab 0.0.7) | fertig (13.12., Standort-Panel und Profil, OpenStreetMap) |
