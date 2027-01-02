# Korblo

Korblo gibt es für iPhone, Android und Web. Der Preisvergleich startete mit Lebensmitteln
und wird für Haushalts- und Drogerieartikel erweitert. Die App zeigt beobachtete Preise,
Märkte, Quellen, Aktualität, Filialadressen und Öffnungszeiten an. Die Suche ist für
ganz Deutschland ausgelegt. Der erste Datenpilot lief in Baden-Württemberg. Warenkörbe
können gespeichert und per Link geteilt werden; öffentliche App-Rabatte und
personalisierte Coupons bleiben getrennte, freiwillige Vergleichsoptionen.
Im Korb lässt sich zwischen einem Einkauf bei einem Laden und dem günstigsten
beobachteten Preis je Artikel wählen. Der Einkaufsmodus gruppiert den Einkauf
nach den Läden im gewählten Plan. [Details zum Einkaufsplan](docs/LISTE_PLAN.md)

Seit 06.12.2026 heißt die App Korblo (vorher Korbwert). Marke, Farben und
App-Symbole: [`docs/BRANDING.md`](docs/BRANDING.md). Preisfuchs bleibt der interne Codename
für Repository, Swift-Module, Ordner und Targets. Für Nutzer sichtbar heißt
alles Korblo: Die Expo-App nutzt seit 08.12.2026 Slug und URL-Scheme `korblo` sowie
`de.korblo.app` als iOS-/Android-Kennung (wie die native iOS-App).

