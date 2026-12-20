# UX v3 – Einfacher

Stand: 17.12.2026. Gilt gleich für iPhone (`ios/`), Android (`mobile/`) und Website (`web/`). Die
Grundlagen stehen in `docs/APP_ABGLEICH.md` und `docs/BRANDING.md`.

**Anlass** ist Tester-Feedback vom 15.12. und 17.12.2026, das zweite Mal als Sprachnachrichten. Die Kernsätze:

- „Vereinfach das UI, die Usability ist ausbaufähig.“
- Korb: „unübersichtlich“, „tausend Elemente“. Pro Seite drei oder vier der wichtigsten Dinge, mehr erst beim
  Runterscrollen. Die Knöpfe sind nicht nach Wichtigkeit geordnet.
- Kleine Bildschirme: Auf einem iPhone 13 sieht man noch weniger.
- Startseite: Die App soll merken, was und wo man immer wieder kauft. Wiederkehrende Artikel und Körbe zeigt sie
  mit dem günstigsten Laden. Das muss schnell gehen, denn man öffnet die App im Laden.
- Optik: „zu viel fürs Auge“. Überall derselbe Hintergrund, die Bereiche fließen ineinander.
- Suche: erst sechs Blöcke, darunter „Mehr“ zum Aufklappen. Mehr freie Fläche, „sieht noch nicht fertig aus“.

**Der Betreiber hat am 17.12.2026 entschieden, das Feedback umzusetzen.**

Eine frühere Regel fällt weg: Am 12.12. galt „kein Einkaufsplan auf der Startseite“. Seit 17.12. darf
die Startseite den Korb und wiederkehrende Körbe zeigen.

## Grundregeln für jede Seite

1. **Erster Bildschirm: höchstens 3–4 Bausteine.** Prüfgröße ist das iPhone 13 (390 × 844 pt). Zusätzlich
   das iPhone SE (375 × 667 pt) und ein kleines Android-Gerät (360 × 740 dp). Was darüber hinausgeht, kommt
   weiter nach unten, hinter „Mehr“ oder ins Menü „…“.
2. **Nur ein Hauptknopf pro Seite**, gefüllt in der Markenfarbe. Alle anderen Aktionen sind Text- oder
   Umrissknöpfe. Die Reihenfolge richtet sich danach, wie oft eine Aktion gebraucht wird.
3. **Flächen klar trennen.** Seitengrund und Karten müssen sich deutlich unterscheiden: helle Karte auf dem
   Seitengrund, mit feinem Rand oder leichtem Schatten, je Plattform einheitlich. Abschnitte trennt mehr
   Abstand, nicht mehr Rahmen. Farben nur aus `docs/BRANDING.md`; eine neue Farbe erst nach Abstimmung mit
   der Koordination.
4. **Weniger Text.** Hinweise nur, wenn es einen Anlass gibt. Je Karte eine Hauptzeile und höchstens eine
   Nebenzeile. Das Datum am Preis bleibt klein unten rechts (AGENTS.md).
5. **Schnell und mit einer Hand.** Die Startseite ist dank Zwischenspeicher sofort bedienbar. Wichtige Knöpfe
   liegen in der unteren Hälfte, wo sie mit dem Daumen erreichbar sind.
6. **Personalisierung nur auf dem Gerät**, oder im Konto des Nutzers, wenn er angemeldet ist. Es gibt kein
   Profil auf dem Server und kein Tracking. Grundlage sind Korb-Verlauf, abgehakte Artikel, Favoriten und
   zuletzt Angesehenes. „Lernen“ heißt hier: zählen, wie oft etwas vorkommt. Es kommt kein KI-Modell zum Einsatz.

## Start

Der erste Bildschirm zeigt von oben nach unten:

1. **Kopf**, kompakt: Standort und Suchfeld, Glocke wie bisher. Die Wortmarke darf kleiner werden.
2. **Dein Korb.** Was hier steht, hängt vom Korb ab:
   - *Korb nicht leer:* Eine Karte zeigt die Zahl der Artikel und den günstigsten Laden im Umkreis mit Summe,
     etwa „Am günstigsten bei Lidl · 23,40 €“. Hauptknopf ist „Einkaufen“.
   - *Gespeicherte Körbe vorhanden:* Höchstens zwei kleine Karten je Korb, etwa „Wochenend-Korb ·
     am günstigsten bei Aldi · 31,10 €“. Ein Tipp darauf übernimmt den Korb.
   - *Leer:* Eine Zeile „Lege deinen ersten Korb an“ mit einem Knopf.
