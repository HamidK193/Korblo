# Programm „Partner vor Ort“

Stand: 13.12.2026, Marketing. Entwurf, **nichts vereinbart, gedruckt oder bestellt.** Pilot: **Café-Partner
Ludwigsburg** (Name nur beim Betreiber, nie im Repository, weil es öffentlich ist). Zeitplan:
[`plan-90-tage.md`](plan-90-tage.md).

## Idee

Orte, an denen Menschen aus dem Startgebiet ohnehin warten oder plaudern (Theke, Kasse, Schwarzes Brett),
legen Korblo-Flyer aus. Sie bekommen dafür kein Geld und zahlen nichts. Für Korblo ist das die günstigste Art,
Menschen vor Ort zu erreichen, die dann Preise für ihre Gegend sammeln.

## Was der Partner tut, was er bekommt

| Der Partner … | Korblo … |
|---|---|
| legt Flyer (A6) an die Theke und stellt einen Aufsteller (A5) auf | liefert Flyer und Aufsteller kostenlos und füllt nach |
| sagt bei Nachfrage einen Satz: „Eine Spar-App aus der Gegend, kostenlos, mit einem Gratismonat Plus.“ | schickt einmal im Monat eine kurze Nachricht: wie viele über seinen Flyer kamen |
| meldet sich, wenn die Flyer ausgehen | gibt dem Team auf Wunsch Korblo Plus (über `plus_grants`, nach der Testphase für 12 Monate) |
| kann jederzeit aufhören, ohne Begründung | nennt den Partner **nur mit seiner Zustimmung und der des Betreibers** (z. B. Liste „Hier liegt Korblo aus“ auf korblo.de); beim Café-Pilot **keine Nennung** |

Regeln:

- **Keine Supermärkte, Discounter oder Lebensmittelhändler als Partner.** Die Rangliste ist nie käuflich, und
  schon der Anschein einer Nähe zu einem Markt würde schaden. Gut passen: Cafés, Bäckereien ohne eigenes
  Supermarkt-Sortiment, Vereine, Hochschulen, Familienzentren, Büchereien, Nachbarschaftstreffs.
- Keine Gegenleistung in Geld, keine Werbung für den Partner in der App, keine Partnerlinks.
- Eine Seite „Absprache“ (formlos, per Mail oder auf Papier): Laufzeit 3 Monate, jederzeit kündbar, keine Kosten,
  Nennung ja/nein. Entwurf macht Marketing, wenn der Pilot zugesagt ist.

## Flyer und Aufsteller

Entwurf als Bild und PDF (nicht im Repository, Platzhalter-QR mit „MUSTER“): siehe Meldung an die Koordination.
Gestaltung nach `docs/BRANDING.md`: Seitengrund `#FAF7F2`, Aubergine `#2D1B3D`, Akzent `#B32E18`, Butter `#FFE7A3`,
Minze `#E3F6EC`, Wortmarke aus `docs/brand/`, Fredoka für Überschriften, Nunito Sans für Text.

**Flyer A6 (105 × 148 mm), beidseitig farbig**

| Seite | Inhalt |
|---|---|
| vorne | Wortmarke · Überschrift **„Wo ist dein Einkauf am günstigsten?“** · „Wochenangebote großer Supermärkte vergleichen, Korb planen und gemeinsam Preise sammeln.“ · Butter-Feld **„1 Monat Korblo Plus gratis – endet automatisch · kein Abo“** · weiße Karte mit QR (29 mm), „Scannen und loslegen“, `korblo.de/cafe`, „Kostenlos für iPhone, Android und im Browser“ |
| hinten | **„So geht's“** in 3 Schritten: Postleitzahl eingeben (oder „Meinen Standort verwenden“, nur ungefähr) · Angebote ansehen, Korb füllen (günstigster Markt nach den bekannten Preisen) · Kassenbon scannen („Jeder Bon bringt etwa 15 Preise für alle in Ludwigsburg. Mach mit!“) · Minze-Feld **„Ehrlich statt Lockangebot“**: Beobachtung mit Datum, keine Live-Preise, Reihenfolge nicht käuflich · Kleingedrucktes zum Gratismonat · Fuß: Wortmarke, `korblo.de · hallo@korblo.de`, `Impressum: korblo.de/impressum` |

Kleingedrucktes (stimmt jetzt und nach der Testphase):

```text
1 Monat Korblo Plus gratis: In der Startphase ist Plus für alle frei. Danach Gutschein auf korblo.de/cafe einlösen (kostenloses Konto, einmal je Konto, solange der Vorrat reicht). Endet automatisch, kein Abo. Suchen, vergleichen und der Korb bleiben immer kostenlos.
```

Der Weg für den Gutschein ist mit dem Bereich Monetarisierung geklärt (`docs/MONETARISIERUNG.md`, Abschnitt 7,
Weg A): Web-Gutschein über `plus_grants`, keine Code-Eingabe in der App (Apple-Richtlinie 3.1.1). Limit des
Café-Codes = Auflage der Flyer (500).

**Thekenaufsteller A5 (148 × 210 mm), hochkant, einseitig:** Wortmarke · **„Sparen beim Wocheneinkauf?“** ·
Unterzeile wie der Flyer · großer QR (66 mm) mit **„Scan mich!“** und `korblo.de/cafe` · Butter-Feld „1 Monat
Korblo Plus gratis“ · „Flyer zum Mitnehmen →“.

Nicht auf Flyer und Aufsteller: „Preise in deiner Nähe“, „live“, Prozent-Ersparnis, Namen von Ketten, der Name des Cafés.