Website seit 08.12.2026: Erklärungsseite unter <https://korblo.de/> (`web/index.html`, `web/src/landing.*`,
nach dem Konzept „WebLanding“), die Web-App unter <https://korblo.de/app/> (`web/app/index.html`). Alte Links
auf `/` mit App-Parametern (Einladung, geteilter Korb, Anmeldung, Profil-Anker) leitet `web/public/app-forward.js`
nach `/app/` weiter.
Die Startseite führt direkt zu Angeboten und zum gemeinsamen Korb. Die öffentliche Seite
[Einkaufskosten vergleichen](https://korblo.de/einkaufskosten-vergleichen/) erklärt den Unterschied
zwischen einem vollständig bepreisten Korb und einer Teilsumme.
Die Startseite verlinkt auf die Testinformationen für [iPhone](https://korblo.de/iphone/) und
[Android](https://korblo.de/android/). Bestätigte Konten, die vor dem öffentlichen Start angelegt
werden, erhalten zum Start drei Monate Korblo Plus gratis. [Frühe Registrierung](https://korblo.de/#fruehstart)
Für die Store-Abos in Deutschland sind 0,99 € im Monat und 9,99 € im Jahr vorgesehen. Berechtigte
Neukunden erhalten 14 Tage Probe. Danach läuft das Abo bei ausbleibender fristgerechter Kündigung
kostenpflichtig weiter. [Plus-Tarife](https://korblo.de/#preise)

Die [Plus-Seite der Web-App](https://korblo.de/app/#plus) zeigt den Leistungsvergleich, die
geplanten Tarife und den eigenen Plus-Status. Nach der Verkaufsfreigabe lässt sich das Abo
auf dem iPhone und auf Android abschließen.

Der erste kostenlose Ansatz kombiniert:

- lokale Demo-Daten für die iOS-App
- Supabase als Datenbank/API
- GitHub Actions als täglichen Update-Job
- Open Prices / Open Food Facts als offene Datenquelle
- OpenStreetMap/Overpass für Marktstandorte im PLZ-Umkreis

## Gestaltung und Katalog seit 6. Dezember 2026

SwiftUI zeigt Suche, Packungsgrößen und beobachtete Preise in kompakten Zeilen.
Das Preisschild-Zeichen ist in iOS, Expo und Web eingebunden. Alle freigegebenen
Katalogartikel sind seitenweise über Suche und Kategorien erreichbar.
Die gemeinsame Katalogsuche findet Produkte nach Warengruppe, etwa Schokolade, Wasser oder Katzenfutter.
Online erkennt sie auch ausgewählte englische und türkische Suchbegriffe wie `milk`, `süt` und
`1 l süt` bei jeder Oberflächensprache. Ohne Netz durchsuchen die Apps ihren verfügbaren lokalen Bestand.
[Mehrsprachige Suche](docs/SUCHE.md#deutsch-englisch-und-türkisch)
Die Suche enthält deutsche, englische und türkische Begriffe für 50 Gruppen aus Haushalt,
Pflege, Baby, Küche und Zubehör sowie Begriffe für Lutscher und Sammelkarten. Die Web-App lässt
auch belegte Katalogartikel ohne Preis in eigene und gemeinsame Körbe legen. Die Preisabdeckung
hängt von den beobachteten Angeboten ab.
[Alltagseinkauf und Drogerien](docs/ALLTAGSEINKAUF.md)
Gespeicherte Körbe lassen sich für einen neuen Einkauf kopieren.
Angebote haben einen rötlich getönten Preisbereich mit gut sichtbarem Rabatt beim Preis.
Für iPhone und Android ist eine separate [Direktanzeige](docs/MONETARISIERUNG.md#technik)
unter „Angebote“ vorbereitet. Derzeit ist keine Kampagne eingebunden.
Hinweise, Beschreibungen und Statusmeldungen folgen auch in aufgeklappten Produktdetails
denselben Schriftrollen wie in Suche, Angeboten, Korb und Profil.
Freigegebene Packshots gehören zur genauen GTIN oder zum einzelnen Katalogartikel.
Kleine Studiofoto-Läufe werden nach gemessener Erzeugungszeit und visueller Freigabe veröffentlicht.
Quellen, Urheber und Lizenzen stehen gesammelt unter „Datenquellen“.
[Screen-Plan](docs/APP_SCREENS_PLAN.md), [UX v3 aus dem Tester-Feedback](docs/UX_V3_EINFACH.md),
[Katalogvertrag](docs/SUCHE.md)

Die native SwiftUI-App unter `ios/` ist die aktuelle iOS-Hauptentwicklung.
`mobile/` mit Expo (React Native, SDK 58) übernimmt das Preisschild-Zeichen und den
gemeinsamen Katalogzugriff. Die Expo-App lässt sich mit Expo Go testen. PC und iPhone
im selben WLAN verbinden, `cd mobile` und `npx expo start --lan` ausführen und
den QR-Code scannen. Ihre Demo-Daten sind gekennzeichnet.

## Arbeitsplan bis zur Veröffentlichung

Der aktuelle Plan enthält den Stand der iOS-Probe, die gemessene Preisabdeckung
und die offenen Schritte für TestFlight, den deutschen App Store und Android.
[Arbeitsplan öffnen](docs/ARBEITSPLAN.md)

[Erststart, Store-Motive, Website und Sicherheitsabnahme](docs/ERSTER_NUTZEN_UND_VERTRAUEN.md)

## Testverteilung am 31. Dezember 2026

Android 0.0.47 (Build 52) ist im bestehenden internen Google-Play-Test verfügbar. Das bestätigte
Play-Lizenztestkonto findet die Kaufprobe unter „Profil → Korblo Plus → Play-Kaufprüfung“.
[Play-Status](https://github.com/HamidK193/Korblo/actions/runs/52869147811)

iPhone 1.0.1 (Build 18) ist in TestFlight in „Freunde & Familie“ verfügbar. Die Apple-Kaufprobe
liegt unter „Profil → Korblo Plus“.
[TestFlight-Status](https://github.com/HamidK193/Korblo/actions/runs/52876333065)

Die offene Plus-Gratisphase ist beendet. Die Kaufprobe läuft in beiden Testversionen in der jeweiligen
Store-Sandbox.

## Arbeitsstand: 20. Dezember 2026

Für iPhone, Android und Web ist ein kompakter Korbkopf vorgesehen. Links öffnet der Korbname mit
Abwärtspfeil die Übersicht, rechts stehen „Teilen“ und „…“. Im Profil führt „Körbe verwalten“ zur selben
Übersicht. Ein Tipp auf eine Zeile wechselt direkt zu einem eigenen Korb oder einem Korb aus einer anderen
Gruppe. „Neuer Korb“ steht in jedem Gruppenabschnitt und im Gruppendetail, auch bei leeren Gruppen. Namen
eingeben und „Erstellen“ wählen, um den neuen gemeinsamen Korb zu öffnen.

Gruppeneinladungen öffnen die dafür eingerichtete App und verbinden das Konto nach der Anmeldung
automatisch mit der Gruppe. Der Beitritt per Einladungslink ist im Browser bereits live. Das Öffnen
des Links auf Geräten mit den signierten Testversionen steht noch zur Prüfung aus.

Auf Produktkacheln steht der Rabatt oben links am Bild, der Angebotspreis neben dem durchgestrichenen Normalpreis.
Die Vorgaben stehen in [UX v3](docs/UX_V3_EINFACH.md), die Testkanäle in [Stores](docs/STORES.md).

## Arbeitsstand: 12. Dezember 2026 (iPhone-App)

Die iPhone-App sieht jetzt aus wie die Android-App und ist gleich aufgebaut (Konzept „Markt“): Start-Animation,
Einführung, Tabs Start · Suche · Angebote · Korb · Profil, „Korb“ statt „Liste“. Der gemeinsame Stand von iPhone,
Android und Website steht in [docs/APP_ABGLEICH.md](docs/APP_ABGLEICH.md), der Umbau im Einzelnen in
[docs/IOS_ANGLEICHUNG_PLAN.md](docs/IOS_ANGLEICHUNG_PLAN.md). Geprüft wird ohne Mac über den Workflow
`iOS checks`; er legt Bilder aller Seiten als Artefakt `ios-screenshots` ab. Verteilt wird über `iOS TestFlight`.

## Arbeitsstand: 28. November 2026

Die native iOS-App hat jetzt eine erste testbare Oberfläche mit Start,
Suche, Einkaufsliste, Favoriten und Profil. Die Preisübersicht lädt lokal
gebündelte Beispieldaten, kennzeichnet sie als Demo und zeigt bei jedem Preis
Markt, Quelle und Beobachtungsdatum. Favoriten und Einkaufsliste bleiben in
dieser ersten Version bis zum Schließen der App gespeichert. Der aktuelle
Linux-/macOS-CI-Lauf ist grün: 24 Pakettests sowie 3 App-Tests und ein Build
auf dem iPhone-17-Simulator. Für einen iPhone-Test per TestFlight fehlen noch
Apple Developer Program, App-Symbol und die Zugangsdaten für die Verteilung.

Der ausführliche [Gesamtplan](docs/GESAMTPLAN.md) enthält die Reihenfolge für
Webdesign, Produktidentität, Quellen, Supabase-Rollout und Betrieb. Die
[Merkmalmatrix](docs/PRODUKT_VERGLEICHSREGELN.md) erfasst alle 76 bestehenden
Produktarten und die geplanten Ergänzungen Kinder Joy und Pokémon.

Die Weboberfläche wurde neu gestaltet: Einkaufszettel als Einstieg, sichtbarer
Demo-/Beobachtungsstatus, Händlerabdeckung, Quellen und Datum an Produktpreisen
sowie eine funktionierende Auswahl für Produkte mit Preisbeobachtung.
„Einkauf vergleichen“ führt zu Ein-Laden- und Mehr-Läden-Plänen.
Das strukturierte Katalogmodell trennt Produktart, Vergleichsgruppe, Artikel,
Packung und Preisbeobachtung. Eigenmarken benötigen vollständig bestätigte
Merkmale. Manuelle Korrekturen bleiben beim Reimport erhalten; Herstellerartikel
besitzen händlerübergreifende IDs. [Modell und Bedienung](docs/KATALOG_IMPORT.md).

Supabase ist wieder **aktiv**. Sechs Erweiterungsmigrationen sind eingespielt,
Initialschema und Migrationshistorie abgeglichen. Alle 8.935 alten Beobachtungen
sind gesichert und erhalten; wegen ungeklärter kaufDA-Lizenz blieben sie damals intern
(Stand September 2026; zur Testphase seit 08.12.2026 siehe „Automatische Preisquellen“ weiter unten).
Der [BW-Pilot vom 6. September](docs/PILOT_2026-09-06.md) veröffentlicht erstmals
**3 geprüfte Artikel mit 6 Preisbeobachtungen**; die Preisview zeigt 4 Einträge
für Artikel/Standort. Die Preise stammen vom 2. Juni bis 22. August und sind
als möglicherweise veraltet gekennzeichnet. Der Reimport erhält Korrekturen und
Freigaben ohne doppelte Quellen-IDs. Die Demo bleibt separat verfügbar.
Ältere Zahlen unten sind historische Befunde.

Prüfstand: 33 Webtests, 19 Backendtests, Webbuild, Browserfluss mit echter
Preisview bei vier Breiten sowie Remote-Rollen- und API-Prüfung bestanden.
Vite meldet eine Größenwarnung für das etwa 501-kB-JavaScript-Bündel.
Für die native iOS-App wird Xcode auf einem Mac benötigt. Der Build- und
Simulator-Test läuft zusätzlich über GitHub Actions.

Die lokale Gestaltung verwendet `web/src/shop.css`; `styles.css` enthält noch
den vorherigen Entwurf und wird nicht geladen. Screenshots und Browserbericht
liegen lokal unter `artifacts/live-pilot-20260906-final/` und werden nicht versioniert.
Der reproduzierbare Browsercheck startet und beendet seinen eigenen Vite-Prozess:

```powershell
uv --cache-dir .uv-cache run --python 3.12 --with-requirements scripts/requirements-browser.txt python scripts/inspect_web.py --start-server --live --label live-pilot --verify
```

Er verwendet einen installierten Edge-Browser, mit `--live` die echte öffentliche
Preisview, sonst die gekennzeichnete Demo. Standortantworten werden simuliert.
Das bestätigte Öl-Packungsfoto wird lokal geladen; Quelle und CC-BY-SA-Lizenz
sind sichtbar. Die anderen Pilotartikel verwenden gekennzeichnete Symbolbilder.
Zusätzlich prüft er den strukturierten Loader mit ausdrücklich synthetischen
API-Antworten. Echte Datenbankrechte werden durch separate Remote-Tests geprüft.

## Projektstruktur

```text
ios/Preisfuchs/                 SwiftUI-iOS-App
backend/supabase/schema.sql     Supabase-Datenbankschema
backend/jobs/                   Preis-Update-Job
data/standard_products.json     Standard-Lebensmittel für den MVP
docs/MVP_PLAN.md                Umsetzungsplan
docs/RESEARCH_REPOS_SKILLS.md   Recherche und Toolentscheidungen
docs/PRIVACY_DATA_FLOW.md       Datenschutz und Datenflüsse
docs/KOORDINATION.md            Arbeitsbereiche, Zuständigkeiten, Meldeweg der Chats
THIRD_PARTY_NOTICES.md          Datenquellen, Attribution und Asset-Risiken
```

## Produktauswahl

Die Web-App startet nicht mehr mit einer langen Produktliste, sondern mit
Kategorien:

- Obst
- Gemüse
- Frische
- Molkerei
- Vorrat
- Getränke
- Süßigkeiten
- Tiefkühl
- Backen

Die aktuelle Stammdatenliste enthält 76 Lebensmittel und Alltagsprodukte,
darunter Bananen, Eier, Tomaten, Milch, Nudeln, Schokolade, Tiefkühlpizza,
Toastbrot, Müsli, Fleisch/Wurst, Drogerieartikel, Babyprodukte und Tierbedarf.
Produkte werden nicht mehr nur als generische Oberbegriffe angezeigt. Der
Katalog nutzt konkrete Produktnamen und Packungsgrößen wie `Milka Alpenmilch
Schokolade 100 g`, `funny-frisch Chipsfrisch Oriental 175 g`, `Barilla
Spaghetti n.5 500 g` oder `Milbona H-Milch 1,5% 1 l`. Importierte kaufDA-
Angebote mit eigenem Prospektnamen werden zusätzlich als eigene Warenkorb-
fähige Varianten gruppiert.

Produkte werden in der Web-App bevorzugt mit kuratierten echten Produkt- und
Packungsbildern angezeigt. Für bekannte Packshots nutzt die App Open Food
Facts, für frische Ware und Artikel ohne sauberen Packshot kuratierte
Lebensmittel-/Produktfotos. Erst danach fällt sie auf Kategorie-Bilder zurück.
Die freie Produktsuche bei Open Food Facts ist standardmäßig aus und kann nur
für Entwicklung mit einem Limit von 4 Suchen pro Ladevorgang aktiviert werden.
Neue strukturierte Artikel bekommen nur bei bestätigter Artikel-ID und passender
Packungsgröße ein Packshot aus `data/article_images.json`. Der frühere
Demo-Bildbestand ist noch nicht vollständig geprüft; bekannte Fehlzuordnungen
für Barilla, Backpulver und Senf wurden entfernt.
Für bekannte Prospektvarianten gibt es zusätzlich direkte produktspezifische
Packshots, damit z. B. Haribo Goldbären, Milka Alpenmilch, HiPP Fruchtbrei oder
Fairy Spülmittel nicht mehr nur ein generisches Kategorie-Bild bekommen.

In der Hauptansicht werden nur Produkte angezeigt, für die echte importierte
Preisbeobachtungen vorhanden sind. Produkte ohne aktuelle Quelle bleiben in der
Datenbank, werden aber nicht als Platzhalterpreis angezeigt.

## Shopping- und Warenkorb-Flow

Die Web-App ist als Einkaufsoberfläche aufgebaut:

- Angebots-Hero mit aktuellem günstigem Produkt
- Händler-Leiste für Lidl, Aldi Süd, Rewe, Edeka und Kaufland
- Angebotskarten aus aktiven, datierten Preisbeobachtungen
- Produktkarten mit echten Produktbildern, `Hinzufügen` und Mengensteuerung
- Produktart-Auswahl innerhalb einer Kategorie, z. B. `Chips`,
  `Gummibärchen`, `Kekse`, `Schokolade` und `Nüsse` unter `Süßigkeiten`
- Warenkorb mit Zwischensumme und Artikelverwaltung
- Checkout-Vergleich mit zwei Optionen:
  - nur ein Laden: günstigster Gesamtpreis, wenn alles im selben Laden gekauft wird
  - maximal sparen: günstigste Aufteilung der Produkte über mehrere Läden
- obere Shop-Leiste mit Suche, PLZ, Umkreis und klickbarem Warenkorb
- linke Shop-Navigation mit Bereichen und Filtern
- eigener `Prospekte & Deals`-Tab und eigene Kassenansicht
- im Browser gespeicherter Warenkorb und importierbarer Teilen-Link
- App-Rabatte standardmäßig aus; personalisierte Coupons mit eigenem Opt-in
- Rückgängig-Aktion nach dem Entfernen eines Warenkorbartikels
- sichtbare Ersparnis zwischen vollständigem Ein-Laden-Einkauf und Aufteilung;
  Fahrtkosten und zusätzliche Einkaufszeit bleiben ausdrücklich unberücksichtigt

Händler werden als klare markenfarbige Badges angezeigt, nicht als
nachgebaute oder falsche Logo-Bilder. Im Marktvergleich wird pro Produkt nur
die neueste aktive Beobachtung je Händler verwendet; bei mehreren
Beobachtungen desselben Zeitpunkts gewinnt der günstigere Preis. Fehlende
Artikel werden nicht mit `0 €` verrechnet, sondern machen eine Summe sichtbar
zur unvollständigen Teilsumme.

## Lokaler Start

### Windows-Testversion im Browser

Die native iOS-App kann auf Windows nicht direkt gebaut oder im iOS-Simulator
gestartet werden. Damit du Korblo trotzdem sofort testen kannst, gibt es
zusätzlich eine Web/PWA-Version.

Wenn die Web-App Supabase-Daten laden soll, lege zuerst `web/.env.local` an:

```text
VITE_SUPABASE_URL=https://eanggjsdpjjskqycvknx.supabase.co
VITE_SUPABASE_ANON_KEY=DEIN_ANON_PUBLIC_KEY
```

Start auf deinem Windows-PC:

```powershell
cd A:\Codex\Preisfuchs
.\start-web.ps1
```

Danach im Browser öffnen:

```text
http://localhost:5173
```

Test auf deinem Handy im gleichen WLAN:

```text
http://192.168.178.92:5173
```

Falls das Handy die Seite nicht öffnet, muss Windows den Node/Vite-Server in
der Firewall für private Netzwerke erlauben.

## Standortfilter

Die Web-App kann nach Postleitzahl und Umkreis filtern. Dafür werden
Filialdaten aus OpenStreetMap/Overpass im Browser geladen:

- Adresse
- Entfernung in km
- Öffnungszeiten, sofern in OpenStreetMap gepflegt

Die Preisbeobachtungen sind aktuell meist händlerbezogen. Die nächste passende
Filiale im gewählten Umkreis dient deshalb nur als Orientierung für Weg und
Öffnungszeiten. Die Oberfläche kennzeichnet ausdrücklich, dass der angezeigte
Preis nicht für diese konkrete Filiale bestätigt ist.

### Native iOS-App

1. Führe im Ordner `ios/` den Befehl `xcodegen generate` aus.
2. Öffne `ios/Preisfuchs.xcodeproj` in Xcode.
3. Wähle ein iPhone-Simulator-Ziel.
4. Starte die App. Ohne Supabase-Konfiguration startet sie im Demo-Modus.

Hinweis: Dieser Rechner läuft unter Windows. Der iOS-Simulator wird lokal auf
einem Mac mit Xcode oder in GitHub Actions ausgeführt.

## Supabase Setup

Die genaue Anleitung liegt in `docs/SUPABASE_SETUP.md`.

Kurzfassung:

1. Neues Supabase-Projekt anlegen.
2. `backend/supabase/schema.sql` im SQL Editor ausführen oder GitHub-Integration mit Working directory `.` aktivieren.
3. Lokale `.env` mit `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` und
   `SUPABASE_ANON_KEY` anlegen.
4. Für die Website auf GitHub Pages die Repository-Secrets `VITE_SUPABASE_URL`
   und `VITE_SUPABASE_ANON_KEY` (öffentlicher Publishable-Key) setzen. Ohne sie
   baut `deploy-pages.yml` nur die Demo.
5. Verbindung testen:

```powershell
uv --cache-dir .uv-cache run --python 3.12 --with-requirements backend/jobs/requirements.txt python backend/jobs/test_supabase_connection.py
```

5. Diese GitHub-Secrets später im privaten Repo eintragen:

```text
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
```

Der Update-Job läuft auch ohne Secrets im Dry-Run und schreibt dann nichts in
die Datenbank.

Die Migrationen schalten Row Level Security auch für interne Update-Läufe ein,
entziehen Browserrollen sämtliche Schreibrechte und geben nur benötigte
Lesespalten frei. `raw_payload` bleibt für `anon` und `authenticated` gesperrt.
Die Web-App liest bevorzugt eine RLS-respektierende View mit den aktiven,
neuesten Beobachtungen statt die vollständige Preishistorie zu übertragen. Ein
zusätzliches `is_public`-Gate veröffentlicht nur Beobachtungen, deren Quelle und
Weiterverwendung ausdrücklich geprüft wurden; ungeklärte Altimporte bleiben
intern.
Der lokale Supabase-Smoke-Test prüft zusätzlich, dass Rabattspalten,
Veröffentlichungs-Gate und aktuelle View vorhanden sind. In der momentan
verbundenen Instanz fehlt `requires_app` noch; dort müssen die eingecheckten
Migrationen vor dem nächsten produktiven Import ausgerollt werden.

Der lokale App-Rabatt-Demomodus ist unter
`http://localhost:5173/?demo=app-rabatte` erreichbar. Seine Beispielpreise
sind ausdrücklich keine aktuellen Live-Angebote.

## Automatische Preisquellen

Der tägliche Job `backend/jobs/price_update_job.py` importiert standardmäßig:

- Open Prices, falls für Produkte Barcodes hinterlegt sind
- keine geschützten oder lizenzrechtlich ungeklärten Händlerseiten

Die Open-Prices-API wurde am 2026-05-10 gegen das offizielle Schema unter
`https://prices.openfoodfacts.org/api/schema` geprüft. Der Preis-Endpunkt
unterstützt `product_code` und `size`, aber keinen `country`-Filter. Live-
Aufrufe mit `product_code` lieferten beim Test serverseitig HTTP 500; der Job
überspringt solche Open-Prices-Ausfälle pro Barcode und importiert die
übrigen Quellen weiter.

Der alte kaufDA-HTML-Parser im täglichen Job bleibt dort deaktiviert.
kaufDA-Prospektangebote kommen seit 08.12.2026 über einen eigenen Import
(`backend/jobs/kaufda_offers_agent.py`, Workflow „kaufDA offers“, Mo + Do
05:30 UTC): Angebote zu Produkttypen aus `data/product_types.json` hängen am
Typ, alle anderen Angebote mit erkennbarer Packung werden Katalogartikel (an
vorhandenen GTIN-Produkten gleicher Familie und Größe oder als eigenes
`offer_…`-Produkt; Details `docs/KATALOG_IMPORT.md`). Betreiberentscheidung für die Testphase
(08.12.2026): Diese Angebote erscheinen öffentlich wie andere Quellen, auch auf
der Website, ohne Tester-Sperre. Das Risiko (kaufDA-AGB, Datenbankrecht) ist
benannt und wird bewusst getragen; der Release folgt erst, wenn eine große
alternative Datenquelle eingebaut ist.

App-exklusive Händlerpreise werden als eigene, bedingte Preisart modelliert.
Die Web- und iOS-Oberfläche kennzeichnet `Nur mit <App-Name>`; in der Web-App
kann der Vergleich freiwillig auf öffentliche App-Rabatte erweitert werden.
Personalisierte Coupons benötigen ein zweites ausdrückliches Opt-in. App-Name,
Coupon-Aktivierung, Personalisierung, Normalpreis und Gültigkeit werden separat
gespeichert. Details und Beschaffungsstrategie stehen in
`docs/APP_RABATTE.md`.

Der Import probiert pro Produkt zuerst konkrete Produktnamen und Suchbegriffe
aus dem Katalog und nutzt breitere Fallback-Begriffe erst danach. Dadurch
landen Prospektdetails wie Marke, Sorte und Packungsgröße in
`price_observations.product_name`. Die Web-App bildet daraus einzelne
Produktkarten und vergleicht diese Varianten im Warenkorb. Jede Variante wird
zusätzlich anhand ihres echten Angebotstitels klassifiziert, damit z. B.
Apfelschorle, Babybrei oder Wurst nicht im Obst-/Äpfel-Tab hängen bleiben.

Für `Milbona Bio H-Milch 1,5% 1 l`, `Milbona Gouda jung 400 g` und
`Kölln Blütenzarte Haferflocken 500 g` sind über den offiziellen
Open-Food-Facts-Produktendpunkt geprüfte GTINs hinterlegt. Der Open-Prices-
Dry-Run normalisierte damit 4 Beobachtungen für Haferflocken. Diese Treffer
stammen aus 2025 und werden daher nicht als aktuell behauptet, sondern sichtbar
als möglicherweise veraltet markiert.

Prüfstand der verbundenen Supabase-Instanz vom 2026-08-27: 76 Produkte und
8.935 Preisbeobachtungen. 7.452 davon waren bereits abgelaufen; die neueste
Beobachtung stammte vom 2026-08-10. Die App-Rabatt-Migration war in dieser
Instanz noch nicht ausgerollt. Dieser Stand ist keine Aussage über heutige
Preisabdeckung.

## Lokaler Projekttest

```powershell
cd A:\Codex\Preisfuchs
.\test-local.ps1
```

Der Test baut die Web-App, startet den Backend-Dry-Run und prüft Supabase,
falls eine `.env` vorhanden ist. Bei einer veralteten verbundenen Datenbank
schlägt der letzte Schritt bewusst mit einem Migrationshinweis fehl.

Die gezielten Tests können unabhängig davon gestartet werden:

```powershell
cd web
npm test
npm run build

cd ..
uv --cache-dir .uv-cache run --python 3.12 --with-requirements backend/jobs/requirements.txt python -m unittest discover -s backend/jobs -p test_price_update_job.py -v
```

## GitHub Actions

`.github/workflows/daily-price-update.yml` führt den Update-Job täglich aus.
Der erste Lauf ist bewusst vorsichtig: Er liest offene Quellen und protokolliert
normalisierte Ergebnisse. Das Schreiben in Supabase passiert erst mit gesetzten
Secrets. GitHub Actions sind auf vollständige Commit-SHAs gepinnt und besitzen
nur Leserechte am Repository. Ein zweiter Workflow prüft Web-Tests, npm-Audit
und Produktions-Build; Dependabot überwacht npm, Python und Actions.

KI-Produktbilder: `ai-packshots.yml` erzeugt sie auf einer Gratis-GPU bei Kaggle
(`backend/jobs/ai_packshots.py`, Kernel `backend/jobs/kaggle/ai_packshot_kernel.py`) und prüft
sie im selben Lauf mit einem zweiten offenen Modell (Vorderseite der Vorlage, Aussehen, Schrift). Freigegebene GTINs stehen in `data/ai_packshots_approved.json`;
`publish-packshots.yml` spielt sie in Supabase ein. Benötigte Secrets: `KAGGLE_USERNAME`,
`KAGGLE_KEY` (oder `KAGGLE_API_TOKEN`), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.

Auf dem Windows-PC erzeugt `backend/jobs/local_packshots.py run` standardmäßig eine Fassung für
Motive ohne Vorlage und zwei für Packshots mit Vorlage. Mit `--manual-review` lässt sich bei Motiven
ohne Vorlage die automatische Prüfung verschieben. Vor der Veröffentlichung bleibt die Sichtprüfung
von Produkt, Verpackung und Schrift. Unsichere Motive lassen sich mit `check --input LAUF --keys-file DATEI`
gezielt nachprüfen oder einzeln neu erzeugen. Artikel ohne Bild haben Vorrang. Beim Rendern mit Vorlage
übernimmt der Generator die exakte Packung und gestaltet die Studioaufnahme neu. Prospektvorlagen bleiben
intern. Das freigegebene Ergebnis für einen Artikel ohne Barcode steht in `data/eigene_bilder.json`.
Für Motive ohne Vorlage kann `--max-image-size 768` die Kantenlänge für den ersten Durchlauf begrenzen.
Bei verpackten Basics kann der Generator die Etikettfläche leer lassen. `backend/jobs/label_overlay.py`
setzt danach Namen und Menge. Die fertige Packung wird vor der Freigabe gesichtet.
Der Bildjob aktualisiert nach der Veröffentlichung die Bildkennzeichen für Dubletten in der Suche.
Für eine Bestandsaufnahme zählt die öffentlich ausgelieferte Bild-URL der aktuell bepreisten Artikel.

Markt-Logos kommen ebenfalls nur aus der Datenbank (Tabelle `chain_logos`, Bucket `logos`). Quelle sind die
quadratischen Dateien in `data/chain_logos/`; `publish-chain-logos.yml` lädt sie hoch und trägt sie ein.

## Datenrealität

Kostenlose Quellen liefern keine vollständige Echtzeit-Abdeckung aller
Supermarkt-Filialpreise. Korblo zeigt an jedem Preis das Beobachtungsdatum.
Die Preise können je nach Filiale und Zeitpunkt abweichen.

Das gilt besonders für App-Coupons: Sie können marktbezogen,
aktivierungspflichtig oder personalisiert sein. Korblo zeigt diese
Bedingungen an und behandelt den App-Preis nicht als allgemein verfügbaren
Regalpreis.