3. **Oft gekauft.** Eine Reihe mit Artikeln, die am häufigsten im Korb lagen oder abgehakt wurden. Ohne
   Verlauf zeigt sie Favoriten und „Zuletzt angesehen“. Der runde Eckknopf der Produktkarte legt den
   Artikel in den Korb (siehe „Produktkarte und Produktseite“).
4. **Angebote für dich.** Angebote aus den Kategorien und Läden, die der Nutzer kauft. Ohne Verlauf zeigt sie die
   allgemeinen Angebote der Woche.

Darunter, also erst nach dem Scrollen:

- Kategorien als eine Reihe.
- Basics.
- Der kurze Fußbereich mit der Datenquellen-Zeile.

**Diese Abschnitte fallen auf der Startseite weg:**

| Abschnitt | Wohin |
|---|---|
| „Stark reduziert“ | geht in „Angebote für dich“ auf |
| Kategorie-Reihen | Kategorien und Suche |
| „Deine Favoriten“, „Zuletzt angesehen“ | gehen in „Oft gekauft“ auf |
| „Hilf mit“ (Bon scannen, Preis melden) | Profil und Korb, siehe unten |
| „Märkte in deiner Nähe“ | Karte im Korb und Standort-Sheet |

Die Startseite hat damit höchstens sechs Abschnitte statt bisher rund zwölf.

## Korb

Der erste Bildschirm zeigt von oben nach unten:

1. **Korbkopf** mit dem antippbaren Korbnamen und Abwärtspfeil links sowie „Teilen“ und dem Menü „…“
   rechts. Der Korbname öffnet die gruppierte Übersicht. Das Menü enthält unter anderem „Bon scannen“,
   „Läden wählen“ und „Karte“.
2. **Ergebnis-Karte.** „Ein Laden“ zeigt den günstigsten vollständigen Einzelladen oder dessen beste
   Teilsumme. „Günstigster Preis je Artikel“ ordnet jeden bepreisten Artikel seinem günstigsten Laden zu.
   Wenn die Kombination mehr Artikel mit Preis abdeckt als jeder einzelne Laden, wird sie vorausgewählt.
   „Einkaufen“ übernimmt die Auswahl, die Preise und die Aufteilung in den Einkaufsmodus.
3. **Artikelliste.** Jede Zeile zeigt ein größeres, mittig ausgerichtetes Bild mit gleichmäßigem Innenabstand,
   Name, Menge und Preis mit Datum. Der Produktname behält auf schmalen Bildschirmen Platz. Bei einer
   Aufteilung steht der Laden am Artikel. Fehlende Preise bleiben sichtbar.

Der Umschalter „Einkauf · Favoriten“ bleibt, wird aber kleiner und tritt optisch zurück. Hinweise wie Datenstand
oder Speicherfehler erscheinen nur, wenn es einen Anlass gibt.

Gespeicherte Körbe heißen in der Oberfläche „Wochen-Korb“, „Montags-Korb“ und ähnlich. Die Namen wählt der
Nutzer. „Für Einkauf kopieren“ übernimmt Artikel und Mengen ohne Haken in einen eigenen Einkaufskorb.
Der gespeicherte Korb bleibt nach dem Einkauf für die nächste Verwendung verfügbar. Android und Web
verwenden ihre vorhandenen Listen und Familien-Körbe. Das iPhone erhält kompatible Listen und übernimmt
den bestehenden Korb beim Update.
Die Übersicht zeigt je gespeicherten Korb den günstigsten Laden im gewählten Umkreis, soweit die vorhandenen
Preisbeobachtungen einen vollständigen Vergleich tragen. Fehlende Preise werden als Teilsumme ausgewiesen.
„Oft gekauft“ basiert auf wiederkehrender Nutzung. Korbzugänge und abgehakte Artikel sind verschiedene Signale,
ein Korbzugang allein ist kein bestätigter Einkauf.

## Produktkarte und Produktseite