**Druckdaten:** PDF mit 2 mm Beschnitt je Seite (Flyer 109 × 152 mm; der Entwurf hat noch keinen), Schriften eingebettet, QR mindestens
25 mm, ruhige Zone 4 Module. Vor dem Druck: QR mit 3 Handys testen (iPhone-Kamera, Android-Kamera, Google Lens).

**Druckkosten (Recherche 13.12.2026, vor der Bestellung im Konfigurator prüfen):**

| Was | Wo (Beispiele) | Preis ca. |
|---|---|---|
| Flyer A6, 4/4-farbig, 300 g matt, 500 Stück | WirMachenDruck (Testbericht 2026: 1 000 Stück A6 ab ca. 20 €, Versand frei), MOO (500 Stück 57,12 € ohne Versand) | **20–30 €** bei Billig-Druckereien, bis 60 € bei MOO |
| Acryl-Aufsteller A5 hochkant, leer | Bürohandel (z. B. Sigel, deflecto): 7,60–11 € | **ca. 10 €** |
| Einleger A5 für den Aufsteller | mit der Flyer-Bestellung als A5-Kleinauflage oder im Copyshop | **ca. 2–5 €** |
| **Pilot gesamt** | | **ca. 35–45 €** |

Weitere Partner: je Partner 250 Flyer aus einer größeren Auflage (1 000 Stück ca. 20–30 €) plus ein Aufsteller
(ca. 12 €), also **ca. 25 € je Partner**. Die Bestellung macht der Betreiber.

## Seite `korblo.de/cafe` (Auftrag an die Website)

Kurz, keine Weiterleitung ohne Tippen (der Gutschein-Teil soll sichtbar bleiben). Kein Name des Cafés.

| Zeitraum | Was die Seite zeigt |
|---|---|
| **jetzt bis Starttag T** | Wortmarke · „Schön, dass du da bist!“ · ein Satz, was Korblo kann (Botschaft aus `MARKETING.md`) · großer Knopf **„Korblo im Browser öffnen“** (`/app/`) · „Die Apps für iPhone und Android kommen in Kürze.“ · „In der Startphase ist Korblo Plus für alle kostenlos – einfach anmelden.“ · Mitmach-Zeile: „Scanne deinen Kassenbon – jeder bringt etwa 15 Preise für Ludwigsburg.“ |
| **ab T** | Das Gerät wird erkannt, der passende Knopf steht oben: **App Store** (Kampagnen-Link aus App Store Connect, Kennung `cafe-lb`) oder **Google Play** (`…details?id=de.korblo.app&referrer=utm_source%3Dpartner%26utm_campaign%3Dcafe-lb`); darunter die anderen Wege und „im Browser öffnen“ |
| **nach der Testphase** | zusätzlich der Block **„1 Monat Korblo Plus gratis“**: anmelden, der Code des Cafés wird ohne Tippen eingelöst, klare Bedingungen (einmal je Konto, endet automatisch, kein Abo, solange Vorrat reicht) |

Später gleiche Vorlage für weitere Partner unter `korblo.de/p/<Nummer>` mit eigenem Code und eigener Kampagnen-Kennung.

## Messen (ohne Tracking)

| Zahl | Woher |
|---|---|
| Aufrufe von `/cafe` je Tag | nur als Tagessumme, ohne Cookies und ohne Kennungen (Cloudflare Web Analytics ohne Cookies oder ein Zähler in Supabase; Wahl beim Website-Chat, Datenschutzerklärung prüfen) |
| Installationen über den Flyer | App Store Connect (Kampagne `cafe-lb`), Play Console (Kampagne `cafe-lb`) |
| eingelöste Gutscheine | Anzahl Einlösungen des Café-Codes (nach der Testphase) |
| Preise im Gebiet | Preisdichte-Bericht, Gebiet 71xxx |

**Pilot gelungen**, wenn nach 4 Wochen mindestens 40 Aufrufe von `/cafe` und mindestens 10 neue Konten oder
Installationen aus der Kampagne zusammenkommen. Dann folgen weitere Partner. Darunter: Text oder Platz ändern.

## Von 1 auf 10 Partner im Startgebiet

1. **Nach dem Pilot (ab Woche 7)** schreibt Marketing eine Liste mit 15 Kandidaten in Ludwigsburg und
   Calw/Althengstett aus öffentlichen Angaben. Die Liste bleibt **lokal beim Betreiber**, nicht im Repository.
2. **Reihenfolge nach Wirkung:** (a) Orte mit Studierenden: Cafés und Mensen in Hochschulnähe, Studierendenvertretungen
   der Ludwigsburger Hochschulen (Schwarzes Brett, Rundmail), (b) Bäckereien und Cafés mit Stammkundschaft,
   (c) Vereine (Sport, Nachbarschaft) für ihren Newsletter, (d) Familienzentren und Stadtbibliothek (Auslage nach
   deren Regeln).
3. **Ansprache durch den Betreiber persönlich** (mit Flyer in der Hand, 10 Minuten), höchstens 2 Partner pro Woche.
   Marketing liefert ein Infoblatt (eine Seite: was Korblo ist, was der Partner tut, was er bekommt).
4. **Jeder Partner bekommt eine eigene Adresse** (`/p/2`, `/p/3` …) und einen eigenen Gutschein-Code, damit man
   sieht, welche Orte wirken. Schwache Orte nach 6 Wochen freundlich beenden.
5. **Dank sichtbar machen** (nur mit Zustimmung): Liste „Hier liegt Korblo aus“ auf korblo.de, ein Beitrag in
   den sozialen Netzen.