Betreiberentscheidung vom 19.12.2026 nach einer Vorschau. Gilt für iPhone, Android und Web.

**Eckknopf auf der Kachel.** Die breite Aktion „In den Korb“ am Kartenfuß entfällt. Stattdessen sitzt ein runder
Knopf (44 pt/dp/px) oben rechts auf der Kartenkante. Die obere Hälfte ragt über die Karte, die untere liegt auf ihr.
Der Knopf schließt etwa 10 pt vor der rechten Kartenkante ab und ragt nicht seitlich hinaus. Raster und Reihen
halten oben Platz frei, damit der Knopf weder abgeschnitten wird noch in die Karte darüber ragt. Der Kartenfuß hat
danach denselben Innenabstand wie die übrigen Seiten. „Preis melden“ bleibt bei Karten ohne Preis.

| Zustand | Aussehen | Tippen |
|---|---|---|
| Nicht im Korb | Butter-Gelb, Korb mit Plus in Textfarbe, leichter Schatten | legt ein Stück in den Korb |
| Im Korb, Menge 1 | Aktion-Rot `#C2341D`, weißer Haken | öffnet die Produktseite mit der Mengenwahl |
| Im Korb, Menge ab 2 | Aktion-Rot, weiße Zahl der Menge | öffnet die Produktseite mit der Mengenwahl |

Beim Hinzufügen gibt es eine kurze, zurückhaltende Rückmeldung (kleines Aufploppen, in den Apps leichte Haptik).
Bei „Bewegung reduzieren“ entfällt das Aufploppen. Die Listenansicht mit Zeilen behält ihre bisherige Aktion.

**Menge auf der Produktseite.** Ein Tipp auf den Artikel öffnet die Produktseite. Ist der Artikel nicht im Korb,
legt der Hauptknopf „In den Korb“ ein Stück hinein. Die Seite bleibt dabei offen. Ist er im Korb, steht an derselben
Stelle die Mengenwahl „− 2 im Korb +“ mit großen Knöpfen. „−“ nimmt den Artikel bei Menge 1 aus dem Korb. „+“
erhöht bis zum bestehenden Höchstwert. Nur-lesen-Körbe verhalten sich wie bisher.

Screenreader: „Milch 1 l in den Korb legen“ und „Milch 1 l, 2 im Korb, Menge ändern“.

## Angebote auf Produktkarten einheitlich

Betreiberentscheidung vom 20.12.2026 nach einem iPhone-Screenshot der Seite „Angebote“: Die Karten sahen
„vermischt und durcheinander“ aus. Der Grund war, dass Rabattfeld und Preis je nach Breite nebeneinander,
umbrochen oder gestapelt standen und die rosa Fläche unterschiedlich breit war. Das Format gilt für iPhone,
Android und Web, und zwar für jede Produktkachel in Rastern und Reihen (Angebote, Suche, Kategorie, Start).
Listenzeilen und Produktseite bleiben, wie sie sind.

**Jede Karte hat dieselben festen Fächer, von oben nach unten:**

| Fach | Inhalt | Höhe |
|---|---|---|
| Bild | Produktbild mit dem **Angebotsfeld oben links** auf dem Bild (gegenüber dem Eckknopf) | fest, wie bisher 104 |
| Name | Produktname | immer zwei Zeilen Platz, auch bei kurzem Namen |
| Packung | z. B. „1,25 l“ oder „12 × 1 l“ | eine Zeile |
| Preis | Preis und, bei Angeboten, der durchgestrichene Normalpreis | eine Zeile, nie umbrochen |
| Fuß | Kette links, Datum rechts | eine Zeile, immer am unteren Kartenrand |

**Angebotsfeld.** Es zeigt „−41 %“ oder, ohne Normalpreis, „Angebot“. Weiße, fette Schrift (13) steht auf
Aktion-Rot `#C2341D` mit kleinem Radius, 8 pt vom oberen und linken Bildrand. Das Feld hat immer dieselbe Höhe
und steht nie im Preisfach. Ohne Angebot gibt es kein Feld.

**Preisfach.** Bei einem Angebot steht der Angebotspreis in Aktion-Rot. Rechts daneben, auf derselben Grundlinie,
folgt klein der durchgestrichene Normalpreis in Sekundärfarbe. Ohne Angebot steht nur der Preis in der gewohnten
Preisfarbe. Die rosa Hinterlegung entfällt auf Kacheln ganz, so sieht jede Karte gleich aus. Bei Karten ohne Preis
steht „Noch kein Preis“ im Preisfach. „Demo“ wandert in den Fuß.

**Gleiche Höhe.** Alle Karten einer Reihe sind gleich hoch. Der Fuß sitzt unten bündig, auch wenn ein Name nur eine
Zeile hat. Nur bei sehr großer Schrift (Bedienungshilfen) dürfen Name, Packung und Preis umbrechen. Das
Angebotsfeld bleibt dann trotzdem auf dem Bild.

Screenreader wie bisher: „Pepsi 1,25 l, 1,49 Euro statt 2,49 Euro, 41 Prozent Rabatt, Lidl, 18.12.“

## Gemeinsam einkaufen sichtbar machen

Tester-Feedback vom 19.12.2026: Eine neue Testerin wusste nicht, dass man Körbe gemeinsam bearbeiten kann. Der
Weg lag im „…“-Menü, die Seite „Korb teilen“ zeigte zuerst die Kopie. Auf dem iPhone fehlten Gruppen ganz. Der
Betreiber hat die Auswahl der Hinweise der Koordination überlassen. Gilt für iPhone, Android und Web.

Grundlage bleibt `docs/MONETARISIERUNG.md`: Kostenlos sind 1 Gruppe mit 2 Personen und 1 gemeinsamer Korb.
Eine Kopie per Link ist immer kostenlos. In der Testphase haben alle Plus.

1. **Knopf „Teilen“ im Korb-Kopf.** Er steht sichtbar neben „…“, mit Personen-Symbol und dem Wort „Teilen“.
   Er öffnet das Blatt „Korb teilen“. Der Eintrag „Korb teilen“ im „…“-Menü entfällt.
2. **Blatt „Korb teilen“ mit dem gemeinsamen Weg zuerst.**
   - Hauptknopf **„Gemeinsam bearbeiten“** mit dem Satz „Lade Partner, Familie oder WG ein. Neue Artikel und Haken
     seht ihr sofort. Zu zweit kostenlos.“ Ohne Konto führt er zur Anmeldung und danach direkt weiter. Mit Konto
     legt er den Korb in eine Gruppe und öffnet sofort das Teilen des Einladungslinks. Gibt es noch keine Gruppe,
     entsteht „Mein Haushalt“ ohne weitere Abfrage. Bei mehreren Gruppen wird die Gruppe gewählt. Ein Umweg über
     die Seite „Familie & Gruppen“ entfällt.
   - Zweiter Knopf **„Als Kopie senden“** mit dem Satz „Spätere Änderungen kommen nicht an.“
3. **Einmalige Hinweis-Karte im Korb.** Wenn der Korb mindestens 3 Artikel hat und nicht geteilt ist, erscheint
   unter der Ergebnis-Karte „Zusammen einkaufen? Teile den Korb mit jemandem aus deinem Haushalt. Neue Artikel und
   Haken seht ihr beide sofort.“ Die Knöpfe sind „Jemanden einladen“ und „Schließen“. Schließen blendet die Karte
   dauerhaft aus, ebenso eine erfolgreiche Einladung. Die Karte zählt als die eine Hinweis-Karte der Seite. Im
   Einkaufsmodus erscheint sie nicht.
4. **Ein geteilter Korb ist erkennbar.** Im Korb-Kopf und auf der Start-Karte „Dein Korb“ steht „Gemeinsam mit
   Anna“ bzw. „Gemeinsam mit Anna und 2 weiteren“, mit kleinen Initialen-Kreisen. Artikel, die andere hinzugefügt
   oder abgehakt haben, zeigen klein „von Anna“.
5. **Einführung.** Der erste Start bekommt die Folie „Gemeinsam einkaufen“ nach „Einkauf clever aufteilen“, mit
   dem Text „Teile deinen Korb mit Partner, Familie oder WG. Neue Artikel und Haken seht ihr sofort.“ In der kurzen
   Einführung heißt die Karte „Teilen und Konto“ künftig „Gemeinsam einkaufen“, mit demselben Inhalt.

**iPhone:** Die App bekommt Gruppen auf dem vorhandenen Backend, wie Android (`mobile/src/app/familie/`) und Web
(`web/src/GroupSharing.tsx`). Dazu gehören Gruppe anlegen, Einladungslink und Einladungscode, Beitreten, gemeinsame
Körbe mit Abgleich und Austritt. Erst damit gelten die Punkte 1 bis 5 auch dort.

### Körbe und Einladungen im Überblick (20.12.2026)

Nach dem Tester-Feedback wurde „Körbe verwalten“ im Korb und im Profil sichtbar gemacht. Für den
kompakteren Korbkopf hat der Betreiber drei Bedienelemente festgelegt. Links öffnet der Korbname mit
Abwärtspfeil die Übersicht, rechts stehen „Teilen“ und „…“. Im Profil führt „Körbe verwalten“ unter
„Einkauf“ zur selben Übersicht. Das gilt für iPhone, Android und Web.

- **Eigene Körbe** zeigen Name und Artikelzahl. Den aktiven Korb erkennt man am Haken. Ein Tipp
  wechselt in den gewählten Korb. „Neuer Korb“ ist sichtbar. Umbenennen, Kopieren und Löschen
  folgen den bestehenden Regeln.
- **Gemeinsame Körbe** zeigen die zugehörige Gruppe und vorhandene Mitwirkende. Von hier lässt sich
  die Gruppe öffnen, um Mitglieder anzusehen, eine Person einzuladen oder die Gruppe zu verlassen.
  Eine Gruppe bleibt auch erreichbar, wenn sie noch keinen gemeinsamen Korb hat.
- **Einladen und beitreten** nutzen die vorhandenen Gruppen- und Teilen-Wege. „Mitglied einladen“
  öffnet den Einladungslink der Gruppe. „Einladungscode eingeben“ bleibt in der Gruppenverwaltung
  erreichbar. Ohne Konto lassen sich eigene Körbe weiterhin verwalten. Die Anmeldung erfolgt beim
  Einstieg in die Gruppenfunktion.

Abnahme mit leerem Gastkorb, mehreren eigenen Körben sowie einem Testhaushalt mit gemeinsamem
Korb. Den Einstieg über den Korbnamen und über das Profil, die Auswahl, die Rückkehr und den
Einladungsweg prüfen. Auf kleinen Bildschirmen und mit großer Schrift bleiben Korbname mit
Abwärtspfeil, „Teilen“ und „…“ erkennbar und bedienbar.

### Gemeinsame Körbe anlegen und Einladungslinks öffnen (20.12.2026)

- Oben links im Korb zeigt der aktuelle Korbname mit einem Abwärtspfeil, dass man wechseln kann.
  Bei einem gemeinsamen Korb ist seine Gruppe erkennbar. Ein Tipp öffnet die gruppierte
  Korbübersicht. Dort lassen sich eigene Körbe und Körbe jeder eigenen Gruppe direkt öffnen.
  Gruppenüberschrift und antippbare Korbzeile sind klar unterscheidbar.
  Die Auswahl wechselt den aktiven Korb. Schreibrechte und Gruppenzugehörigkeit folgen dem gewählten Korb.
- In jedem Gruppenabschnitt der Übersicht und auf der Gruppenseite gibt es eine sichtbare Aktion zum
  Anlegen. Das Formular zeigt die Zielgruppe, fragt nach dem Namen und öffnet den Korb direkt nach
  erfolgreichem Erstellen. Das gilt auch für Gruppen, die bisher keinen Korb haben. Bei einem Fehler
  bleibt der eingegebene Name erhalten. Mehrere Körbe können unabhängig geöffnet und mit den
  vorhandenen Rechten umbenannt werden. Die geltenden Gruppen-
  und Plus-Grenzen werden angezeigt und serverseitig geprüft.
- Ein neuer Link hat die Form `https://korblo.de/einladung/?einladung=CODE`. Auf Geräten mit
  eingerichteter App öffnet er Korblo über iOS Universal Links oder Android App Links. Ein normaler
  Besuch von korblo.de/app bleibt im Browser. Ältere Links mit `/app/?einladung=CODE` bleiben gültig.
- Der Link enthält bereits den Code. Die App prüft ihn serverseitig und verbindet das angemeldete
  Konto. Wenn eine Anmeldung nötig ist, bleibt die Einladung bis danach erhalten. Nach dem Beitritt
  öffnet sich die Gruppe mit ihren Körben. Wer bereits Mitglied ist, landet ebenfalls bei der Gruppe.
  Ohne App bietet die Web-App denselben Beitritt per Link. Die manuelle Code-Eingabe bleibt für
  Einladungen verfügbar, bei denen nur der Code vorliegt.
- Gültige, abgelaufene und ungültige Einladungen sowie doppelte Zustellung prüfen. Den eigentlichen
  Einladungscode aus Diagnoseausgaben und sichtbaren Fehlermeldungen heraushalten.

## Suche

**Ohne Eingabe** zeigt die Suche:

- das Suchfeld oben und den Scanner-Knopf;
- „Zuletzt gesucht“, höchstens fünf Einträge mit Löschen-x;
- Kategorien als **sechs Kacheln**, darunter „Alle Kategorien“ zum Aufklappen;
- sonst freie Fläche, ohne weitere Reihen.

**Mit Eingabe** erscheinen die Ergebnisse als Liste. Je Gruppe stehen zuerst **sechs Treffer**, darunter
„Mehr zeigen“. Die Filter liegen in einer Chip-Zeile unter dem Suchfeld, nicht in eigenen Abschnitten.

**Suche nach Produktarten.** Der Betreiber hat am 17.12.2026 freigegeben, die im Feedback gewünschte
„KI-Suche“ umzusetzen. Kurze Eingaben sollen eine Produktart und ihre Unterarten finden, auch wenn der
Oberbegriff im Produktnamen fehlt. Die erste Umsetzung nutzt die gemeinsame Katalogsuche mit Produktarten
und Synonymen. Sie braucht keinen externen KI-Dienst. Die Oberfläche bleibt bei „Suche“.

| Eingabe | Erwartete Treffer | Ausschlüsse |
|---|---|---|
| Wasser | Stilles Wasser, Medium, Sprudel und andere im aktiven Katalog vorhandene Wasserarten | Cola, Limonade und Saft |
| Stilles Wasser | Stilles Mineral-, Quell- und Trinkwasser, sofern vorhanden | Sprudel, Medium und andere Getränke |
| Sprudelwasser | Kohlensäurehaltiges Wasser, sofern vorhanden | Stilles Wasser und andere Getränke |
| Katzenfutter | Nassfutter, Trockenfutter, Snacks und Ergänzungsfutter laut aktivem Katalog | Hundefutter und Katzenzubehör |
| Schokolade | Tafelschokolade, Pralinen und Schokoriegel aus der Katalogkategorie, etwa auch Duplo und Ferrero Rocher | Schokojoghurt und Schokopudding |

Die Preis- und Nutzerfilter der Suche gelten weiter. Markennamen, konkrete Sorten und Barcodes behalten
ihre bestehenden Suchwege. Eine belegte Unterart steht in der Metazeile des Treffers neben der Packungsgröße.
Bei sortenoffenen oder unklaren Artikeln bleibt die bestehende Kurzbeschreibung. Bei wenigen Treffern zeigt
die Oberfläche nur die vorhandenen Artikel. Die Abnahme prüft die Beispiele in der gemeinsamen Katalogabfrage
und in allen drei Oberflächen.

Unter den ersten sechs Treffern können bis zu drei Suchvorschläge aus den sichtbaren Produktarten stehen.
„Pralinen“ grenzt die Schokoladensuche ein. Ein Vorschlag führt eine neue Suche mit den gewählten Filtern aus.

## Reihenfolge und Abnahme

1. **Android und iPhone parallel**, beginnend mit Start, dann Korb, dann Suche. Jede Seite ist ein eigener
   Commit mit grünen Tests.
2. **Website** übernimmt dieselbe Struktur für `/app`, sobald die Start-Seite einer App steht.
3. Zur Abnahme schickt jeder Chat **Screenshots je Seite in iPhone-13-Größe** an die Koordination, vorher und
   nachher. Die Koordination gleicht die drei Plattformen ab und meldet dem Betreiber.
4. Am Ende gibt es eine neue Testversion: Android über den internen Test von Play, iPhone über TestFlight.
   Das geht an die Tester mit der Bitte um neues Feedback, auch per Sprachnachricht.
