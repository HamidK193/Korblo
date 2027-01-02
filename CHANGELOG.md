# Changelog

## Unreleased

- Korblo Plus hat auf iPhone, Android und im Web ein gemeinsames Korbmotiv. Die Apps zeigen
  verfügbare Monats- und Jahrestarife zur Auswahl. Gibt es nur für einen Tarif eine Probezeit,
  steht der Hinweis direkt bei diesem Tarif. Im Web lässt sich der Leistungsvergleich aufklappen.
- Bei mindestens zehn Treffern ist unter „Angebote“ auf iPhone und Android ein Platz für eine
  Direktanzeige nach dem achten Produkt vorgesehen. Derzeit ist keine Kampagne eingebunden.
- Die offene Plus-Gratisphase für angemeldete Konten wurde am 30. Dezember 2026 beendet.
- Android 0.0.47 (Build 52) ist im bestehenden internen Google-Play-Test verfügbar. Die App hat
  den Hinweis auf die offene Gratisphase entfernt. Der Play-Testkaufknopf zeigt den vom Store
  gelieferten Folgepreis. Upload-Signatur, Emulatorprüfung und der Rollout sind bestätigt. Die
  Kaufprobe am Gerät steht aus.
  [Build und Emulatorprüfung](https://github.com/HamidK193/Korblo/actions/runs/52863483118)
  [Play-Status](https://github.com/HamidK193/Korblo/actions/runs/52869147811)
- iPhone 1.0.1 (Build 18) ist in TestFlight in „Freunde & Familie“ verfügbar. Gespeicherte Körbe
  auf der Startseite haben mehr Innenabstand und wachsen bei langen Texten mit. Die App zeigt den
  Hinweis auf die Gratisphase erst bei einem aktiven, vom Server bestätigten Kontostatus. Die
  Sandbox-Kaufprobe liegt unter „Profil → Korblo Plus“. Apple bestätigt `APPROVED` und
  `IN_BETA_TESTING`.
  [App- und Simulatorprüfung](https://github.com/HamidK193/Korblo/actions/runs/52870377607)
  [TestFlight-Status](https://github.com/HamidK193/Korblo/actions/runs/52876333065)

- Der Katalog enthält zusätzliche belegte Packungen für Papierwaren, Haushalt, Küche, Pflege, Baby,
  Haustiere und Lutscher. Ein deutscher Pokémon-Booster ist redaktionell erfasst. Die Suchbegriffe
  für Haushalt, Lutscher und Sammelkarten decken Deutsch, Englisch und Türkisch ab.
- Die Web-Suche und der Artikelkatalog zeigen auch verifizierte Artikel ohne Preis und nehmen sie
  in eigene und gemeinsame Körbe auf. Angebots- und Marktfilter berücksichtigen gültige Preise.
- Die Startseite kündigt den App Store und Google Play mit zwei Buttons an. `/iphone/` und
  `/android/` zeigen Vorschauen und erklären den jeweiligen Testzugang.
- Bestätigte Konten, die vor dem öffentlichen Start angelegt wurden, erhalten ab dem Start drei
  kostenlose Kalendermonate Korblo Plus. Die Freigabe endet automatisch. Die Startzeit wird bei
  der Veröffentlichung gesetzt.
- Die Website zeigt die geplanten deutschen Plus-Tarife von 0,99 € im Monat und 9,99 € im Jahr.
  Die Store-Entwürfe sehen 14 Tage Probe für berechtigte Neukunden und die kostenpflichtige Fortsetzung
  bei ausbleibender fristgerechter Kündigung vor.

- Die Website führt direkt zu Angeboten und zum gemeinsamen Korb. Die eigenständige Vergleichsseite
  erklärt vollständige Körbe und Teilsummen. Gängige Kampagnenkennungen lassen die Startseite geöffnet.
- Die gemeinsame Katalogsuche erkennt 15 Warengruppen für Haushalt, Körperpflege und Baby auf Deutsch,
  Englisch und Türkisch. Preisgefilterte Suchergebnisse basieren weiter auf gültigen Beobachtungen.
- Die Web-App lässt Gäste passende Haushalts-Basics aus einer leeren Preissuche in den Browserkorb
  legen. Die Zeilen zeigen die Vergleichsmenge und den fehlenden Preis.
- Neue neutrale Basics-Bilder für Toilettenpapier (10 Rollen), Küchenrollen (4 Rollen) und Magerquark
  (500 g). Geprüfte Originalfotos für Milsani Quarkgenuss Vanille, Bio-Rispentomaten und dmBio Quinoa ergänzen den Katalog.

- Neue Basics-Bilder für Zucker (1 kg), Thunfisch (185 g) und Erdbeeren (500 g). Geprüfte
  Originalfotos ergänzen die Katalogartikel für Kölln-Haferflocken, Gold Fischli, K-Classic Cola
  und Milbona-Kaffeesahne. Bei Nippon Häppchen zeigt ein Originalfoto jetzt die ganze 200-g-Packung.
- Rote und grüne Paprika, Mini-Pflaumen-Rispentomaten und Mandarinen mit Blatt haben neutrale
  Angebotsbilder. Alnatura Mais Chips Natur, Clarkys Tortilla Chips Salted und Comet Cola
  erhalten geprüfte Originalfotos. Die Angebote für Dallmayr Classic und Lavazza Crema e Gusto
  nutzen das passende Katalogbild.

- „Butter · 250 g“ nutzt ein neues neutrales Studiofoto. Zwei bisher bildlose Katalogartikel
  erhalten geprüfte Originalfotos. Nach einer Bildveröffentlichung gleicht der Job die Bildkennzeichen
  für Dubletten in der Suche ab.

- Die Online-Katalogsuche auf iPhone, Android und im Web erkennt gängige englische und türkische
  Suchbegriffe bei jeder Oberflächensprache. „milk“ und „süt“ finden Milch, „Milka çikolata“ sucht
  nach Schokolade der Marke Milka, und „1 l süt“ sucht nach Milch in der passenden Packungsgröße.
  [Artikelsuche](docs/SUCHE.md#deutsch-englisch-und-türkisch)

- Android 0.0.43 (48) ist im bestehenden internen Play-Test verfügbar. Unter „Profil → Sprache“
  lassen sich Deutsch, Englisch und Türkisch ausprobieren. Der signierte Emulatorlauf hat auch
  Sprachwechsel, Neustart und Einkaufsmodus geprüft. Der Plus-Kauf ist in dieser Vorschau deaktiviert.
  [Play-Status](https://github.com/HamidK193/Korblo/actions/runs/50912965821)
  [Emulatorprüfung](https://github.com/HamidK193/Korblo/actions/runs/50902281778)
- iPhone 1.0.1 (16) ist mit derselben Sprachvorschau in der bestehenden TestFlight-Gruppe
  „Freunde & Familie“ verfügbar. Apple bestätigt `APPROVED` und `IN_BETA_TESTING`. Die Archivprüfung
  bestätigt die App-Einladungslinks und den deaktivierten Plus-Kauf.
  [TestFlight-Status](https://github.com/HamidK193/Korblo/actions/runs/50919636735)
  [Signaturprüfung](https://github.com/HamidK193/Korblo/actions/runs/50912814839)

- Kompakter Korbkopf mit Korbname und Abwärtspfeil links sowie „Teilen“ und „…“ rechts. Der Korbname
  und „Körbe verwalten“ im Profil öffnen dieselbe Übersicht mit eigenen und gemeinsamen Körben,
  Mitgliedern und Einladungen.
- Ein Tipp auf einen Korb in der Übersicht wechselt direkt zu ihm. „Neuer Korb“ steht in jedem
  Gruppenabschnitt und im Gruppendetail, auch bei leeren Gruppen. „Erstellen“ speichert den benannten
  Korb direkt in der Gruppe und öffnet ihn.
- Einladungslinks sind für den direkten Beitritt in der App eingerichtet. Korblo verwendet die
  bestehende Anmeldung oder setzt den Beitritt nach der Anmeldung fort. Wenn die App nicht verfügbar
  ist, übernimmt der Browser den Beitritt per Link. Die Geräteprüfung der signierten Testversionen steht aus.
- Android 0.0.40 (45) ist mit der neuen Korbverwaltung und den App-Einladungslinks im internen Play-Test
  aktiv. Google Play hat den Abschluss der Veröffentlichung bestätigt. Der signierte Emulatorlauf ist
  bestanden. [Play-Status](https://github.com/HamidK193/Korblo/actions/runs/50686381061)
  [Emulatorprüfung](https://github.com/HamidK193/Korblo/actions/runs/50681921548)
- iPhone 1.0.1 (15) ist in der bestehenden TestFlight-Gruppe „Freunde & Familie“ verfügbar. Apple hat
  den Build für den externen Test freigegeben (`APPROVED`, `IN_BETA_TESTING`). App-Signatur und
  App-Store-Profil bestätigen `applinks:korblo.de`. Der Aufruf eines Einladungslinks auf einem iPhone
  mit dem installierten TestFlight-Build steht noch zur Prüfung aus.
  [TestFlight-Status](https://github.com/HamidK193/Korblo/actions/runs/50689309504)
  [Signaturprüfung](https://github.com/HamidK193/Korblo/actions/runs/50684694887)

- Vorgaben für den Erststart, die Store-Motive, den Website-Footer und die Sicherheitsabnahme
  in [Erster Nutzen und Vertrauen](docs/ERSTER_NUTZEN_UND_VERTRAUEN.md) festgehalten. Der
  Packshot-Folgelauf akzeptiert erfolgreiche Datenbankläufe aus dem eigenen Repository auf `main`.
- Die Website führt von „So geht’s“ zum gemeinsamen Korb. Der Footer bündelt Produkt, Hilfe
  und Rechtliches. Bei einem Katalogausfall bleibt die Suche erhalten und lässt sich wiederholen.
- Die iPhone- und Android-Einführung führt direkt zur Produktsuche. Suche, Angebote und Korb
  zeigen verständliche Lade-, Leer- und Fehlerzustände. Beim erneuten Laden bleiben vorhandene
  Suchtreffer sichtbar. Die Korbsumme zeigt, für wie viele Artikel ein Preis vorliegt.
- Android nutzt die korrigierten `semver`-Versionen 6.3.2 und 7.8.6.
- Die [Store-Entwürfe](docs/marketing/store-screenshots/README.md) zeigen auf iPhone und Android
  jeweils Angebote, den Korbvergleich und gemeinsames Einkaufen.
- Die Live-Prüfung für Studiofotos fragt ausschließlich den konfigurierten Supabase-Server
  per HTTPS ab. Neue Kopien freigegebener Open-Food-Facts-Fotos verwenden SHA-256 im Dateinamen.

- Testversionen vom 20.12.2026 mit „Gemeinsam einkaufen“ und den einheitlichen Angebotskarten.
  [Android 0.0.32 (37)](https://github.com/HamidK193/Korblo/actions/runs/50646200563) ist im internen
  Play-Test aktiv. iPhone 1.0.1 (13) ist nach Apples Beta-Prüfung in der TestFlight-Gruppe
  „Freunde & Familie“ aktiv. [Statusprüfung](https://github.com/HamidK193/Korblo/actions/runs/50647211710)

- Gemeinsam einkaufen ist sichtbar (20.12.2026, iPhone, Android, Web). Im Korb steht neben „…“ ein Knopf
  „Teilen“. Er führt zu „Gemeinsam bearbeiten“ (Einladung in den Haushalt, zu zweit kostenlos) oder zu „Als
  Kopie senden“. Ab drei Artikeln erscheint einmal die Karte „Zusammen einkaufen?“. Geteilte Körbe zeigen
  „Gemeinsam mit …“ und bei Artikeln „von …“. Die Einführung der Apps hat die Folie „Gemeinsam einkaufen“.
  Das iPhone hat dafür Gruppen und gemeinsame Körbe auf dem bestehenden Backend bekommen.

- Angebote auf Produktkarten sind einheitlich (20.12.2026). Das Rabattfeld steht oben links auf dem Bild. Der
  Preis steht in einer Zeile mit dem durchgestrichenen Normalpreis daneben, ohne rosa Fläche. Alle Karten einer
  Reihe sind gleich hoch, Kette und Datum stehen unten bündig.

- Alle 1786 Produktbilder von Artikeln mit Preis sind eingestuft (`data/bild_einstufung.json`). Das Studio
  ersetzt zuerst Handfotos, danach schlechte eigene Bilder. Gute Bilder bleiben unverändert.

- Produktkarten legen Artikel über einen runden Eckknopf oben rechts in den Korb. Er sitzt halb auf der
  Kartenkante und zeigt danach einen Haken oder die Menge. Ein Tipp auf den Artikel öffnet die Produktseite,
  dort lässt sich die Menge mit „−“ und „+“ einstellen.

- Der Korb bietet „Ein Laden“ und „Günstigster Preis je Artikel“. Wenn mehrere Läden für mehr Artikel
  Preise liefern als ein einzelner Laden, zeigt Korblo die Kombination. Der Einkaufsmodus übernimmt
  Preise, Mengen und Läden aus dem gewählten Plan. Produktbilder im Korb sind größer und mittig
  ausgerichtet. Produktkarten haben eine beschriftete Aktion „In den Korb“.

- Die Katalogsuche findet eindeutige Warengruppen auch ohne das Suchwort im Artikelnamen. Bei „Schokolade“
  gehören dazu etwa Duplo und Ferrero Rocher. Unter den ersten Treffern stehen passende Suchvorschläge
  wie „Pralinen“, sofern diese Produktart im gefilterten Ergebnis vorkommt.

- Katalogsuche nach Produktarten (18.12.2026). „Wasser“ findet stilles Wasser, Medium, Sprudel und Wasser mit
  Geschmack. „Katzenfutter“ umfasst Nass- und Trockenfutter, Snacks und Ergänzungsfutter. Die gemeinsame
  Katalogabfrage liefert die belegte Art für iOS, Android und Web. Sortenoffene Angebote bleiben bei der
  allgemeinen Wassersuche sichtbar.

- Gespeicherte Körbe lassen sich für den Einkauf kopieren. Die Arbeitskopie übernimmt Mengen und Marktwahl.
  Nach dem Abschluss steht der gespeicherte Korb für den nächsten Einkauf bereit.

- Web-App nach UX v3 (18.12.2026): Start mit kompaktem Korb, gespeicherten Körben, „Oft gekauft“ und
  personalisierten Angeboten. Im Korb stehen Ergebnis und „Einkaufen“ im Vordergrund. Weitere Aktionen
  liegen im Menü. Beim Öffnen einer Startkarte bleibt deren Bild im Produktdialog verfügbar.

- Android-Suche nach UX v3 (17.12.2026, docs/UX_V3_EINFACH.md): Ohne Eingabe stehen höchstens fünf „Zuletzt
  gesucht“ mit Löschen-x und sechs Kategorie-Kacheln da; „Alle Kategorien“ klappt die übrigen auf. Mit Eingabe
  liegt unter dem Suchfeld eine Chip-Zeile („Filter“, „Angebote“, „Bio“, „Eigenmarke“, „Basics“ und gesetzte
  Filter mit „×“). Die Treffer stehen als Liste, je Gruppe zuerst sechs, darunter „Mehr zeigen“; weitere Seiten
  lädt der Server erst danach.

- iPhone-App nach UX v3 (17.12.2026, docs/UX_V3_EINFACH.md), geprüft in iPhone-13-Größe:
  **Start** mit kompaktem Kopf, „Dein Korb“ (Artikelzahl, günstigster Laden, Summe, bei Lücken „Teilsumme“,
  einziger Hauptknopf „Einkaufen“ öffnet den Einkaufsmodus; leer eine Zeile mit „Produkte suchen“), „Oft gekauft“
  (nur auf dem Gerät gezählt: in den Korb +1, beim Einkauf abgehakt +2; ohne Verlauf Favoriten und zuletzt
  angesehen) und „Angebote für dich“ (Angebote und starke Rabatte zusammen, nach gekauften Kategorien und Ketten
  sortiert; ohne Verlauf „Angebote der Woche“). Darunter Kategorien, Basics, Fußbereich; Kategorie-Reihen,
  Favoriten, Zuletzt angesehen, „Hilf mit“ und „Märkte in deiner Nähe“ entfallen. **Korb** mit Menü „…“ (Korb
  teilen, Bon scannen, Läden wählen, Karte, Korb leeren), Ergebnis-Karte mit zwei Alternativen zum Antippen und
  „Einkaufen“, schlichten Zeilen (Bild, Name, Menge, Preis mit Datum) und kleinerem Umschalter. Die reine
  Umkreis-Zeile steht auf Start und im Korb nicht mehr, Probleme mit dem Standort weiter schon. **Suche** ohne
  Eingabe mit Scanner-Knopf, „Zuletzt gesucht“ (fünf, je mit Löschen-x) und sechs Kategorie-Kacheln mit „Alle
  Kategorien“; mit Eingabe Filter als Chip-Zeile unter dem Feld und je Gruppe sechs Treffer mit „Mehr zeigen“.
  Karten heben sich mit feinem Rand und leichtem Schatten vom Seitengrund ab. Mehrere Körbe folgen als Nächstes.

- Android-Korb nach UX v3 (17.12.2026, docs/UX_V3_EINFACH.md): Überschrift „Korb“ mit Menü „…“ (Korb teilen,
  Körbe verwalten, Bon scannen, Läden wählen, Karte; darunter Erledigte entfernen und Korb leeren). Die
  Ergebnis-Karte zeigt den günstigsten Laden mit Summe, darunter klein zwei Alternativen (zuerst der Spar-Tipp,
  dann die nächsten Märkte; Tippen wählt sie) und den einzigen Hauptknopf „Einkaufen“. Die Artikelzeilen sind
  schlicht: Bild, Name, Menge mit − und +, Preis mit Datum; Wischen nach links oder „−“ bei 1 entfernt den Artikel
  mit „Rückgängig“. Abgehakt wird im Einkaufsmodus. Der Umschalter „Einkauf · Favoriten“ ist kleiner; der
  Abgleich-Hinweis erscheint nur noch bei einem Fehler.

- Android-Start nach UX v3 (17.12.2026, docs/UX_V3_EINFACH.md): Unter dem kompakten Kopf stehen „Dein Korb“,
  „Oft gekauft“ und die Angebote. „Dein Korb“ zeigt Artikelzahl, günstigsten Laden mit Summe und den
  Hauptknopf „Einkaufen“, dazu höchstens zwei gespeicherte Körbe; ohne Korb eine Zeile mit „Artikel suchen“.
  „Oft gekauft“ zählt In-den-Korb und Abhaken nur auf dem Gerät, ohne KI; ohne Verlauf stehen dort Favoriten
  und zuletzt angesehene Artikel. „Angebote für dich“ fasst Angebote und starke Rabatte zusammen und stellt
  gekaufte Kategorien und Märkte nach vorn; ohne Verlauf heißt die Reihe „Angebote der Woche“ bzw. „in deiner
  Nähe“. Kategorien, Basics und Fußbereich folgen darunter. „Stark reduziert“, die Kategorie-Reihen,
  „Deine Favoriten“, „Zuletzt angesehen“, „Hilf mit“ und „Märkte in deiner Nähe“ entfallen auf Start.
  Karten haben einen feinen Rand, damit sie sich vom Seitengrund abheben.

- Fehlende Produktbilder in kleinen parallelen ImageGen-Läufen erzeugen und einzeln an ihrer Vorlage prüfen.
  Der Studio-Publisher übernimmt ausschließlich freigegebene Bilder. Die Laufbilanz misst Erzeugung je Minute.

- Bedienung und Typografie auf iOS, Android und in der Web-App vereinheitlicht. Geöffnete Preisverläufe,
  Preisalarme, Marktpreisdetails und Dialoge verwenden dieselben Schriftrollen für Hinweise und Zustände.
  Suche, Angebote, Korb und Profil passen ihre Zeilen und Aktionen an schmale Ansichten und größere Schrift an.

- Angebote auf iOS, Android und Web erhalten einen dezent rötlich getönten Preisbereich. Aktueller
  Preis, Streichpreis und der weiße Rabatt auf kräftigem Rot stehen zusammen. Auf schmalen Karten
  kann der Rabatt unter die Preise umbrechen.

- Produktbilder (16.12.2026) verwenden beim Rendern mit Vorlage einen präziseren Prompt für
  Verpackungsform, Ausrichtung, Sorte und Mengenaufdruck. Freigaben für Artikel ohne Barcode
  lösen den Upload aus. Prospektvorlagen bleiben außerhalb der öffentlichen Release-Dateien.
  17 Artikel mit Preis haben durch diese Freigaben erstmals ein Bild erhalten.

- Produktansichten auf iOS, Android und Web (16.12.2026): Quellen, Urheber und Lizenzen stehen zentral unter
  „Datenquellen“. Rabatte sind als kontrastreiche Prozentangabe direkt am Angebotspreis sichtbar.
  Der Preisverlauf verwendet kurze Hinweise und eine einheitliche Hilfetypografie. Die Web-App zeigt
  Tagesbestpreise der letzten acht Wochen.
- Katalogbilder (16.12.2026): 569 geprüfte Originalfotos aus Open Food Facts und sechs Bilder
  aus Originalfotos für Getränkegebinde veröffentlicht. 41 Artikel mit Preis haben erstmals ein Bild.
  Fehlt ein geprüftes Produkt noch in Supabase, übernimmt der Bildabgleich es nach einem
  Abgleich von Barcode und Foto direkt aus Open Food Facts.
- Produktbilder (16.12.2026): 49 geprüfte KI-Motive veröffentlicht. Bei elf Motiven aus Lauf 77
  ließ sich die Schrift ohne neues Rendern korrigieren. Für Motive ohne Vorlage erzeugt der Windows-PC
  zuerst eine Fassung. Die automatische Prüfung lässt sich verschieben. Mit anschließend gesetzter
  Etikettenschrift benötigte der Lauf `nacht78` bei 768 Pixeln durchschnittlich 62 Sekunden je Motiv.
- Android-Google-Anmeldung (15.12.2026, Test Betreiber: nur „Die Anmeldung mit Google hat nicht geklappt.“, kein
  Browserfenster, Supabase sah nur /authorize): Scheitert das Google-Fenster, öffnet der Browser-Ausweg erst, wenn die
  App wieder vorn ist (sonst hielt expo-web-browser das späte „aktiv“ für „Browser geschlossen“), und im eigenen Task
  der App statt über die Zwischen-Activity. Die rote Meldung nennt jetzt immer einen kurzen Grund, bei Ausweg beide
  Schritte („Fehler 10, Browser: dismiss“, „Fehler 400: Bad ID token“). Seite auth/callback und Browser-Sitzung
  teilen sich einen Code-Tausch, damit eine geklappte Anmeldung keine Fehlermeldung zeigt.
- iPhone, Start (14.12.2026, Auftrag der Koordination): Start lädt mit PLZ alle Reihen in einer Abfrage (`start_page`) mit der auf 2 Nachkommastellen gerundeten PLZ-Mitte, Umkreis und „Meine Märkte“. Die Antwort bleibt 10 Minuten im Speicher. Bei Fehlern versucht die App es zweimal neu (0,8 s, 1,6 s) und zeigt danach die Reihen wie bisher aus allen Preisen. Alle Preise lädt sie erst 3 s nach der Antwort oder sobald man Start verlässt. Gemessen im CI-Simulator (PLZ 70173, App-Start bis zur ersten Reihe mit Bildern): vorher 16,0 s und 15,2 s, nachher 3,7 s und 3,0 s. Kein neuer Build.
- Android-Start aus einer Abfrage (14.12.2026, Auftrag der Koordination): Start holt seine Reihen über die RPC
  `start_page` (Angebote bzw. „Gerade beobachtet“, Basics, „Stark reduziert“, vier Kategorien) mit der auf 2
  Nachkommastellen gerundeten PLZ-Mitte, Umkreis und „Meine Märkte“; nie mit der Position des Handys. 57014 zweimal
  wiederholt (0,8 s, 1,6 s), Antwort 10 Minuten zwischengespeichert, nach einem Fehler die bisherigen Reihen aus allen
  Preisen. Alle Preise laden erst 3 s nach der Antwort (sofort nach einem Fehler oder beim Öffnen eines Produkts,
  spätestens nach 10 s). Lose Ware (`image_kind = produce`) füllt das Bild. Favoriten und „Zuletzt angesehen“
  bleiben auf dem Gerät.
- Ketten (14.12.2026, Auftrag der Koordination): Combi ist die zehnte Standardkette in `data/chains.json`, iPhone, Android und Web (Preisvergleich, Umkreis, Basics, Kassenbon-Auswahl). Bis das Logo in `chain_logos` steht, zeigen die Apps das Kürzel „Co“ in Weiß auf Combi-Rot (#E30613, Kontrast 4,9:1).
- Basics-Prüfung (14.12.2026): Regeln weniger streng, wo sie echte Treffer verloren. Senf ohne Sortenwort zählt als
  mittelscharf (Ausschlüsse süß, bayerisch, Estragon …), Sandwichtoast ist Toast, `bio` nur als Wortanfang (San
  Fabio ist kein Bio; BioBio und dmBio bleiben draußen). Kategorien: „Sandwichtoast/Buttertoast Weizen“ ist Toast,
  nicht Bier bzw. Snack to go. Handelsmarke „Heimat“ (Netto/Edeka, „Unsere Heimat“). Migration
  20261214240000_beobachtung_unbranded_vom_artikel.sql: Preise ohne Marke übernehmen `unbranded` vom Artikel
  (Trigger), damit kaufDA lose Ware wie Wild-Bratwurst nicht wieder auf `manufacturer` setzt; Test
  supabase/tests/beobachtung_unbranded.test.sql.
- start_page: Bildart „produce“ (14.12.2026; Migration 20261214230000_start_page_produce.sql). Neue Spalte
  `loose` an `neutral_packshots` und `basic_images` (Standard false); die Bilder-Zentrale markiert damit Bilder
  loser Ware. start_page liefert dann `image_kind = 'produce'` (Artikel mit neutralem losem Bild, Basics), Basics
  haben jetzt auch `image_kind`. Test mit ungemessenem Aufwärm-Aufruf.
- kaufDA-Zuordnung (14.12.2026, Fund der Koordination in start_page; Migration
  20261214220000_ristorante_meine_metzgerei.sql): Angebote ohne genauen Familientreffer hängen jetzt an einem
  Barcode-Artikel derselben Marke und Größe, wenn sich die Familie nur um ein allgemeines Produktwort unterscheidet
  („Ristorante Salame“ = „Ristorante Pizza Salame“ 320 g) und genau ein Produkt passt. Marke „Meinen Metzgerei“
  heißt „Meine Metzgerei“.
- Web-App, Start aus der RPC `start_page` (14.12.2026): Start lädt eine Abfrage (~13 KB gzip) mit der gerundeten
  PLZ-Mitte statt aller Preise; alle Preise kommen 3 s danach (sofort beim Verlassen von Start). Rückfall auf die
  alten Abfragen, wenn die RPC scheitert oder keine PLZ gesetzt ist. Bilder laden höchstens 4 gleichzeitig, die
  erste Reihe zuerst. Kachel „Märkte in deiner Nähe“ nur mit Standardketten. LCP Start bei langsamem 4G 10,0 → ~3,8 s.
- Start-RPC `public.start_page` (14.12.2026, Plan docs/START_RPC.md; Migration 20261214210000_start_page.sql):
  eine Abfrage für Start mit Ketten in der Nähe und den Reihen offers, observed, basics, reduced und vier
  Kategorien; nur Artikel mit Preis und Bild, je Reihe höchstens 16, kein Artikel (keine Dublette) doppelt.
  Neu `retailers.chain_id` (wie data/chains.json: aldi = Aldi Süd, netto = beide Netto) und
  `catalog_package_label(package)` (wie sizeLabel in web/src/families.ts). Über die Schnittstelle 0,19–0,40 s
  (erster Aufruf nach dem Einspielen 1,55 s), 6,5–13 KB gzip; Reihen „Angebote“ und „Stark reduziert“ für
  Stuttgart gleich einer unabhängigen Nachrechnung aus den öffentlichen Daten. pgTAP-Test
  supabase/tests/start_page.test.sql. Die Clients schicken nur die gerundete PLZ-Mitte; die Funktion liest nur.
- Dubletten in der Suche (14.12.2026, Auftrag der Koordination; Migration 20261214200000_suche_dubletten.sql):
  Derselbe Artikel mit mehreren Barcodes (gleiche Familie, gleiche Zahlen im Namen, gleiche Packung) erscheint in
  `catalog_page` jetzt einmal, über alle Seiten: der mit Preis, dann mit Bild, dann der besser passende. Ein genauer
  Barcode-Treffer bleibt sichtbar; Daten, Preise und Bilder bleiben an ihren Artikeln. Schlüssel
  (`catalog_search.dup_key`) und „hat Bild“ (`has_image`) sind vorberechnet; `has_image` zieht der tägliche
  Preisjob nach (`catalog_search_refresh_images`), weil Bildjobs keine Trigger auslösen. Geprüft über alle Seiten
  von 16 Suchen: keine Gruppe doppelt, keine verloren (z. B. „milch“ 893 → 816 Zeilen, „cordon bleu“ 15 → 13,
  „filetsteaks“ 2 → 1); erste Seite 10–380 ms, leere Suche 0,41 s.
- Web-App, Start-Paket (14.12.2026): JS beim Start 235 → 139 KB gzip. Der volle Supabase-Client (Anmeldung,
  Realtime, Speicher) kommt erst nach dem Start (öffentliche Daten über PostgREST); Profil, Korb, Katalog,
  Produktblatt, Kassenbon, Einkaufsmodus, Plus und Korb-Leiste laden bei Bedarf. Start zeichnet schon mit den
  250 neuesten Preisen, die übrigen laden dahinter. LCP bei langsamem 4G 17 → ~10 s. Plan für eine Start-RPC:
  `docs/START_RPC.md`.
- Web-App, Tempo und Bedienbarkeit auf dem Handy (14.12.2026, gemessen bei 390 px, langsames 4G, 4× CPU):
  Produktliste fällt bei Zeitüberschreitung nicht mehr auf Demo-Daten zurück (Wiederholung, Produkte mit Preis
  reichen); Startreihen laden ihre Bilder erst nahe am sichtbaren Bereich und halten bis dahin den Platz frei
  (CLS 1,17 → 0,07, Bilder 124/2,5 MB → ~70/1,2 MB); Basics-Bilder als 400-px-Vorschau; Reihen wachsen nur am
  Ende; h1 auf Suche/Kategorie, Kartentitel dort h2; `<main>` auf den statischen Seiten.
- OFF-Agent (14.12.2026, Meldung des Bilder-Chats über die Koordination): `known_gtins` brach viermal mit
  Statement-Timeout ab, jeweils während meiner Migrationen und SQL-Prüfungen (Last auf der Datenbank); die Abfrage
  selbst war nicht langsamer geworden. Sie und `stale_gtins` blättern jetzt nach GTIN (Keyset über
  `idx_catalog_articles_gtin`) statt mit Offset: 27 kurze Indexabfragen, 5 s statt 8 s für alle Seiten, und
  Katalogänderungen während des Laufs verschieben keine Zeilen.
- Suchtabelle (14.12.2026, Auftrag der Koordination „Suche auch beim ersten Aufruf unter 1 Sekunde“; Migration
  20261214170000_suchtabelle.sql): neue Tabelle `catalog_search` mit einer schmalen Zeile je Katalogartikel (Name,
  Suchtext aus Name und Marke, GTIN, Kategorien, Basic-Typ und die Zeiträume mit sichtbarem Preis). Trigger auf
  `catalog_articles`, `products` und `price_observations` halten sie aktuell; kein Job muss etwas aufrufen, Bilder
  bleiben in der Katalogsicht. Trigramm-Index auf den Suchtext. `catalog_page` und `public_catalog_categories`
  lesen daraus; die Seitenzeilen kommen einzeln aus `public_catalog_articles` („offset 0“, sonst baute der Planer
  die ganze Sicht auf). Alt gegen neu in einer Transaktion: 30 Abfragen zeilengleich, neu 8–470 ms statt bis
  4,8 s beim ersten Aufruf. Neu aufbauen: `select public.catalog_search_rebuild();`. SQL-Tests auf die
  `catalog_page`-Fassung mit `only_priced` (7 Parameter) nachgezogen.
- Android (14.12.2026, Datenseite): Basics-Preise ordnen die Kette nach der neuen Spalte `chain_name` zu (Rückfall:
  Händlername), den Netto-Händler nach `retailer_id`. Je Kette steht ein Preis, der günstigste mit seinem Datum;
  Netto erscheint nie doppelt. Die Start-Reihe „Deine Favoriten“ zeigt wie iPhone und Website nur Artikel mit
  Preis; Favoriten ohne Preis bleiben unter „Favoriten“ im Korb.
- Web-App, Basics (14.12.2026): Kettenname aus chain_name (Netto Marken-Discount und Netto Dansk → Netto), je Kette ein Preis.
- iPhone, Basics (14.12.2026): Kettenname aus chain_name (Netto Marken-Discount und Netto Dansk → Netto), je Kette der günstigste Preis mit seinem Datum; fehlt chain_name, bleibt der Händlername.
- Marken im Namen (14.12.2026, Hinweis des Bilder-Chats über die Koordination; Migration
  20261214160000_marke_aus_dem_namen.sql): kaufDA-Angebote wie „Bauerngut Rinderfilet“, „Feine Welt Kodiak
  Wildlachs“, „Beste Ernte …“, „Pink Lady Tafeläpfel“ oder „Gourmet Meat Chicken-Nuggets“ hatten keine Marke und
  galten als lose Ware („unbranded“). Ursache: Die Namensbereinigung hielt Marken mit einem Produktwort vorn für
  keine Marke, und „REWE Bio“ wurde zur Marke „Bio“ („Bio Bio Mini Rispentomaten“). Jetzt bleiben Marken aus
  `data/handelsmarken.json` und `data/herstellermarken.json` immer erhalten, „REWE Bio“ bleibt „Rewe Bio“, Aldis
  „bio“ wird „Aldi Bio“, und eine Marke vorn im Namen ergibt nie mehr „unbranded“. 219 gespeicherte Artikel und
  ihre Preise bekamen die Marke nachgetragen. „Heißgetränk“/„Heiße Zitrone“ stehen unter Tee & Kakao statt Obst.
  Dazu: „REWE Feine Welt“/„REWE Beste Wahl“ standen doppelt im Namen („Feine Welt Trüffelbutter Rewe Feine Welt“),
  jetzt „Trüffelbutter Rewe Feine Welt“ (Migration 20261214163000_kettenmarke_doppelt.sql).
- Suche schneller (14.12.2026, Sofort-Auftrag der Koordination; Migration 20261214150000_suche_schneller.sql, um
  10:14 durch einen fremden Push früher als geplant eingespielt, danach geprüft): `catalog_page` baute die ganze
  Katalogsicht (28.000 Artikel mit Bild-Joins) zweimal auf und rechnete „hat Preis“ für jeden Artikel. Jetzt kommen
  die Treffer aus `catalog_articles` + `products`, „hat Preis“ nur für Treffer, die Seite holt ihre Zeilen einzeln
  aus der Sicht; ein Barcode (8–14 Ziffern) sucht über den neuen Index `idx_catalog_articles_gtin`.
  `public_catalog_categories` zählt ohne Bild-Joins. Alte gegen neue Fassung in einer Transaktion: 21 Abfragen
  (Wörter, Barcode, leer, Kategorie, Unterkategorie, only_priced, Seite 2) zeilengleich. Datenbankzeit warm vorher
  0,7–0,9 s, jetzt 0,1–0,5 s; über die Schnittstelle Barcode 0,2–0,3 s, Kategorien 0,18 s, Wortsuche 0,5–0,6 s.
- Daten (14.12.2026, Auftrag der Koordination „Preise und Angebote richtig zuordnen“): kaufDA lieferte von Penny
  nichts (die Adresse heißt `Penny-Markt`) und von Netto fast nichts (Netto schreibt den Grundpreis als
  „(5.52 / kg)“, das lasen wir nicht, also keine Packung). Beides behoben; kaufDA-Netto heißt jetzt wie in der
  Händlertabelle „Netto Marken-Discount“. Open-Prices-Produkte ohne Menge in Open Food Facts bekamen nie einen
  Basic-Typ; `recategorize_products` nimmt dann die Packung vom Katalogartikel. Basics zeigen nur Preise von
  Händlern aus `retailers` (keine Bäckereien, Imbisse, Werksverkäufe) und haben die neue Spalte `chain_name`
  („Netto“ für beide Netto-Firmen); `public_basic_summary` zählt Ketten. Ein Händler hat überall einen Namen
  (Beobachtungen nachgezogen, dm/Rossmann ohne Kennung nachgetragen). Dubletten in der Suche zusammenzuführen
  (`catalog_page`) lief in die Zeitüberschreitung und ist zurückgenommen; die Suche braucht schon ohne das 1–3 s.
  Angebote ohne Markenfeld mit Herstellermarke im Namen („Golden Toast Toastbrot“) sind keine Basics mehr
  (`data/herstellermarken.json`, 831 Marken aus dem Katalog); 17 Handelsmarken ergänzt (Bauern Gut, Culinea, Cien,
  GutBio, tegut …). `catalog_page` hat den Parameter `only_priced` (Standard false). kaufDA zeigt Angebote je
  Standort; der GitHub-Server bekam einen Ort ohne Aldi Süd, daher holt der Job Aldi Süd jetzt mit Standort-Cookie
  (Frankfurt). Spezialsalami (Pistazie, Fuet, Trüffel …) und Raclette-Kartoffeln zählen nicht mehr als Basic.
- Web-App (14.12.2026, Betreiberentscheidung): Artikel ohne Preis erscheinen nirgends mehr in Listen. Der Schalter
  „Auch Artikel ohne Preis“ und der Abschnitt „Im Katalog, noch ohne Preis“ sind weg; der Artikelkatalog zeigt nur
  Artikel mit Preis (genauer Barcode bleibt, um einen Preis zu melden); „Andere Größen“ nur mit Preis. Korb und
  Favoriten behalten eigene Artikel ohne Preis.
- Android (14.12.2026, Entscheidung des Betreibers): Artikel ohne Preis stehen vorerst in keiner Liste mehr: Suche,
  Kategorie-Seiten, „Nur Basics“, „Andere Größen“ und „Zuletzt angesehen“ auf Start lassen sie weg. Korb und Favoriten
  behalten sie, ein Barcode-Scan öffnet die Produktseite weiter. Suche und Kategorie fragen den Katalog mit
  `only_priced` ab, auch beim Blättern; findet die Suche nichts, nennt sie den Weg über den Barcode zu „Preis
  melden“. Die Zuordnung beim Kassenbon sucht weiter im ganzen Katalog. Läuft eine Katalogabfrage in die
  Zeitgrenze der Datenbank (57014), versucht die App sie noch zweimal (wie die Website). Kommt mit 0.0.13.
- Web-App, Karte (14.12.2026, wie Android): Screenreader lasen nur einzelne Filialen und Gruppen als „+4“. Die Karte
  ist für Screenreader und Tastatur ausgeblendet; darunter steht „Nächste Filialen“ mit den zehn nächsten (Kette,
  Anschrift, Entfernung) und „und N weitere im Umkreis“.
- Android (14.12.2026, Rundgang 0.0.11, große Schrift): Die Einkaufsplan-Karte im Korb füllte den ganzen ersten
  Bildschirm. Ab Schrift 1,1 heißt der Knopf kurz „Einkaufen“ (TalkBack liest „Einkaufen bei …“) und steht neben
  „Märkte vergleichen ›“; das spart eine Zeile. Die Schwelle für große Schrift steht jetzt an einer Stelle
  (`lib/font-scale.ts`) und gilt auch für „Angebote“ und das Suchfeld.
- Android (14.12.2026, Rundgang 0.0.11): TalkBack fand auf der Karte keine Filiale, weil MapLibre seine Marker nicht
  an die Bedienungshilfen weitergibt. Die Karte ist jetzt für TalkBack ausgeblendet; mit Screenreader stehen unter
  der Karte die zehn nächsten Filialen mit Anschrift und Entfernung (`lib/screen-reader.ts`). Der Rundgang prüft
  nur noch, dass die Karte nicht mehr als leeres Element im Baum steht.
- Android (13.12.2026, Durchgang): Alle Blätter haben denselben Kopf (`components/sheet-header.tsx`): Titel in
  Fredoka 22 und rechts „Schließen“. Vorher waren Titel 22 oder 24 groß, nur das Filter-Blatt hatte ein X, und
  „Korb teilen“ trug das Emoji des Korbs im Titel.
- Android (13.12.2026, Durchgang): Einstieg und Einführung teilen eine Kopfzeile (`components/skip-header.tsx`);
  „Überspringen“ steht in beiden in gleicher Schrift und an gleicher Stelle.
- Android (13.12.2026, Durchgang): Die Seite „Anmelden“ zeigt den Titel nur im Kopf, ohne zweite Überschrift
  „Anmelden oder registrieren“ (die bleibt bei Kassenbon und Korrektur). In der Tabelle auf „Korblo Plus“ stehen
  Haken und „nicht enthalten“ als gleich große Symbole in beiden Spalten; TalkBack liest jede Zeile als einen Satz.
- Android (13.12.2026, Durchgang): Fehlen Preise, nennt der Einkaufsmodus die Summe wie der Korb „Teilsumme (2 von 4
  Artikeln)“. Im Korb steht die Anzahl nur noch einmal unter der Summe; die Zeile darunter sagt nur, was fehlt
  („Für Milch fehlt ein Preis“ statt „2 von 4 · für Milch fehlt ein Preis“).
- Android (13.12.2026, Durchgang): Entfernungen stehen überall gleich („4 km“, „0,3 km“). Einstieg, Preisvergleich,
  Marktvergleich, Korb und Marktseite formatieren nicht mehr selbst, sondern nutzen `formatKm`; die Marktseite
  zeigte vorher bis zu drei Nachkommastellen.
- Android (13.12.2026, Durchgang, große Schrift): Die Kopfzeile in „Angebote“ steht ab Schrift 1,1 oder auf
  schmalen Geräten geplant in zwei Zeilen: oben Märkte und Filter, darunter Anzahl und Umschalter Kacheln ↔ Liste.
  Kategorienamen in der Suche dürfen drei Zeilen haben („Milch, Molkerei & Eier“), der Platzhalter im Suchfeld
  heißt bei großer Schrift „Produkt oder Marke“.
- Android (13.12.2026, Durchgang): Im dunklen Modus liegen Produktfotos und KI-Bilder auf einer hellen Fläche mit
  der Rundung des Rahmens und feinem Rand, statt als eckige weiße Kästen auf dunklem Grund zu stehen. Ohne Foto
  bleibt die dunkle Schrift-Kachel (`components/product-image.tsx`).
- Android (13.12.2026, Durchgang): Tippflächen auf 48 dp: Namensvorschläge in „Korb bearbeiten“, Chips und
  „Foto entfernen“ in „Korrektur“, „Erkannten Text ansehen“ beim Kassenbon, Plus und Minus im Preisalarm-Blatt,
  die Abgleich-Zeile im Korb und das X der Karte. Alle nutzen `TOUCH` statt fester 44 oder `hitSlop`.
- Android (13.12.2026, Durchgang): Die Produktseite unterscheidet „Keine Verbindung“ (Katalog nicht erreichbar,
  Knopf „Erneut laden“) von „Produkt nicht gefunden.“ (Katalog hat geantwortet). Vorher stand bei beidem derselbe Text.
- Android (13.12.2026, Regel für alle Plattformen): Preisalarm löschen ohne Rückfrage, auf „Mitteilungen“, der
  Alarm-Seite und im Blatt. Danach steht unten 5 Sekunden „Preisalarm gelöscht · Rückgängig“ über allen Seiten
  (`lib/undo.ts`, `components/undo-toast.tsx`). Alarme im Konto löscht der Server erst nach Ablauf, beim nächsten
  Löschen oder wenn die App in den Hintergrund geht; scheitert das, erscheint der Alarm wieder.
- Android (13.12.2026, Durchgang): Suche „Empfohlen“ zeigt zuerst Artikel, die die Sache selbst sind („Milch“,
  „H-Milch“, „Vollmilch“), danach solche mit dem Suchwort nur am Wortanfang („Milchschokolade“, „Milchreis“);
  Artikel mit Preis bleiben vorn. Regel in `docs/APP_ABGLEICH.md` („Suche“, Punkt 4).
- Android (13.12.2026, Durchgang): Der Korb startet bei einer neuen Installation leer, ohne die vier Beispielartikel
  und ohne vorgegebene Favoriten; der leere Korb zeigt Vorschläge. Vorhandene Installationen behalten ihren Korb.
  Store-Bilder und Rundgang legen Butter, Milch, Bananen und Nudeln selbst über die Produktseite in den Korb.
- iPhone (14.12.2026, Build 1.0.1 (5)): Artikel ohne Preis stehen nicht mehr in Suche, Vorschlägen, Kategorien,
  „Andere Größen“ und den Start-Reihen (Betreiberentscheidung); Korb und Favoriten zeigen sie weiter. Die Listen fragen
  `catalog_page` mit `only_priced`. Findet ein Scan nur einen Artikel ohne Preis, öffnet sich seine Produktseite zum
  Preis melden. Bei Zeitüberschreitung der Datenbank (57014) versucht die App es bis zu zweimal neu. Karte mit
  VoiceOver geprüft: Jede Kachel wird vorgelesen, alle Filialen sind erreichbar. Das Nachreichen für die externen
  Tester findet jetzt auch Builds, die die Gruppe nie erreicht haben.
- iPhone (14.12.2026, für Build 1.0.1 (4)): neue Startseite wie Website und Android: „Angebote in deiner Nähe“,
  „Günstig in deiner Nähe“ (Basics nur aus `public_basic_summary`), „Stark reduziert“, die Karten „Hilf mit“ und
  „Märkte in deiner Nähe“, die Reihen „Obst & Gemüse“, „Molkerei“, „Fleisch & Wurst“ und „Getränke“, dann Favoriten
  und „Zuletzt angesehen“, unten eine kurze Zeile zu den Quellen. Es stehen nur Karten, deren Bild geladen ist;
  leere Reihen fallen weg, höchstens 12 Karten je Reihe. Basics mit anderer Packung zeigen „umgerechnet auf 400 g“,
  in „Preise je Markt“ mit Artikel und echter Packung. Kachel wie Android: Packung in eigener Zeile, „+“ neben dem
  Preis, ohne Preis „Noch kein Preis“ mit „Preis melden“. Karte: 44-pt-Tippflächen, „Ganzer Umkreis“, mehr Rand
  beim Vergrößern, „Erneut versuchen“ nach einem Ladefehler.
- iPhone (13.12.2026, kommt mit Build 1.0.1 (3)): Anmelden mit Apple (nativ) und Google (Anmeldefenster des Systems)
  vor „Mit E-Mail fortfahren“, alle Knöpfe heißen „Anmelden“. „Korb leeren“ steht direkt über dem ersten Artikel neben
  der Anzahl, leert ohne Rückfrage und bietet 5 Sekunden „Rückgängig“; „Korb teilen“ steht oben neben „Korb“.
  Preisalarm löschen ebenso ohne Rückfrage mit „Rückgängig“; Alarme im Konto löscht der Server erst nach Ablauf.
  ios-checks: hängende UI-Tests brechen nach 10 Minuten ab, einzelne UI-Tests lassen sich wählen (`ui_tests`).
- Produktbilder (15.12.2026 ~10:15): PC-Lauf regen69 gesichtet (15 alte Basics-Motive mit neuen Seeds). Neu live: Shampoo Kamille und Pommes frites im Beutel (statt Schale) mit fehlerfreiem Etikett. 12 abgelehnt, weil das Modell Wörter falsch schreibt (u. a. „Spünmittel“, „Frisarkäse“, „Mozzellera“, „Hunfutter“, „Tomatenkeccup“); die alten Bilder bleiben. Minutensteaks warten auf den Vergleich mit regen71.
- Produktbilder (15.12.2026 ~09:43): zwei weitere OFF-Fotos aus dem Namensabgleich freigegeben: Rewe Feine Welt Pistazien-Eiscreme 480 ml (geprüfte Packung, OFF nennt 340 g / 480 ml) und Milch-Schnitte 7 × 28 g.
- Produktbilder (15.12.2026 ~09:42): Freitext-Abgleich auch für Markenartikel ohne Barcode, die noch an alten neutralen Bildern hingen: 6 echte OFF-Fotos verknüpft (Rotwild Dornfelder, Lavazza Crema e Gusto Classico, Fairglobe Fairer Bio Kaffee 2 × 250 g, Sondey Schoko-Waffelröllchen, Sondey Jaffa Cake als Sorte Orange, Deutsches Weintor Grauer Burgunder). Abgelehnt: Belbake Pudding (Foto zeigt einen Beutel statt der Packung), Metzgerfrisch-Hack und Dulano (andere Produkte), Manuka-Honig (Größe nicht prüfbar).
- Produktbilder (15.12.2026 ~09:40): 14 Markenartikel mit eigenem Barcode zeigten nur die Schrift-Kachel, weil sie noch an alten neutralen Bildern hingen (die bei Marken nicht mehr greifen) und der Freitext-Abgleich verknüpfte Artikel übersprang. Ihre eigenen OFF-Fotos sind jetzt nach Sichtprüfung freigegeben (u. a. Ehrmann Almighurt, Choceur Korn & Schoko, Tante Fanny Blätterteig, Kinder Schokolade Sparpreis, dmBio Apfel-Crunchies, Rewe Beste Wahl Nelken). Abgelehnt: 9 Fotos mit anderer Größe oder Sorte (enerBiO Kimchi 270 g statt 240 g, Arla Skyr 450 g, Fruchtschnitte Banane statt Cranberry), Preis- oder Rabattetikett, Regalfoto, kaputtem Bild oder ohne Packung.
- Produktbilder (15.12.2026 ~09:40): Freitext-Abgleich erkennt Mehrfachpackungen mit gleicher Gesamtmenge (2 × 250 g = 500 g); drei echte OFF-Fotos freigegeben (Biscotto Florenz, NaturGut Bio-Landbrötchen, Golden Seafood Lachsfilet-Portionen).
- Produktbilder (15.12.2026 ~09:35): Freitext-Abgleich auf die über Nacht neuen Angebote: 11 von 12 Kandidaten nach Sichtprüfung freigegeben (Alpro-Drinks, Oatly Barista, Gilli Panettone 500 g und 1 kg, Landfreude Kloßteig); ein Fehltreffer (Kaffee statt Panettone) abgelehnt.
- Produktbilder (15.12.2026 ~09:30): Publish verwarf 9 geprüfte Markenfotos mit „Packung passt nicht“, weil Open Food Facts keine brauchbare Menge nennt („1pcs“, „1 Tüte“, leer). Verknüpfungen können jetzt die in der Sichtprüfung festgestellte Packung tragen ("packung_geprueft", Größe auf dem Foto gelesen oder einzige Packung); sie geht der OFF-Menge vor, nicht dem Katalog (publish_packshots.py, 2 neue Tests). Betrifft Carpaccio Deluxe, Gutfried Hähnchenbrust, Bockwürste Gut Drei Eichen, Hohes C C-irup, Maggi Zwiebelsuppe, Garnelenring Best Moments, Nescafé Cappuccino, Costa Ofen-Fisch und Herzberger Bio-Brötchen.
- Produktbilder (15.12.2026 ~09:40): drei weitere Kastenbilder aus echten OFF-Fotos (weitere Fotos desselben Produkts über die Produkt-API): Störtebeker Pilsener-Bier 20 × 0,5 l, Lübzer Pils Premium 20 × 0,5 l und Gerolsteiner Sprudel 12 × 1 l in Glas. Gerolsteiner war bisher mit einer GTIN anderer Größe verknüpft, die nie griff.
- Produktbilder (15.12.2026 ~09:45): PC-Läufe regen65–68 gesichtet (Prüfer plus eigene Lupenprüfung). Neu live sind Suppenhuhn und Hirschsteak (fehlten ganz; regen68 nach neu geschriebenen Motiven) sowie als Austausch Rindercarpaccio (hauchdünn) und Hähnchenflügel (eckige Schale statt Teller) aus regen65. Aus regen67 kommen Katzenstreu, Haushaltsrolle, Mehrkorntoast, Zahncreme, Thunfisch und Mineralwasser in Verkaufsverpackung mit Etikett. Abgelehnt wurden 9 Thekenmotive (gleicher Mangel wie vorher) und 5 Basics mit Schreibfehlern, die der Prüfer übersehen hatte („Sonnenblunenöl“, „Orangsnaft“, „Toillettenpapier“, „Millileter“, „Vollkormbrot“). Neue Kastenbilder aus echten OFF-Fotos: Paulaner Hefe-Weißbier 6 × 0,33 l, Schweppes 6 × 1 l und Evian 6 × 1,5 l (echtes 6er-Pack). regen69 rechnet die 15 abgelehnten Motive mit neuen Seeds.
- Produktbilder (14.12.2026 ~22:35, strenge Sichtprüfung): Honig (fester Cremehonig, regen61) und Hähnchen-Raclette (dünne Scheiben, regen62) live. Abgelehnt: Sonnenblumenöl und Orangensaft (Schreibfehler, vom Prüfer übersehen), Frischkäse, Suppenhuhn (verzerrt), Hirschsteak.
- Produktbilder (14.12.2026 ~22:20, Freitext-Abgleich Markenartikel): Die OFF-Suche ist für anonyme Abfragen gesperrt; der Abgleich läuft jetzt über den offiziellen OFF-Datenexport (nur deutsche Produkte mit Foto, als Strom gelesen). Treffer nur bei gleicher Marke, passenden Produktwörtern und gleicher Menge (±2 %). Erste Stichprobe: 21 von 48 Fotos streng geprüft und freigegeben (18 Angebote verknüpft, 3 Artikel mit eigenem Barcode); danach 24 von 60 und 47 von 98 weiteren. Dazu 10 aus dem zweit- oder drittbesten Treffer. Dazu 11, bei denen OFF keine Menge kennt, die Größe aber auf dem Foto passt. Dazu 1 aus einem lockereren Wortabgleich (Jacobs Lungo 8). Dazu Zott Sahnejoghurt (Deckelfoto). Zusammen 115 Markenartikel mit echtem Foto; die KI-Retusche (marken9) brachte wie früher 0 von 3; abgelehnt wurden andere Sorte oder Marke, sichtbar andere Größe, Ausschnitte, Mehrfachpacks, Regalfotos und Platzhalterbilder.
- Produktbilder (14.12.2026 ~22:10, strenge Sichtprüfung): Aus regen57 sind Tellerlinsen (flach) und Mayonnaise (stehende Flasche) live. Die übrigen 9 Teller-Basics hatten in allen 4 Fassungen Schreibfehler im Etikett. Neue Reihenfolge auf dem PC (Betreiber 22:05): erst fehlende Bilder, Austausch zuletzt mit 2 Fassungen.
- Produktbilder (14.12.2026 ~19:59, Rendern wieder an, strenge Sichtprüfung): Aus regen52–55 sind 9 Bilder freigegeben.
  Thekenware ohne Marke: Merguez, Raclette-Platte vom Rind, Raclette-Kartoffeln im Netz. Basics der Teller-Liste jetzt in
  Verkaufsverpackung mit Etikett: Langkornreis 1 kg, Katzenfutter 400 g, Fischstäbchen 450 g, Senf mittelscharf 250 ml,
  Zucker 1 kg, Gouda in Scheiben 400 g (Teller-Liste 18 → 12). Abgelehnt: Tippfehler auf dem Etikett (Ketchup,
  Pommes „frtes“, Müsli, Spülmaschinentabs, Hundefutter, Hackfleisch, Mozzarella, Käse am Stück, Sahne-Deckel),
  Tellerlinsen (rund statt flach), Mayonnaise, Suppenhuhn (verzerrt), Hähnchen-Raclette (ganze Filets statt
  Scheiben), Hirschsteak (fettes Schwein statt Wild). Sie kommen als nächste Läufe auf den PC.
- Produktbilder (14.12.2026 ~20:55, strenge Sichtprüfung): Aus regen56 sind 7 Basics neu in Verkaufsverpackung mit Etikett live: Apfelsaft, gehackte Tomaten, Möhren im 1-kg-Beutel, Weizenmehl, Kochschinken, Margarine, Haferflocken. Abgelehnt: Frischkäse, Orangensaft und Sonnenblumenöl (Schreibfehler im Namen), Honig (Etikett „cremig“, Inhalt flüssig). Der Salat ist unverändert (gleiches Bild wie obst15). Die Abgelehnten kommen als nächster Lauf auf den PC.
- Produktbilder (14.12.2026 ~13:47): Lauf regen51 (PC): Hirschsteak abgelehnt, das Bild zeigt Leber statt Steaks. Das
  Motiv beschreibt jetzt Steaks mit sichtbarer Faser und ohne Vergleich mit Leber; neuer Lauf regen54 nach regen53.
- Produktbilder (14.12.2026 ~13:47): Lauf regen50 (PC): Rinderrouladen freigegeben (drei dünne rohe Scheiben in der Schale,
  stärker marmoriert als Oberschale, Vermerk zum Nachbessern). Pilot für die Basics der Teller-Liste (Ketchup, Reis,
  Katzenfutter in Verkaufsverpackung mit Etikett) läuft als regen53 nach regen52.
- Produktbilder (14.12.2026 ~13:45): Wochenangebote mit OFF-Foto in gleicher Größe: Best Moments Mini-Cherry-Rispentomaten
  200 g, Wiltmann Bio-Fleischkäse 80 g und Wiltmann Pfeffer-Salami 80 g (Foto der Bio-Sorte) sind freigegeben. Abgelehnt:
  Merci Petits (Foto zeigt 100 g statt 125 g), Viña Albali (nur Etikett), Kuchenzauber Muffins (360 g statt 350 g),
  Whiskas (nicht in Open Food Facts). Die Bilder erscheinen nach dem nächsten OFF-Abgleich.
- Produktbilder (14.12.2026 ~13:42): Zwei weitere Kastenbilder aus echten Flaschenfotos (Lauf kasten5): Gerolsteiner
  6 × 1,5 l (Foto der Sorte Medium, das Angebot nennt keine Sorte) und Gösser NaturRadler 20 × 0,5 l. Für Jever 20 × 0,5 l,
  Hasseröder, Holsten, Budvar, Paulaner 6 × 0,33 l und Krombacher 6 × 0,33 l hat OFF auch unter anderen Barcodes kein
  Foto der ganzen Flasche; sie behalten die Schrift-Kachel.
- Produktbilder (14.12.2026 ~13:40): Acht neue Kastenbilder aus dem echten OFF-Foto der Einzelflasche (Lauf kasten4, kein
  KI-Bild), für neun Wochenangebote: Bad Liebenwerda Medium 12 × 1 l, Corona Extra 12 × 0,355 l, Gerolsteiner 12 × 1 l
  (zwei Angebote), Jever 24 × 0,33 l, Krombacher Pils 20 × 0,5 l, Radeberger, Spaten Münchner Hell und Wernesgrüner mit
  20 × 0,5 l. Verworfen: Krombacher 6 × 0,33 l (Flaschenhals fehlt im Foto). Nicht möglich, weil OFF nur Etiketten,
  Dosen oder die alkoholfreie Sorte zeigt: Jever 20 × 0,5 l, Hasseröder, Holsten, Budvar und Paulaner 6 × 0,33 l.
- Produktbilder (14.12.2026 ~13:36): Fünf neue Motive für Thekenware ohne Marke: Suppenhuhn, Merguez, Raclette-Platte
  vom Rind, Hähnchen-Raclette und Raclette-Kartoffeln im Netz (1,5 kg). Sie sind mit den Angeboten verknüpft und
  erscheinen nach der Freigabe. Der PC rechnet sie als regen52 nach regen51.
- Produktbilder (14.12.2026 ~13:35): Lauf regen49 (PC): Chicken Wings und Entenbrustfilet freigegeben, beide mit Vermerk
  zum Nachbessern (Wings in runder Schale, steht jetzt auch auf der Teller-Liste; Entenbrust mit unnatürlicher Form).
  Die drei Thekenangebote ohne Marke zeigen sie jetzt. Die 587 fehlenden Wochenangebote sind für die Koordination
  aufgeschlüsselt: 18 Kästen mit Foto der Einzelflasche (werden Kastenbilder), 9 lose Ware oder Frischfleisch, 18 nur
  in anderer Größe bei OFF (bleiben ohne Foto, Größe muss passen), 535 ohne passendes Foto.
- Produktbilder (14.12.2026 ~13:22): Lauf regen48 (PC): Carpaccio freigegeben (dünne Rindfleischscheiben aufgefächert in
  klarer Schale; zum Nachbessern, nicht ganz hauchdünn), Thekenangebot „Carpaccio“ zeigt es jetzt.
- Produktbilder (14.12.2026 ~13:14): Lauf regen47 (PC): Hirschsteak abgelehnt (Prüfer und Sichtprüfung: rosa wie Schwein,
  weiße Sehnen). Motiv ohne „venison“ mit der Farbe roher Leber beschrieben, Lauf regen51.
- Produktbilder (14.12.2026 ~13:07): Lauf regen46 (PC): Rouladen wieder gerollt, Saftbraten wieder mit Knochen, Zander
  wieder als ganzer Fisch mit Kopf – alle abgelehnt. Zanderfilet zeigt jetzt das freigegebene Weißfischfilet, Saftbraten vom
  Jungbullen das Rinderstück „Brust vom Jungbullen“; Rouladen ohne das Wort „roulade“ neu beschrieben (flache Scheiben),
  Lauf regen50.
- Produktbilder (14.12.2026 ~12:59): Liste „teller“ in data/nachbessern.json: 17 Basics-Bilder zeigen Teller, Schüssel
  oder Brett statt schlichter Verkaufsverpackung (14 ohne Packung, 3 mit Schälchen neben der Packung); später neu rechnen.
  Alle 348 neutralen Motive sind verpackt (Sichtprüfung).
- Produktbilder (14.12.2026 ~12:57): Feld „loose“ (lose Ware ohne Verpackung, Bild füllt die Fläche; start_page zeigt
  sie als produce): publish_packshots.py schreibt es nach neutral_packshots und basic_images (Standard false). Gesetzt für
  4 neutrale Motive (Bananen, Paprika, Granatäpfel, Rispentomaten) und 10 Basics (Bananen, Paprika, Brokkoli, Möhren,
  Gurke, Trauben, Orangen, Kopfsalat, Vollkornbrot, Toastscheibe). Ware in Beutel, Netz oder Schale bleibt Packung.
- Produktbilder (14.12.2026 ~12:50): Lauf regen45 (PC) geprüft: Romatomaten und Mais-Hähnchen freigegeben und verknüpft
  (beide zum Nachbessern). Chicken Wings (gerippte, federartige Teile) und Entenbrust (helles Fleisch wie Schwein)
  abgelehnt; Motive neu geschrieben (Wings als Drumettes und Mittelstücke, Ente mit Rautenschnitt in der Haut), Lauf regen49.
- Produktbilder (14.12.2026 ~12:46): Packungsprüfung der Verknüpfungen (publish_packshots.off_package) liest jetzt
  „166,5 g (9 x 18,5 g)“ und „465 ml/415 g“ richtig; vorher schnitt das Dezimalkomma die Menge ab und der Schrägstrich
  war unbekannt. Dadurch bekommen Korn & Schoko (Choceur) und Ben & Jerry's Cookie ihr geprüftes Foto.
- Produktbilder (14.12.2026 ~12:39): Automatische OFF-Suche über die 47 neuen Angebote ohne Bild: Rewe Feine Welt
  Schoko-Himbeeren 150 g verknüpft; drei Treffer abgelehnt (andere Sorte oder Größe).
- Produktbilder (14.12.2026 ~12:36): Neue Angebote der letzten Stunde: OFF-Fotos mit eigenem Barcode für Raffaello 260 g,
  Rewe Feine Welt Trüffelbutter und Prosciutto crudo sowie Edeka-Bio-Zitronen freigegeben; Toffifee, Pepsi 1,25 l und Golden
  Toast an die gleichen Katalogartikel mit Bild gehängt. Meggle „Feine Butter“ abgelehnt (Foto zeigt Streichzart).
- Produktbilder (14.12.2026 ~12:28): Lauf regen44 (PC) geprüft: Lachsfilet freigegeben (zum Nachbessern: Naht in der
  Mitte), zeigt sich nur bei Angeboten ohne Marke. Carpaccio abgelehnt (dicke Scheiben mit Rand); Motiv geschärft, neuer
  Lauf regen48, Thekenangebot „Carpaccio“ schon verknüpft.
- Produktbilder (14.12.2026 ~12:15): Lauf regen43 (PC) geprüft: geräucherte Lachsforelle (ganz) und Hähnchengeschnetzeltes
  Madras freigegeben (Madras zum Nachbessern: breite Filets statt Streifen). Hirschsteak abgelehnt (blauschwarze Flecken an
  den Seiten); Motiv geschärft, neuer Lauf regen47.
- Produktbilder (14.12.2026 ~12:00): Katalog-Test „photo without review“ an die heutige Bildherkunft angepasst: Alle
  896 Fotos waren geprüft. 890 zeigen unsere Kopie des geprüften OFF-Fotos (Spiegel seit 13.12.), 6 sind Kastenbilder aus
  der echten Einzelflasche. Beides zählt jetzt als geprüft; kein Foto entfernt.
- Produktbilder (14.12.2026 ~00:25): Der PC rendert wieder, weil der Betreiber die Pause aufgehoben hat. Es läuft
  marken7, die KI-Retusche für die 36 Markenartikel, die noch ohne Bild sind (vorher marken6 mit 65). Die Obst-Läufe
  obst12–14 bringen keinen Tausch: Der Kopfsalat sah aus wie Chinakohl, die Erdbeeren standen wie Eier auf der
  Spitze, und Äpfel, Birnen, Zitronen, Zwiebeln und Tomaten waren nicht besser als die Bilder, die live sind. Der
  Motivtext für Kopfsalat verlangt jetzt runde Blätter in weichen Lagen, von oben gesehen (Lauf obst15 nach
  marken7). Stand: 828 von 912 Artikeln mit Preis haben ein Bild.
- Produktbilder (14.12.2026 ~11:58): Lauf regen42 (PC) geprüft: Brust vom Jungbullen und Rehkeule freigegeben und mit
  den Thekenangeboten verknüpft. Rinderrouladen (gerollt statt flach), Saftbraten (ausgefranste Enden) und Zanderfilet
  (ganze Fische mit Kopf) abgelehnt; Motive geschärft, neuer Lauf regen46.
- Produktbilder (14.12.2026 ~11:43): Freitext-Suche bei Open Food Facts: Lipton Ice Tea 0,33 l (ohne Sorte) mit der
  deutschen Dose Pfirsich und „Volvic Tee oder Touch“ 1,5 l mit Volvic Tee Pfirsich verknüpft. Abgelehnt: Nescafé
  Cappuccino (französische Packung, 140 g statt 125 g), Loacker Maxi (200 g statt 170 g), Doritos (150 g statt 132 g).
- Produktbilder (14.12.2026 ~11:41): Angebote mit Marke nur im Namen (Feld „Marke“ leer) gezielt bei Open Food
  Facts gesucht: Raffaello 260 g und Toffifee 400 g (48 Stück) mit echtem Foto verknüpft. Orangina abgelehnt (dunkles
  Foto, Sonderetikett).
- Produktbilder (14.12.2026 ~11:38): Für die 23 noch fehlenden Markenartikel mit Barcode alle anderen bei Open Food
  Facts hochgeladenen Fotos derselben GTIN geprüft. 12 passen und sind als Original-Upload freigegeben, darunter
  Lindt Pralinés, Kölln Haferfleks, Maggi Terrine, Capri-Sun, Hofmaier-Schinken, Biscoteria-Milchbrötchen, Sondey
  Cookies und San-Fabio-Spaghetti. Abgelehnt: falsche Größe (Arla Skyr 450 g), andere Sorte, andere Marke auf der
  Packung, nur Rückseite.
- Produktbilder (14.12.2026 ~11:31): Lauf regen41 (PC) geprüft: sechs neue neutrale Bilder für Ware ohne Marke:
  Rucola in der Schale, Granatäpfel, Litschi (2 Angebote), Schweinefilet, Putenhackfleisch, junge Ente. Abgelehnt:
  Romatomaten (rund statt länglich), Chicken Wings (schuppige Haut), Entenbrust (sah aus wie Hähnchenbrust),
  Maishähnchen (Haut wie Maiskolben); Motivtexte geschärft (Lauf regen45).
- Produktbilder (14.12.2026 ~11:18): Automatische OFF-Suche, Teil 3 (fertig, 550 Angebote durchsucht): 22 weitere
  Angebote mit geprüftem OFF-Foto, u. a. Moser Bauernschinken, San Fabio Fusilli, Valensina Sport+, Ferdi Fuchs
  Mini Würstchen XXL, Ileburger Brause Himbeer, Lindt Pralinés Classic, Mago Schinkenknacker, Clarkys
  Studentenfutter, Schwarmstedter Rösti-Sterne, Rama mit Butter, Aoste Stickado, Meica Wiener, Volvic Naturelle;
  ohne Sortenangabe u. a. Coppenrath & Wiese Feinste Sahne, Ben & Jerry's, Gerolsteiner 1,5 l, Heinz Ketchup,
  Vivil, Ben's Original Kochbeutel. Abgelehnt: Paulaner Weißbier (Einzelflasche statt 6er), Volvic Tee (Kiste statt
  Flasche), Galbani (Selezione statt Classic), Wiltmann Fleischkäse (auf dem Teller). Crunchips: neues OFF-Foto
  geprüft. Stand 11:16: 1044 von 1736 Artikeln mit Preis haben ein Bild.
- Produktbilder (14.12.2026 ~11:07): Automatische OFF-Suche, Teil 2: 19 Angebote zeigen ein geprüftes OFF-Foto,
  u. a. Alnatura Kaffeesahne, Tante Fanny Butter-Blätterteig, Kaba, Dreistern Gulasch, Saupiquet Thunfisch Naturel,
  Teeling Small Batch, San Fabio Penne, Jacobs Krönung (2 Angebote), Meßmer Earl Grey, Antinori Santa Cristina; ohne
  Sortenangabe u. a. Meggle Baguette, Fage Total, Pfanner Zero Sirup, Bree alkoholfrei, Hofmaier Salami, Rama
  Cremefine, Genusswelt Baguettes. Abgelehnt: Merci Petits (Foto zeigt andere Packungsgröße), Saupiquet Mexicana
  (Doppelpack), Bautz'ner Senf (Becher nicht erkennbar), Best Moments Tomaten (zu dunkel).
- Produktbilder (14.12.2026 ~10:54): Automatische OFF-Suche (Marke + Produktwort, Packung ±15 %) für
  Markenangebote ohne Barcode, erster Teil geprüft: Emmi Caffè Latte Matcha, Kornmühle Kaiserbrötchen, Werder Ketchup,
  K-Purland und Gut Ponholz Rinderhack, Senseo Classic, Alakrana Thunfisch-Steak, Hagen XXL Jägerschnitzel; ohne
  Sortenangabe: Actimel 12er, Best Moments Schinken, Lorenz Crunchips. Abgelehnt: Milram (vegane statt Käse-Sorte),
  Kuchenzauber-Muffins (andere Marke auf dem Foto), Ostmann (anderes Produkt). Stand 10:53: 1015 von 1736 Artikeln
  mit Preis haben ein Bild.
- Produktbilder (14.12.2026 ~10:52): Drei freigegebene OFF-Fotos hatten bei Open Food Facts inzwischen ein neues
  Bild (Bürger Weißwurst-Maultaschen, Choco Fun Biscuit & Caramel, All Seasons Himbeeren); die neuen Fotos sind
  geprüft und freigegeben.
- Produktbilder (14.12.2026 ~10:47): Neun Artikel mit Barcode zeigen jetzt ihr OFF-Foto (gelockerte Prüfung):
  Paulaner Münchner Hell alkoholfrei, Penny Ready Knöpfle, Farci Nocciola, Coca-Cola Zero 1,25 l, Rewe Aqua Still
  9 × 0,5 l, Pepsi 1,25 l, 8Panda Tikka Masala, Landfreude Eier 10 Stück, Zott Protein Mousse. Abgelehnt: Arla Skyr
  (Foto zeigt 450 g statt 500 g), Conditess Rührkuchen (Foto zeigt Marmorkuchen), Eat Happy Algensalat (nur Inhalt,
  keine Packung), Sondey Cookies (Foto zeigt eine andere Marke).
- Produktbilder (14.12.2026 ~10:46): Cucina Prosciutto Cotto XXL 240 g (Aldi-Angebot ohne Barcode) zeigt das
  geprüfte OFF-Foto desselben Produkts.
- Produktbilder (14.12.2026 ~10:44): Markenregel nachgezogen: 18 ältere Verknüpfungen von Markenartikeln mit noch
  nicht freigegebenen neutralen Motiven entfernt (u. a. Coca-Cola, Paulaner, Zott, Arla, Bauli, Landfreude-Eier),
  damit sie nie ein neutrales Bild bekommen. Hühnerfrikassee 550 g (ohne Marke) nutzt das vorhandene neutrale Glas,
  Rügenwalder „Vegane Pfannen-Vielfalt“ das Foto vom veganen Mühlen-Geschnetzelten 180 g. Motivtexte für Lachsfilet
  und Rindercarpaccio neu (Lauf regen44).
- Produktbilder (14.12.2026 ~10:43): Sechs weitere Wochenangebote ohne Barcode zeigen ein geprüftes OFF-Foto
  derselben Marke und Packung: Meine Metzgerei Hähnchenschenkel 2 kg, Farmer Naturals Studentenfutter 500 g, Barissimo
  Gold 200 g; ohne Sortenangabe im Angebot: Almare Thunfisch 185 g, Choceur Korn & Schoko, Volvic 1,5 l.
- Produktbilder (14.12.2026 ~10:40): Lauf regen40 (PC) geprüft: sieben neue neutrale Bilder für Frischware ohne
  Marke, jeweils in schlichter Schale bzw. auf Metzgerpapier: ganze Lachsforelle, Hähnchen-Minutenschnitzel, Fondue
  vom Rind und vom Schwein, gefüllter Putenrollbraten, Kaninchen-Rollbraten, Gänsebrust. Hirschsteak (sah aus wie
  Schwein) und Hähnchengeschnetzeltes Madras (unnatürliche Enden) abgelehnt; Motivtexte geschärft, dazu neu die
  ganze geräucherte Lachsforelle (Lauf regen43).
- Produktbilder (14.12.2026 ~10:38): Neue Aldi-Süd-Angebote: sechs geprüfte OFF-Fotos (Nur Nur Natur Bio-Dinkel-
  Spaghetti und Bio-Tomatensauce, Milsani Crème à la Cuisine, Gut Drei Eichen Lachsschinken, Cucina Tagliatelle al
  Bronzo, All Seasons Himbeeren TK). Angebote ohne Barcode zeigen das Foto desselben Produkts (Pasta al Bronzo und
  „Freixenet Mederano de oder Mia“ als Sorte). Lose Ware ohne Marke (Orangen, Speisezwiebeln, Kartoffeln 1,5 kg,
  Datteltomaten) nutzt die vorhandenen neutralen Bilder. Stand 10:35: 978 von 1736 Artikeln mit Preis haben ein Bild.
- Produktbilder (14.12.2026 ~10:16): Acht weitere Wochenangebote ohne Barcode und ohne Sortenangabe zeigen das Bild
  eines Katalogartikels derselben Marke und Packung: Melitta Kaffee 500 g, iglo Schlemmerfilet, True Fruits
  Smoothie, Landliebe Joghurt, Bauer Fruchtjoghurt, Nestlé Choco Crossies, Booster Energy und Freixenet Mederaño.
- Vorfall (14.12.2026 ~10:14, Bilder-Chat): Mein Push-Skript hat die Diagnose-Commits d7d3e7d und 2f76d24
  eines anderen Chats (Branch diag/search-plans-1214, „nur Branch“) auf main geschoben, weil der gemeinsame
  Arbeitsordner in dem Moment auf diesem Branch stand. Dadurch hat db-migrate die Migration
  20261214150000_suche_schneller.sql in die Produktion eingespielt. Die Suche läuft (Kurztest 10:16 ohne Fehler).
  Der Daten-Chat hat entschieden: Die Migration bleibt (21 Vergleichsabfragen liefern dieselben Zeilen, die
  Zeitüberschreitungen sind weg), die Diagnose-Dateien sind mit 3320a26 wieder von main entfernt. Das Skript pusht
  jetzt nur noch vom Branch main und nur main.
- Produktbilder (14.12.2026 ~10:13): Der Daten-Chat hat weitere Wochenangebote zugeordnet (jetzt 1679 Artikel mit
  Preis, 960 mit Bild). Zehn neue Angebote ohne Marke zeigen vorhandene neutrale Bilder: Spitzpaprika, Erdbeeren,
  Minipflaumentomaten, Paprika-Mix (Basics-Bild aus obst1), helle Trauben, zweimal Orangen im Netz, Zwiebeln,
  Speisekartoffeln im Sack und Heidelbeeren. Neue Motive für Theken-Fleisch und -Fisch ohne Marke (Rinderrouladen,
  Brust und Saftbraten vom Jungbullen, Rehkeule, Zanderfilet) rechnet der PC als regen42 nach regen41.
- Produktbilder (14.12.2026 ~10:11): 13 heute freigegebene OFF-Fotos erschienen nicht, weil die Suche eine andere
  Foto-URL liefert als der OFF-Agent (andere Sprache der Vorderseite, bei 8-stelligen Barcodes ein anderer Ordner).
  Die Fotos, die der Agent liefert, habe ich angesehen (gleiches Produkt, passende Packung) und ihre URL
  freigegeben, z. B. Krombacher Pils, Volvic, Pom-Bär, Krüger Chai Latte, Meggle Kräuterbutter, iglo Schlemmerfilet.
  Fa Duschgel ist wieder entfernt: Open Food Facts führt es als Kosmetik, der Agent für Lebensmittel lädt es nicht.
- Produktbilder (14.12.2026 ~09:59): Interne Zuordnung (int11): Sieben Angebote ohne Barcode zeigen das Bild eines
  Katalogartikels derselben Marke und Packung: Milbona Joghurt mild, Dr. Oetker Crème fraîche, Hanuta, Merci
  (Finest Selection 250 g), Bellarom Gold, dazu ohne Sortenangabe Bree (Chardonnay) und das Sammelangebot
  Coca-Cola/Fanta/Sprite/Mezzo Mix 1,25 l (Coca-Cola). Nicht verknüpft, weil die Sorte abweicht: Coca-Cola Zero,
  Jacobs Krönung (nur entkoffeiniert), Zott Protein Mousse (nur Vanille), Albi, Frija, Edle Tropfen Gold-Edition.
- Produktbilder (14.12.2026 ~09:56): Mövenpick Pudding Schweizer Schokolade 150 g und Freixenet Mederaño 0,75 l
  (Foto: Tinto; das Angebot nennt keine Sorte) zeigen ein OFF-Foto. Verworfen: Fage Total (nur Deckel oder
  Etikett), Milram Buttermilch Minz-Kühl (keine Fruchtbuttermilch), Wiltmann Bio-Pfeffersalami (Angebot ist nicht
  Bio), K-Classic Kartoffelpüree (Packungsgröße in OFF fehlt).
- Produktbilder (14.12.2026 ~09:55): Sechs Markenangebote ohne Sortenangabe zeigen ein geprüftes OFF-Foto derselben
  Marke in derselben Packungsgröße: Milka Tafelschokolade 90 g (Alpenmilch), Milka Schokolade 100 g (Luflée), Hohes C
  Saft 1 l (leichte Orange), Melitta Filterkaffee 500 g (Auslese), dazu Tulip Bacon 125 g und iglo Schlemmerfilet
  Classic (Bordelaise). Verworfen: Frosta (Packung nennt die andere Produktlinie), Gerolsteiner 1,5 l (nur Etikett).
- Produktbilder (14.12.2026 ~09:53): marken8 (17 Markenartikel, KI-Nachbau aus OFF-Fotos) ist fertig, kein Bild
  besteht die Sichtprüfung: Dose statt Flasche (Pepsi, Paulaner), Flasche ohne Verschluss (Coca-Cola Zero), Kiste statt
  Eierkarton, Karton statt Flasche (dm Sauerkrautsaft), gespiegelte oder verstümmelte Schrift (Bauli, dm Apfelcrunchies,
  Sencha, ja! Pommes, 8 Panda), falsche Sorte (Conditess Marmor- statt Stracciatellakuchen, Nüsse statt Haferbrot),
  100 g statt 4 × 100 g (Kinder Schokolade). Diese Artikel bleiben Schrift-Kachel; weitere KI-Nachbauten für Marken
  starte ich nicht, der PC rechnet Frischware-Motive. Auf Kaggle warteten die neuen Motive seit 40 Minuten in der
  Warteschlange; der Lauf ist gelöscht und rechnet als regen41 auf dem PC nach regen40 (ohne Ciabatta: Brot ist
  verpackte Ware).
- Produktbilder (14.12.2026 ~09:51): Zwei alte Lidl-Artikel zeigen ein OFF-Foto derselben Marke statt eines
  neutralen Bildes, das wegen der Marke nicht erscheinen durfte: Snack Day Geriffelte Chips (Western Style 200 g) und
  Milbona Gouda (Old Holland 250 g); das Angebot nennt keine Sorte.
- Produktbilder (14.12.2026 ~09:50): Acht Artikel mit eigenem Barcode zeigen jetzt ihr OFF-Foto: Mon Chéri,
  K-Bio Dinkelmehl, Kaufland TafelBirne, Stardrink Frucht-G'spritzter, K-Classic Minigurken, Harzer Käse, Gutes Land
  Obstighurt Mango und Meggle (hochgeladenes Foto, weil OFF keine Vorderseite gewählt hat). Verworfen: Emmentaler
  (Preisetikett), Stockschwämmchen und Skyr (nur Etikett-Ausschnitt), Algensalat (ohne Packung), Sondey-Cookies
  (Foto zeigt Tower Gate), Edeka-Orangensaft (Nektar, fast leer), Rewe-Bio-Fruchtschnitte (andere Sorte), Eier (Anzahl
  nicht erkennbar), Kimchi enerBiO (270 g statt 240 g).
- Produktbilder (14.12.2026 ~09:46): Vier weitere OFF-Fotos aus der Markenliste der OFF-API: Coppenrath & Wiese
  Bunte Sahneplatte Auslese, Fa Duschgel, Eszet Schnitten und Barilla Collezione (bei den letzten drei nennt das
  Angebot keine Sorte). Verworfen: Batiste (vier Dosen statt einer), Corona Extra (Sechserpack statt zwölf
  Flaschen). Lidls Deluxe-Artikel (21 ohne Bild) stehen kaum in Open Food Facts und bleiben vorerst Schrift-Kachel.
- Produktbilder (14.12.2026 ~09:44): Kastenbild Berliner Kindl Jubiläums Pilsener 20 × 0,5 l aus dem echten
  OFF-Foto von Flasche und Kasten (Lauf kasten3, kein KI-Bild), für beide Angebote. Golden Toast Toastbrot zeigt das
  OFF-Foto vom Buttertoast 500 g. Verworfen: Toffifee (schräg in der Hand), Orangina (leere Flasche), Bayreuther
  und Grüner (Flasche abgeschnitten), Gerolsteiner-Kasten (Vorlage zu klein).
- Produktbilder (14.12.2026 ~09:40): Himbeeren, Erdbeeren und Bananen ohne Marke zeigen jetzt die freigegebenen
  neutralen Bilder (Bananen aus dem Basics-Bild von obst2). Für Frischfleisch und Fisch ohne Marke, das noch ohne
  Bild ist, gibt es neue Motive: ganze Lachsforelle, Hähnchen-Minutenschnitzel, Fondue vom Rind und vom Schwein,
  gefüllter Putenrollbraten, Kaninchen-Rollbraten und Gänsebrust. Hirschsteak und Hähnchengeschnetzeltes Madras
  sind neu beschrieben. Der PC rechnet sie als regen40 direkt nach marken8. Bilder gibt es nur noch für Artikel
  mit Preis (Betreiberentscheidung 14.12.2026).
- Produktbilder (14.12.2026 ~09:40): Dritter Suchlauf in Open Food Facts für Markenangebote der Woche, diesmal
  mit der Marke in der Schreibweise von OFF (die Markensuche unterscheidet Groß- und Kleinschreibung). Von 25 Fotos
  habe ich 17 freigegeben, z. B. Schwartau Samt Himbeere, Krombacher Pils 0,5 l, iglo Chicken Stripes, Kölln
  Haferfleks, Erasco Linsen-Eintopf, Weihenstephan Frische Milch, Abraham Serrano Reserva, Melitta Auslese.
  Abgelehnt: Tante Fanny (Foto zeigt nicht den Butter-Blätterteig), Saupiquet (Doppelpack statt einer Dose),
  Bautz'ner Senf (Aufkleber über dem Etikett), Santa Cristina (schwarzer Block im Bild), Gerolsteiner (nur Etikett,
  keine Flasche), Nordsee Matjes (leere Packung). Die Bilder erscheinen, sobald der OFF-Abgleich die Fotos geladen
  hat.
- Produktbilder (14.12.2026 ~09:35, Stichprobe der Koordination): Neutrale Bilder gibt es nur noch für Ware ohne
  Marke, also lose Ware und Frischfleisch ohne Markennamen im Angebotstext. Geprüft wurden alle 46 Artikel mit
  Preis, die ein neutrales Bild zeigten. Verpackte Ware, die fast immer eine Marke oder Handelsmarke trägt,
  verliert das neutrale Bild und zeigt die Schrift-Kachel (20 Artikel): Wein und Glühwein, Hühnerfrikassee im Glas,
  Käse (Burrata, Emmentaler, Harzer), Wurstaufschnitt (Salami, Serrano, Zwiebelmettwurst), Kokosmilch,
  Buttermilch, Obstighurt, Brot, Knoblauch-Ingwer-Paste und „Bio …“-Angebote, bei denen die Handelsmarke
  vermutlich weggefallen ist. 26 Artikel behalten das Bild (Obst, Gemüse, Kartoffeln, Hackfleisch, Lammkeule,
  Wildgulasch, Wild-Bratwurst, Makrele). Ihr brand_type soll im Datenbereich auf `unbranded` gesetzt werden.
- Produktbilder (14.12.2026 ~09:30): Der PC ist wieder an. regen39 und obst15 waren schon vor dem Ausfall fertig.
  Nach Sichtprüfung gehen 7 neutrale Bilder live: Lammkeule, Hühnerfrikassee im Glas, Tomaten-Mix 750 g, Pinot
  Grigio, Glühwein 1 l, Harzer und Emmentaler. Dazu kommt Kopfsalat als Basics-Bild. Abgelehnt: Hirschsteak (sieht
  aus wie Schwein) und Hähnchen-Madras (ganze Filets statt Geschnetzeltes). Der doppelte Kaggle-Lauf mit denselben
  Motiven ist abgebrochen. Die 11 neuen Motive rechnet Kaggle weiter, weil der PC Markenläufe übernimmt.
- Produktbilder (14.12.2026 ~09:25): Drei neue Kastenbilder aus dem echten Foto der Einzelflasche (kein KI-Bild):
  Franziskaner Hefe-Weissbier und Paulaner Hefe-Weißbier mit 20 × 0,5 l sowie Krombacher Radler mit 6 × 0,33 l
  (Release packshots-pc-kasten2). Freigestellt wird jetzt mit rembg (isnet), bei weißem Hintergrund weiter mit dem
  Füllverfahren. Evian fällt weg, weil die Flaschenschulter beim Freistellen Löcher bekam. Krombacher Pils und
  Corona haben bei OFF kein Foto der ganzen Einzelflasche.
- Produktbilder (14.12.2026 ~09:20): Für die neuen Markenangebote der Woche habe ich Open Food Facts mit
  Markenfilter durchsucht (`brands:"xx:<marke>"` und einzelne Produktwörter). 42 echte Fotos sind nach eigener
  Sichtprüfung freigegeben, 43 Angebote sind darauf verknüpft (gleiche Marke, Sorte und Packung). Beispiele: Haribo
  Goldbären 340 g, Kerrygold extra 400 g, Bautz'ner Senf, Wasa Sesam & Vollkorn, Desperados, Citterio Prosciutto,
  Wiesbauer Sonntagsaufschnitt und iglo Gemüse-Pilz-Pfanne. Abgelehnt: Thomy-Flasche mit Preisaufkleber, Sondey
  (das Foto zeigt Tower Gate), Lovilio statt Milbona und Cremefine 7 % statt „100 % pflanzlich“.
- Produktbilder (14.12.2026 ~09:15): 10 neue Markenangebote zeigen das Bild desselben Katalogartikels, z. B.
  Rügenwalder Teewurst, Ristorante Salame, Die Ofenfrische Salami, Andechser Bio-Jogurt, Chipsfrisch, Almighurt
  und Leibniz Pick Up. Zugeordnet wird nur bei gleicher Marke, Sorte und Packung. In `data/neutral_packshots.json`
  stehen 11 neue Motive für häufige Ware ohne Marke aus den Angeboten der Woche: Romatomaten, Rucola, Granatäpfel,
  Litschis, Schweinefilet, Chicken Wings, Putenhack, Entenbrust, junge Ente, Maishähnchen und Ciabatta. Sie werden
  auf Kaggle gerechnet, weil der PC offline ist.
- Produktbilder (14.12.2026 ~09:10): Über Nacht sind 554 neue Angebote mit Preis dazugekommen (1467 statt 912),
  554 davon ohne Bild. 28 Angebote ganz ohne Marke zeigen jetzt ein vorhandenes neutrales Bild: Tomaten, Heidelbeeren,
  Clementinen, Zitronen, Orangen, Birnen, Äpfel, Spitzpaprika, Kartoffeln, Hackfleisch, Bratwurst, Serrano, Salami,
  Wildgulasch, Sonnenblumenbrot, Buttermilch, Rot- und Weißwein. Angebote mit Marke im Namen (Feine Welt, Bauerngut,
  Golden Toast, Toffifee …) bekommen kein neutrales Bild. Ebenso Packungen, deren Größe nicht zum Motiv passt
  (Himbeeren 375 g, Erdbeeren 250 g).
- Produktbilder (14.12.2026 ~01:30): Lauf marken7 (36 Markenartikel, KI-Nachbau aus OFF-Fotos) ist fertig. Nach
  eigener Sichtprüfung gehen 3 Bilder live: KoRo Crispy Protein Bar Dark Chocolate, REWE Bio Hummus pikant und
  Biscoteria Feine Waffeln. 15 weitere hatten die Prüfer durchgelassen, sie fallen aber bei der Sichtprüfung durch:
  falsche Marke auf dem Foto (Knöpfle), falsche Größe (Kimchi 270 g), Dose statt Flasche (Paulaner), Flasche ohne
  Deckel (Coca-Cola Zero), verdrehte oder abgeschnittene Schrift (Apfelcrunchies, 8 Panda, Zott), sichtbarer Preis
  (Emmentaler) und falsche Sorte (Fruchtschnitte). Diese Artikel behalten den Platzhalter.
- Produktbilder (14.12.2026 ~00:50): Für drei neue Artikel gibt es echte Fotos aus Open Food Facts: Huober Vollkorn
  Knusper Brezel, Maekrua Oyster Sauce 600 ml und Son Lam. In `data/neutral_packshots.json` beschreiben die Motivtexte
  für Harzer und Emmentaler die Packung jetzt nur positiv („No brand, no label …“ malt Z-Image sonst mit). Lauf regen39
  folgt nach obst15 mit 9 neutralen Motiven für markenlose Artikel, die schon verknüpft sind, aber noch kein Bild
  haben: Hirschsteak, Lammkeule, Hähnchengeschnetzeltes Madras, Hühnerfrikassee, Tomaten-Mix 750 g, Pinot Grigio,
  Glühwein, Harzer, Emmentaler.
- Produktbilder (13.12.2026 ~20:00, Auftrag der Koordination „Weiter ohne PC“): Für die 78 Artikel mit Barcode
  und ohne Bild wurden alle übrigen Fotos bei Open Food Facts durchgesehen: 284 Uploads und Vorderseiten anderer
  Sprachen. 30 zeigen die Vorderseite des richtigen Produkts. Sie gehen nach eigener Sichtprüfung als anderes Foto
  desselben Produkts in `data/off_photos_approved.json`, darunter Bensdorp Kakao, ja! Skyr, Brebicet, Elephant
  Pretzels, Spreewaldhof und Activlab. Immer das Original-Upload (`<Nummer>.400.jpg`), das `chosen_image` annimmt.
  Abgelehnt wurden enerBiO Kimchi (Foto 270 g statt 240 g), Landmanns Knöpfle (Packung Penny Ready) und Fotos mit
  sichtbarem Preis. Alle 30 Einträge stehen in `data/nachbessern.json`.
- Kastenbilder (13.12.2026, Auftrag der Koordination): erstes Kastenbild „Pilsner Urquell 20 × 0,5 l“. Es zeigt die
  echte Flasche aus dem Open-Food-Facts-Foto 8594404110110. Die Flasche ist am Rechner freigestellt und steht fünfmal
  nebeneinander, darunter die Aufteilung. Ein KI-Bild ist es nicht. Das Bild liegt im Release `packshots-pc-kasten1`,
  Eintrag in `data/kasten_bilder.json`, Verknüpfung mit reason „kasten“. Der Kasten Coca-Cola 12 × 1 l folgt nicht,
  weil kein ausreichend großes deutsches Foto der 1-l-Mehrwegflasche vorliegt und Glas oder PET unklar ist. Für
  Bayreuther gibt es nur Etiketten-Ausschnitte.
- Produktbilder (13.12.2026 ~20:00): Die Angebote ohne Barcode wurden zusätzlich über die Markensuche bei Open
  Food Facts gesucht (Lidl-Marken u. a.). Treffer sind Bellarom Gold 500 g für „Premium Röstkaffee
  Gold/Entkoffeiniert/Mild & Fein“ (reason sorte) und Metzgerfrisch Schweine-Hackfleisch 800 g (gleiches_produkt).
  Snack Day Geriffelte Chips bleiben ohne Bild, weil die Sorte unklar ist. Gouda Milbona bleibt ohne Bild, weil
  die Packung nicht passt (200 statt 250 g).
- Android (13.12.2026, Regel der Zentrale „Basics“): Ein Basic-Preis aus einer anderen Packung heißt auf der
  Startkarte „umgerechnet auf 400 g“ statt „je 400 g“, in der Suche „ab 2,80 €, umgerechnet auf 400 g“ und in
  „Preise je Markt“ „umgerechnet auf 400 g aus 1 kg für 7,49 €“. Auf die Bezugsmenge kommt der Preis aus
  `comparable_price`. „Andere Größen“ zeigt den Packungstext aus den Daten statt einer eigenen Schreibweise.
- Web-App, Basics (13.12.2026, Regel der Zentrale): Am Basics-Preis steht „umgerechnet auf 400 g“ nur, wenn die
  beobachtete Packung von der Bezugsmenge abweicht (Preis aus comparable_price); sonst nur die Menge. Die Reihe
  „Günstig in deiner Nähe“ kommt weiter nur aus public_basic_summary und darf kürzer sein.
- Daten (13.12.2026, Auftrag der Koordination „Datenfunde aus den App-Durchgängen“): Basics zeigen nur noch Ware ohne
  Marke oder mit Handelsmarke (Milbona, ja!, Gut & Günstig …) und höchstens 30 Tage alte Preise
  (`public_basic_prices`, Migration `20261213170000_basics_handelsmarken_30_tage.sql`); live 72 → 29 Basic-Preise in
  15 Basics. Herstellermarken (Barilla, Weihenstephan, Kerrygold …) werden bei kaufDA eigene Markenartikel; OFF, Open
  Prices und Partner-Feeds setzen bei ihnen kein `basic_type`. Handelsmarken-Erkennung zentral in
  `backend/jobs/store_brands.py` (Liste `data/handelsmarken.json`). Suchbegriffe der Standardprodukte ohne
  Herstellermarken. Packungen einheitlich „Zahl Einheit“ mit Komma, kleiner Einheit, ohne ℮ (`1,25L` → `1,25 l`,
  `1000 g ℮` → `1 kg`, `4x120g` → `4 × 120 g`), angegebene Mengen ungerundet; Bestand per relabel-packages.
  Namen: Emojis weg, Tippfehler (Edika bio, Dudano, Filetstrücke, Frühlings rollen), doppelte Marke (Andechser),
  Produktwort als Marke (Mais-Hähnchen, Hähnchenstreifen), Netto-Werbetext.
- Web-App (13.12.2026, Auftrag W-G): „Korb leeren“ wie in den Apps direkt über dem ersten Artikel (links „N Artikel“,
  rechts der Knopf), ohne Rückfrage, danach 5 s „Rückgängig“; nur noch ein Knopf in der Korbansicht (Rückfrage-Dialog
  und Knopf in der Seitenleiste entfernt). Preisalarm löschen ebenso: sofort ausgeblendet, 5 s „Rückgängig“, gelöscht
  wird erst danach (`web/src/delayedDelete.ts`).
- Basics geprüft (13.12.2026): alle 70 Basics-Bilder gegen Name und Packung in `data/standard_products.json`.
  Sofort getauscht: „Wiener Würstchen“ zeigte gebratene Bratwürste auf dem Teller, jetzt 5 Wiener in der Schale mit
  Etikett „Wiener Würstchen 400 g“ (packshots-pc-wiener1); „Kopfsalat“ zeigte Romanasalat und ist bis zum Neubild ohne
  Bild. 41 weitere Basics (lose auf Teller/in Schüssel, Flaschen ohne Etikett, falsche Anzahl wie 2 statt 4
  Küchenrollen, 4 statt 10 Toilettenrollen, Fläschchen statt 1 l Öl, Weißtoast für Mehrkorntoast) stehen als
  „basic_neubild“ in `data/nachbessern.json`.
- Basics (13.12.2026, Fund aus dem Android-Durchgang): „Spaghetti“ (pasta_500) zeigte lose Penne. Jetzt das geprüfte
  neutrale Spaghetti-Bild im Klarsichtbeutel mit Etikett „Spaghetti 500 g“ ohne Marke (Release packshots-pc-spaghetti1);
  Motiv und Etikett für pasta_500 dauerhaft von Fusilli auf Spaghetti umgestellt. Alle Bilder mit Preis kommen jetzt aus
  unserem Speicher (795 von 909, Vorschau 400 px).
- Android (13.12.2026 ~14:35, für 0.0.10, Test des Betreibers vom Nachmittag): Die Karte zeigt OpenStreetMap über
  MapLibre mit den freien Kacheln von OpenFreeMap statt Google Maps, die im Play-Build grau blieb. Es gibt keinen
  Schlüssel und kein Rechnungskonto mehr. Die Nennung steht unter der Karte, auf „Datenquellen“ und im Datenschutz.
  Ein Tipp auf eine Filiale zeigt Anschrift und Entfernung unten auf der Karte. Scheitert „Mit Google anmelden“ im
  Google-Fenster (im Play-Build kam kein Token bei Supabase an, typisch Fehler 10), geht die Anmeldung im Browser
  weiter. Scheitert auch das, nennt die Meldung den Code. „Korb leeren“ steht direkt über dem ersten Artikel neben
  der Anzahl. Der Knopf leert ohne Rückfrage, danach gibt es 5 Sekunden „Rückgängig“. Im Android-Build kann man
  jetzt einen Probebau ohne Hochladen starten (Schalter `upload`).
- Android, Durchgang (13.12.2026, für 0.0.10): neue Startseite nach der Vorlage der Website (Reihen, nur Karten mit
  Bild, kurzer Fußbereich). Dazu kleine Fehler in Start, Produkt, Gruppe, Scanner, Marktvergleich, Einkaufsmodus,
  Mitteilungen, Einstieg und Profil sowie Vorlese-Beschriftungen. Die größeren Punkte stehen mit Aufwand und
  Empfehlung in `docs/APP_ABGLEICH.md`, Abschnitt „Verbesserungen aus dem Durchgang 13.12.“.
- Website (13.12.2026, Auftrag W-E): Seite `korblo.de/cafe` für den Café-Partner (Flyer-QR), mobil zuerst wie der
  Flyer: Korblo in drei Sätzen, „Korblo im Browser öffnen“, „Korblo Plus ist in der Startphase für alle frei“,
  Mitmach-Zeile. Store-Knöpfe mit Kampagne `cafe-lb` sind vorbereitet und kommen mit einem Schalter
  (`web/src/cafeConfig.ts`: `storesLive`, `appStoreUrl`); der passende Store steht dann oben. Kein Name des Cafés.
  Aufrufe zählen ohne Tracking als Tagessumme (`public.page_view_counts`, `count_page_view`, Migration
  20261213140000 mit Test); Datenschutzerklärung ergänzt.
- Bilder (13.12.2026, Auftrag der Koordination): Freigegebene Open-Food-Facts-Fotos liegen jetzt als Kopie in unserem
  Bucket (800 px, Vorschau 400 px); die View zeigt die Kopie, solange sie genau zum geprüften Foto gehört
  (`off_products.image_mirror_*`, Migration 20261213150000 mit Test). Lizenz und Urheber bleiben. Grund: von Open Food
  Facts laden die Fotos 3–9 s, von uns 0,1 s. Dazu Kastenbilder für Getränkekästen ohne Barcode
  (`data/kasten_bilder.json`, Link-Grund „kasten“): die echte Einzelflasche aus dem Foto mehrfach nebeneinander mit
  der Aufteilung; Lizenz der Vorlage, kein KI-Bild.
- Markenbilder (13.12.2026 ~13:10, „Abdeckung vor Qualität“): 21 ältere KI-Nachbauten genau dieser Packungen vom
  GPU-PC freigegeben (Release packshots-pc-marken-vorl1, aus marken2/3 und regen8/11b/13; Helfer-Sichtprüfung von 68
  Paaren mit Stichprobe, zwei mehr abgelehnt: falscher Sortenname, unleserliche Banderole). 14 Markenangebote ohne
  Barcode zeigen jetzt das echte Open-Food-Facts-Foto derselben Packung (Milbona Gouda, Kania Senf, Dulano Schinken,
  Combino Nudeln, Sondey Kekse, Solevita Apfelsaft, Alesto Erdnüsse). „Joghurt mild Milbona“ zeigt nicht mehr auf das
  laktosefreie Foto. Alles in `data/nachbessern.json` vermerkt.
- Web-App, Startseite (13.12.2026, Nachtrag W-D): Karten erscheinen erst, wenn ihr Bild geladen ist; kaputte Bilder
  fallen weg, leere Reihen entfallen (`web/src/imageReady.ts`). Grund: Bilder von images.openfoodfacts.org laden oft
  3–9 s und sahen bis dahin aus wie „ohne Bild“.
- Markenbilder (13.12.2026 ~13:05, „Abdeckung vor Qualität“): 195 echte Open-Food-Facts-Vorderseitenfotos für
  Markenartikel ohne Bild nach gelockerter Prüfung freigegeben (Hand, Hintergrund und Winkel erlaubt; Marke, Name,
  Sorte und Größe müssen stimmen, ganze Vorderseite). In `data/nachbessern.json` vermerkt.
- Web-App, Startseite (13.12.2026, Auftrag W-D): neue Reihen „Stark reduziert“ (nach Rabatt laut Prospekt), „Obst &
  Gemüse“, „Molkerei“, „Fleisch & Wurst“, „Getränke“ und „Deine Favoriten“, dazu die Karten „Hilf mit“ (Kassenbon
  scannen) und „Märkte in deiner Nähe“ (Karte zeigen). Auf Start nur Karten mit Bild, je Reihe höchstens 12, leere Reihen
  fallen weg (`web/src/homeRows.ts`). Fußbereich auf eine Zeile gekürzt; Datenquellen und Lizenzen stehen jetzt auf der
  eigenen Seite `/datenquellen/` (alte Links `/app/#datenquellen` leiten dorthin).
- KI-Bilder (13.12.2026 ~13:00, Betreiberentscheidung „Abdeckung vor Qualität“, vorläufig bis zum Start): 14 Basics
  bekommen das beste schon gerechnete Bild (Release packshots-pc-vorl1): Zitronen im Netz, Zwiebeln im Netz, Äpfel und
  Birnen im Beutel, Rispentomaten in der Schale, Erdbeeren in der Schale, Konfitüre, TK-Pizza, Studentenfutter,
  Hähnchenbrust, Butter, Magerquark, Cornflakes, Salami. Freigabe nach eigener Sichtprüfung; Bewertung und vorherige
  Freigabe je Bild in `data/nachbessern.json` (zum Nachbessern nach dem Start). Markenartikel bekommen weiterhin
  kein neutrales Bild.
- KI-Bilder, GPU-PC (13.12.2026 ~11:30): `local_packshots.py waechter` hält den PC wach, solange ein Lauf rechnet
  oder eingereiht ist (statt fest bis 10 Uhr; höchstens bis 18 Uhr, `A:\korblo\schlafen.txt` beendet sofort; danach
  schläft Windows wie gewohnt) und reiht nach einem Neustart verlorene Läufe der letzten 24 h neu ein, nie während
  eines Spiels. Lokaler Zeitgeber `korblo-pc-waechter.timer` alle 10 Minuten.
- Web-App, Profil → Hilfe: „Korblo weiterempfehlen“ wie in den Apps (A5): teilt den App-Text über das System, sonst
  in die Zwischenablage mit „Text kopiert“ (`web/src/recommend.ts`, mit Tests).
- Android (13.12.2026 ~08:20): Seite „Standort“ verspricht keine Preise mehr („Korblo zeigt dir die Supermärkte
  rund um deinen Ort oder deine Postleitzahl und die Preise, die es dort schon gibt.“, wie iPhone 597d7b1);
  „Korblo weiterempfehlen“ mit grünem Symbol wie auf dem iPhone. Kommt mit 0.0.10.
- Website W-B: Infoseite und Web-App ohne „Preise der Supermärkte in deiner Nähe“ (Kernbotschaft in
  `docs/MARKETING.md`): neuer Titel, Beschreibung, og-Texte und Hero „Angebote vergleichen, Korb planen, gemeinsam
  Preise sammeln“; Vorschaubild mit neuer Unterzeile (`og-image.png?v=2`); Profil
  „Standort“ ohne „Preise“; „alle Körbe live geteilt“ → „gemeinsam“.
- Android (13.12.2026 ~07:55): Bitte um Bewertung (A5) nach der Regel des iPhones. Gefragt wird nur über die
  Systemabfrage von Google Play (`expo-store-review`), frühestens nach dem zweiten Einkauf, mit mindestens 122 Tagen
  Abstand, eine Sekunde nach der Rückkehr in den Korb und nie mit Beispieldaten. Im Profil unter Hilfe steht neu
  „Korblo weiterempfehlen“ mit dem Text „Korblo: Supermarkt-Angebote vergleichen, Korb planen, gemeinsam Preise
  sammeln. https://korblo.de“. Die erste Seite der Einführung heißt jetzt „Angebote vergleichen, bevor du
  losgehst“ (ohne „in deiner Nähe“). Kommt mit 0.0.10.
- Google Play (13.12.2026 ~07:20): Vorschlag für den geschlossenen Test mit 12 Testern über 14 Tage in
  `docs/STORES.md` (Regel, Ablauf, sechs Schritte für den Betreiber, Einladung). `android-build.yml` hat beim Start
  die Auswahl `track` (internal oder alpha). Nichts eingereicht, niemand eingeladen.
- Basics-Bilder (13.12.2026 ~07:50): Tafeltrauben (500 g) neu, eine helle Rispe auf Weiß (Z-Image auf dem GPU-PC,
  freigestellt mit runder, weicher Kante), Release `packshots-pc-obst4`, `data/basic_images.json`. Beide Blindprüfer
  gaben frei (71 und 71 von 90, Schwelle 68); das alte Bild (Kugel ohne Stiel auf cremefarbenem Grund) lag bei 34–53 mit K.-o.
- iPhone (13.12.2026, Auftrag A5 aus `docs/MARKETING.md`, nur auf `main`, noch in keinem Build): Bitte um
  Bewertung über die Abfrage des Systems (`requestReview`), frühestens nach dem zweiten abgeschlossenen Einkauf
  („Einkauf fertig“ bis zum Abschluss „Einkauf erledigt!“), höchstens dreimal in zwölf Monaten (122 Tage Abstand),
  nur kurz nach dem Schließen des Einkaufsmodus, ohne eigenen Dialog davor; mit Beispieldaten nie. Im Profil unter
  „Hilfe“ der Eintrag „Korblo weiterempfehlen“, der „Korblo: Supermarkt-Angebote vergleichen, Korb planen,
  gemeinsam Preise sammeln. https://korblo.de“ über das Teilen des Systems weitergibt. Regel für Android in
  `docs/APP_ABGLEICH.md`.
- iPhone (13.12.2026, Korrektur der Koordination nach dem Bericht zur Preisdichte, kommt mit Build 1.0.1 (3)):
  Werbende Texte versprechen keine „Preise in deiner Nähe“ mehr. Erste Seite des Einstiegs: „Angebote vergleichen,
  bevor du losgehst“ mit „Sieh die Angebote der großen Supermärkte und wo Butter, Milch und Co. nach den bekannten
  Preisen am günstigsten sind.“ Wortliste in `docs/BRANDING.md` ergänzt (Weiterempfehlen, Einstieg, Kernbotschaft).
  Abschnitte mit Standort („Angebote in deiner Nähe“, „Günstig in deiner Nähe“) bleiben. Auch der Standort
  verspricht keine Preise mehr: „Korblo zeigt dir die Supermärkte im Umkreis.“ (erster Start) und „Korblo zeigt dir
  die Supermärkte rund um deine Postleitzahl und die Preise, die es dort schon gibt.“ (Standort-Blatt).
- Daten: Dichte-Bericht zählt kettenweite Preise in jedem Gebiet mit Filialen der Kette („Basics gesamt“);
  kaufDA mit 16 Zusatzbegriffen für Basics ohne Prospektpreis (Grenze 950 → 1150 Anfragen, Pause unverändert),
  lose Ware „je kg“/„je Stück“ und Aldi-Nord-Grundpreise „(kg = 1.19)“ werden nicht mehr verworfen, Bericht mit
  Beispielen verworfener Angebote.
- Marketing A2 (ohne Store-Knöpfe): Vorschaubild `web/public/og-image.png` (1200 × 630, Farben und Fredoka nach
  `docs/BRANDING.md`) mit `og:image` und `twitter:card` auf Info-Seite und Web-App; `sitemap.xml` und
  `robots.txt` für korblo.de.
- Marketing A1: `backend/jobs/price_density_report.py` und Workflow „Price density report“ (nur lesen) zählen je
  zweistelligem PLZ-Gebiet die öffentlichen Preise der letzten 14 Tage, Ketten mit Preis und Basics mit frischem
  Preis; Ergebnis in `docs/marketing/preisdichte.md` (13.12.: 170 Preise mit Filiale in 12 von 95 Gebieten,
  734 bundesweite Prospektpreise, 93 Gebiete fast leer).
- Basics-Bilder (13.12.2026 ~07:25): Speisekartoffeln (2,5 kg im roten Netz) und Brokkoli neu (Z-Image auf dem
  GPU-PC, freigestellt, Ware mittig mit weißem Rand), Release `packshots-pc-obst1b`, `data/basic_images.json`.
  Beide Blindprüfer gaben frei (Kartoffeln 68/69, Brokkoli 69/72 von 90, Schwelle 68); die alten Bilder lagen bei
  27–45 mit K.-o. (lose Knollen ohne Netz bzw. stehender Kopf auf cremefarbenem Grund). Alte Releases bleiben.
- Basics-Bilder (13.12.2026 ~07:25): Paprika (500 g) neu, drei Schoten rot, gelb, grün auf Weiß (Z-Image auf dem
  GPU-PC), Release `packshots-pc-obst1`, `data/basic_images.json`. Beide Blindprüfer gaben frei (70 und 69 von 90,
  Schwelle 68), das alte Bild (cremefarbener Grund, 480 px) lag bei 43 mit K.-o. Das alte Release bleibt für ein Zurück.
  Äpfel und Trauben bestanden nur beim ersten Prüfer und bleiben vorerst wie sie sind.
- KI-Packungsbilder, Etikett (13.12.2026 früh, nach Blindtest P6): Nebenflächen wie bei Eigenmarken – im Band ein
  Strichcode (Ladennummer 2…, keine echte GTIN) und ein MHD-Feld („mindestens haltbar bis:“, bei Hähnchen und Hack
  „zu verbrauchen bis:“, ohne Datum), darüber Kleingedrucktes („Zutaten und Nährwerte: siehe Rückseite“, bei
  Drogerie „Hinweise zur Anwendung“, bei Tierfutter „Zusammensetzung“) in einheitlicher Größe. Die zweite Fläche
  (Butter vorne) bleibt schriftlos in Packungsfarbe, weil doppelte Schrift als unecht galt. Prompts für Hähnchen
  (Banderole umschließt die Schale), Studentenfutter (nur Sichtfenster, kein Foto daneben) und Salami (dünne
  Scheiben wie Dachziegel, Schale gerade) neu. Noch nichts davon live.
- iPhone-App (für Build 1.0.1 (3)): Die kleine Zeile unter „Meinen Standort verwenden“ heißt „nur ungefähr, nie
  genau“, ohne Kilometerangabe. Auf der Karte liegt der rote Mittelpunkt jetzt unter den Markt-Kacheln und ist
  etwas kleiner; er verdeckt keine Kachel mehr.
- Android-App (13.12.2026, für 0.0.10): Die Zeile unter „Meinen Standort verwenden“ heißt „nur ungefähr, nie genau“
  statt „ungefähr, auf etwa 1–3 km“, weil die Genauigkeit vom Gerät abhängt (wie auf allen Plattformen).
- iPhone-App, externer Test: Apple prüft je Version nur einen Build zur selben Zeit. Ein Build, den Apple
  deshalb noch nicht annimmt, gilt jetzt als „wartet“ statt als Fehler; „iOS TestFlight extern“ reicht ihn alle
  zwei Stunden von selbst nach (nur Builds, die schon in der externen Gruppe liegen).
- Basics-Bilder (13.12.2026 ~05:15): Bananen und Orangen neu (Z-Image auf Kaggle, freigestellt ohne Standschatten),
  Release `packshots-pc-obst2`, `data/basic_images.json`. Beide Blindprüfer gaben frei (Bananen 75/69, Orangen
  74/69 von 90, Schwelle 68); die alten Bilder lagen bei 31–35 mit K.-o. Das alte Release bleibt für ein Zurück.
- KI-Packungsbilder, Etikett (`backend/jobs/label_overlay.py`, 13.12.2026 nachts, nach Blindtests P3/P4): Etikett
  übernimmt Licht und Papierkorn der Packung, glatte statt treppige Kante, weicher Glanz; Grund genau in
  Packungsfarbe, Markenfarben für Schrift und Band; ℮ in Ziffernhöhe; kein künstlicher Standschatten mehr;
  Schlagschatten auf der Fläche werden überdeckt; eine zweite große Fläche (Butter oben und vorne) bekommt ein
  eigenes Etikett; neue Prüfungen „Fläche ragt über die Packung“ und „dunkle Grünreste“. Prompts: Eierkarton
  genau zwei Reihen, Quarkdeckel mit Siegelrand, TK-Pizza in Faltschachtel. Noch nichts davon live.
- Datenschutz, Abschnitt 5: iPhone-App mit „Meinen Standort verwenden“ seit 1.0.1 (2) (ungefähr, einmalig, nie im
  Hintergrund; Apple rechnet in eine Postleitzahl um, an Korblo geht nur die Postleitzahl).
- iPhone-App: Knopf „Meinen Standort verwenden“ im ersten Start und im Standort-Blatt über der Postleitzahl
  (Betreiberwunsch 13.12.2026). Fragt den ungefähren Standort einmal ab, Apple rechnet ihn in die Postleitzahl
  um und sie steht im Feld; Umkreis und Karte folgen wie bei der Eingabe von Hand. Ohne Freigabe oder Ergebnis
  steht ein kurzer Hinweis da, gefragt wird nicht erneut. Kein Standort im Hintergrund, kein Punkt auf der
  Karte, gespeichert wird nur die Postleitzahl. Seite „Datenquellen“ und Datenschutz-Manifest angepasst
  (ungefährer Standort, nicht mit dem Konto verknüpft).
- Android-App (13.12.2026, für 0.0.9): Der Knopf heißt in der Einführung und auf der Seite „Standort“ wie auf
  Website und iPhone „Meinen Standort verwenden“, darunter klein „ungefähr, auf etwa 1–3 km“. Wortliste in
  `docs/BRANDING.md` ergänzt.
- Android-App, Karte (13.12.2026, für 0.0.9): Dichte Filialen stehen wie auf dem iPhone als eine Kachel mit
  Zähler „+3“; ein Tipp zoomt auf sie, liegen sie zu dicht, wählt jeder Tipp der Reihe nach eine. Die gewählte
  Filiale steht für sich und ist rot umrandet. Nach jedem Zoomen oder Schieben wird neu gruppiert; die Obergrenze
  von 100 Markern entfällt (`mobile/src/lib/map-clusters.ts`).
- Website-Karte: dichte Filialen als eine Kachel mit Zähler „+N“ (Leaflet.markercluster, wie auf dem iPhone),
  ein Klick vergrößert; keine Obergrenze für Marker mehr, die Marktsuche liefert bis 400 statt 80 Märkte
  (Zwischenspeicher `preisfuchs-store-cache-v2`, höchstens 8 Einträge).
- Android-App, Feinschliff nach 0.0.8 (13.12.2026): In Angebote stehen „Alle Märkte ▾“, „Filter“ und der
  Umschalter Kacheln ↔ Liste in einer Zeile, die Anzahl klein darunter (wie auf dem iPhone). Im Märkte-Blatt
  stehen die Märkte immer mit Häkchen da; ein Tipp auf einen Markt wählt ihn und lässt „Alle Märkte“ von selbst
  aus, ohne Auswahl gilt wieder „Alle Märkte“.
- Basics-Typen (`backend/jobs/product_types.py`, `data/product_types.json`): Das Basics-Wort darf kein anderes
  Produkt beginnen, auch nicht mit Bindestrich (Butter|spekulatius, Milch|reis, Zitronen-Dessert, Apfel-Rotkohl,
  Trauben-Nuss-Müsli, Tomaten-Bolognese); erlaubte Fortsetzungen stehen je Typ in `compound` (Thunfisch|filets,
  Vollkorn|brot, Rinderhack|fleisch). Dazu Ausschlüsse für gesalzene Butter, Traubenzucker, Tofupaprika,
  Schinken-Gouda, Sandwiches, Butter-Gebäck und -Teig, „No Butter“ und laktosefreie „frei von“-Milch. 46 Artikel verlieren einen falschen Typ, keiner wechselt. Die Datenbank zieht der
  Workflow „Recategorize catalog“ nach. `supabase/tests/public_catalog.test.sql` prüft die Hauptkategorien
  ohne feste Zahl und die Bildherkunft mit KI-Bildern und verknüpften Fotos.
- Server, Suche (`catalog_page`, Migration `20261213120000_search_relevance.sql`): Treffer nach Treffergüte statt
  nur nach Namen. Zuerst Basics, deren Name passt („milch“ → Milch 3,5 % und 1,5 %), dann Namen, die mit dem
  Suchwort beginnen, dann das Suchwort als ganzes Wort, dann der Rest (Wortende, nur Marke); je Stufe mit Preis
  zuerst, dann nach Namen. Ohne Suchwort weiter nach Namen. Signatur und Blättern bleiben gleich, gilt für
  iPhone, Android und Website ohne App-Änderung. Test `supabase/tests/search_relevance.test.sql`.
- Basics-Bilder, neuer Weg „grüne Textfläche“ (Nacht 12./13.12.2026): Z-Image malt die Packung mit einer leeren
  chroma-grünen Fläche (`basics=panel:<typ>`, 55 Motive in `PANEL_SUBJECTS`); `backend/jobs/label_overlay.py`
  setzt dort ein gesetztes Etikett ein (Name, Zusatz, Menge mit ℮; Montserrat und DejaVu mit Lizenz in
  `backend/jobs/fonts/`). Flache Flächen per Perspektive aus Geraden-Ecken, Becher und Dosen über ein
  Coons-Netz mit Zylinder-Verkürzung; Licht und Falten aus der grünen Fläche geglättet übernommen; Motive in der
  Fläche (Löffel, Butterlocke) bleiben sichtbar. Prüfungen: gebogene, schiefe, ausgefranste oder auslaufende
  Fläche, verdeckte Schrift (je Textelement, auch vorwärts über das Netz), Grünreste. Freistellen mit rembg
  (isnet) auf Weiß, Farbabgleich nur bei Schale und Netz. Kaggle: Varianten werden mitgeliefert, neue Modi
  `logs` und `delete` (höchstens 2 GPU-Sitzungen gleichzeitig). Freigabe nur nach Blindbewertung, Etikettprüfung
  und wenn besser als live (`docs/BASICS.md`); bisher nichts Neues live.
- Website, Profil wie in der Android-App: Gruppen Einkauf, App, Hilfe und Konto; „Rechtliches“ als Unterseite,
  Abmelden in der Gruppe Konto, „Preis melden“ statt „Kassenbon“.
- Website, Produktseite wie auf dem iPhone: in der Karte „Günstigster Preis“ steht „Du sparst bis zu …“ (Abstand
  zum teuersten Markt).
- Android-App, Umbau nach den Betreiberwünschen vom 12.12.2026 (vier Pakete, 12./13.12.2026, nach Version 0.0.7):
  Markt-Logos nur aus der Datenbank (`chain_logos`, auf dem Gerät gemerkt, sonst Kürzel in Kettenfarbe aus
  `mobile/src/data/chain-badges.ts`); in der App bleiben nur App-Symbol, Startbild und Bedien-Symbole. Tabwechsel
  ohne Hänger (React Compiler für AppState und Familie, Index statt Suche in den Produkten, virtualisierte Listen,
  höchstens 4 Katalogabfragen gleichzeitig). Hell/Dunkel ohne Flackern (Vorhang in der Zielfarbe, kein Umschalter
  mehr in der Einführung, Profil behält die Scroll-Position); Start wartet nie auf das Netz, die Animation beginnt
  deckungsgleich mit dem Startbild und dauert höchstens 1,8 s. Start: ohne „Was kommt in den Korb?“ und ohne
  Korb-Karte, höchstens eine Hinweis-Karte, „Angebote in deiner Nähe“, „Günstig in deiner Nähe“, „Zuletzt
  angesehen“ (12 Produkte, `korblo-recent-products-v1`), je Reihe höchstens 12 Karten. Suche: ohne Suchwort nur
  „Zuletzt gesucht“ und Kategorien; mit Suchwort Zeile mit Trefferzahl, „Filter (n)“ und Kacheln ↔ Liste
  (`korblo-view-v1`), gesetzte Filter als Chips. Angebote: Titel fest, kompakte Zeile mit „Alle Märkte ▾“,
  „Filter (n)“ (Sortierung, Kategorie) und Umschalter. Kachel und Zeile mit Packung in eigener Zeile, Kette unten
  links, Datum unten rechts, ohne Preis „Noch kein Preis · Preis melden“. Korb mit Kopf „Korb ˅“, „Korb teilen“
  und Umschalter „Einkauf · Favoriten“, Plan-Karte in Zeilen, Nachfrage beim unvollständigen Einkauf. Produktseite
  mit „Preis melden“ im Fuß nur ohne Preis. Profil in Gruppen Einkauf, App, Hilfe, Konto; „Mitteilungen“ als eine
  Seite; Datenschutz unter „Rechtliches“. Einführung kürzer und fortsetzbar, kurze Einführung mit 5 Karten.
  Prüfung 13.12.2026: „Alle Daten löschen“ leert „Zuletzt angesehen“ sofort; Titel und Pfadangaben korrigiert.
- iPhone-App, Build-Nummern (Betreiberentscheidung 13.12.2026): statt der Datumsnummer (`261212.2047`) zählen
  Builds jetzt 1, 2, 3 …, fortlaufend über alle Versionen. Neue Version 1.0.1, der erste Build heißt
  „1.0.1 (1)“. Die Nummer kommt aus App Store Connect (höchste einfache Nummer plus 1); ohne Antwort von Apple
  bricht der Lauf ab. Profil und „Rechtliches“ zeigen „Korblo · Version 1.0.1 (1)“ wie TestFlight. Die offene
  App-Store-Version 1.0 heißt seit dem ersten Build so (13.12.2026) 1.0.1.
- Website wie die Android-App: Korb mit Umschalter „Einkauf · Favoriten“, Herz im Produkt, Favoriten mit Preis,
  Herz zum Entfernen und „In den Korb“. Einkaufsmodus („Einkaufen bei …“): Artikel nach Markt und Gang abhaken,
  Fortschritt, Bildschirm bleibt an; „Einkauf abschließen“ nimmt die erledigten Artikel aus dem Korb (mit
  „Rückgängig“) und zeigt „Einkauf erledigt!“ mit geschätzter Summe. Suche ohne Suchwort mit Einstieg
  „Artikelkatalog“. Favoriten und Haken bleiben im Browser.
- Website: Karte mit Filialen (Betreiberwunsch 13.12.2026) im Standort-Panel und unter Profil → Standort, direkt
  unter der Umkreis-Auswahl. OpenStreetMap-Kacheln über Leaflet (lädt erst mit der Karte), Umkreis als Kreis, der
  sofort mitgeht; je Filiale das Markt-Logo aus der Datenbank (sonst Kürzel), ein Klick zeigt Kette, Anschrift und
  Entfernung. Darunter Zahl der Filialen und Märkte und „Karte und Filialen: © OpenStreetMap-Mitwirkende“. Die
  Marktsuche merkt sich dazu die Mitte der Postleitzahl. Datenschutzerklärung um die Kartenkacheln ergänzt.
- Website: Markt-Logos kommen nur noch aus der Datenbank (Tabelle `chain_logos`, wie in den Apps) und liegen
  danach im Browser. Ohne Logo, ohne Netz oder wenn ein Bild nicht lädt, steht ein Kürzel in Kettenfarbe. Die
  neun mitgelieferten Logos (`web/src/assets/stores/`) sind entfernt. Datenschutzerklärung: Karte von Apple in
  der iPhone-App ergänzt.
- iPhone-App, externer Test (Betreiberauftrag 13.12.2026): TestFlight-Gruppe „Freunde & Familie“ mit
  öffentlichem Link, Tester per Adresse aus dem Secret `TESTFLIGHT_TESTERS`, Beta-Angaben und Einreichung zur
  Beta-Prüfung über `ios/scripts/testflight_external.py` (Workflow „iOS TestFlight extern“). Neue Builds aus
  `ios-testflight.yml` gehen automatisch in die Gruppe. Das öffentliche Protokoll zeigt nur Anzahlen und Zustände.
- iPhone-App: Karte im Standort-Blatt (Betreiberwunsch 12.12.2026). Sie zeigt die Mitte der Postleitzahl, den
  Umkreis als Kreis und je eine Markt-Kachel pro Filiale der Standardketten (Apple Karten, Filialen aus
  OpenStreetMap). Ein anderer Umkreis wirkt sofort; ein Tipp auf eine Filiale zeigt Anschrift und Entfernung.
  Darunter steht, wie viele Filialen von wie vielen Märkten im Umkreis liegen. Filialen, deren Kacheln sich
  überdecken würden, stehen als eine Kachel mit Zähler („+3“); ein Tipp darauf vergrößert die Karte, bis sie
  einzeln stehen. Die Obergrenze von 250 Kacheln entfällt.
- Android-App, Karte mit Filialen (Betreiberwunsch 12.12.2026, ab Version 0.0.7): Auf der Seite „Standort“
  steht die Karte direkt unter den Umkreis-Chips. Der Kreis folgt dem gewählten Umkreis sofort, ohne Speichern
  und ohne Neuladen; die Märkte im neuen Umkreis kommen im Hintergrund nach und werden gespeichert (nur die
  zuletzt gewählte Stufe zählt). Je Filiale das Markt-Logo aus der Datenbank (sonst Kürzel), ein Tipp zeigt
  Anschrift und Entfernung. Darunter „14 Filialen von 6 Märkten im Umkreis von 5 km“ und die Quellen wie auf
  dem iPhone. Die Standort-Seite läuft jetzt auch durch den React Compiler.
- iPhone-App: Markt-Logos kommen nur noch aus der Datenbank (Tabelle `chain_logos`, wie in der Android-App) und
  liegen danach auf dem Gerät. Ohne Logo oder ohne Netz steht ein Kürzel in Kettenfarbe (`ChainBadge`, gleiche
  Werte wie `mobile/src/data/chain-badges.ts`). Die neun mitgelieferten Logos sind entfernt.
- Markt-Logos aus der Datenbank (12.12.2026): Tabelle `chain_logos` (`chain_id`, `logo_url`) und öffentlicher
  Bucket `logos` (Migration `20261212220000_chain_logos.sql`, Test `supabase/tests/chain_logos.test.sql`).
  Quelle der Wahrheit sind die neun Kacheln in `data/chain_logos/`; der Workflow `publish-chain-logos.yml`
  (`backend/jobs/publish_chain_logos.py`) lädt sie hoch und trägt die Adressen ein. Ein neues oder geändertes
  Logo braucht keine neue App-Version.
- iPhone-App (12.12.2026) im Aussehen und Aufbau der Android-App (Konzept „Markt“, `docs/APP_ABGLEICH.md`):
  Start-Animation mit rollendem Ring und Einführung (Folien, Standort, „Meine Märkte“, kurze Tour). „Liste“ heißt
  überall „Korb“ (Wörter zentral in `ios/Preisfuchs/App/Wording.swift`), Tabs Start · Suche · Angebote · Korb ·
  Profil. Start mit Wortmarke, Standort-Pille, Suchfeld mit Scanner, Kategorien als Pastellkreise, Angeboten,
  Basics und „Zuletzt angesehen“; kein Hinweis-Streifen mehr über der App. Suche und Angebote mit Kacheln ↔ Liste
  und Filter als ein Blatt; Kategorie-Seite; Produkt-Scanner. Produktseite mit Karte „Günstigster Preis“, Preisen
  je Markt mit Logo und Abstand zum günstigsten, Verlauf, Preisalarm und „In den Korb“ unten fest. Korb mit
  Plan-Karte, Mengen an der Zeile, Einkaufsmodus und Abschluss-Seite; Favoriten mit Herz und „In den Korb“. Profil
  in Gruppen (Einkauf, App, Hilfe, Konto) mit „Meine Märkte“ und Hilfe-Seite. Schrift Fredoka für Überschriften
  und Preise. Offen: Markt-Logos aus der Datenbank, mehrere Körbe, Bildvergleich mit Android im Detail.
- iOS-Prüfung: Oberflächentests legen Bilder aller Seiten (hell, dunkel, Einführung, echte Daten) als Artefakt
  `ios-screenshots` ab; neue Startargumente `--skip-intro`, `--hold-intro`, `--skip-onboarding`,
  `--reset-onboarding`, `--appearance=`, `--tab=`.
- Android (12.12.2026): Die Einkaufsliste heißt jetzt „Korb“ (Betreiberentscheidung, Wortliste in
  `docs/BRANDING.md`). Tab „Korb“, „In den Korb“ (TalkBack: „In den Korb legen“), „Aus dem Korb nehmen“,
  „Meine Körbe“, „Neuer Korb“, „Korb teilen“, „Korb übernehmen“, „Dein Korb ist leer“; ebenso Start, Einführung,
  Hilfe, Plus, Konto, Familie & Gruppen und Datenschutz. Routen und Speicherschlüssel bleiben. Die Zahl am Tab
  zählt verschiedene Artikel wie „4 Artikel“ auf Start, nicht mehr die Summe der Mengen (ebenso in „Meine Körbe“).
  App-Rundgang und Play-Screenshots tippen auf „Korb“.
- Website (12.12.2026), passend zu den Apps: Tabs Start · Suche · Angebote · Korb · Profil; „Korb“ statt „Liste“
  überall. Start ohne große Überschrift und Einkaufsplan, dafür „Angebote in deiner Nähe“ und „Zuletzt angesehen“.
  Suche mit „Zuletzt gesucht“, aufklappbarem Filter, Filter-Chips und Umschalter Kacheln ↔ Liste; neuer Tab
  Angebote mit Märkte-Menü. Hinweise als kleine Karte statt Streifen. Korb (Plan oben, Artikel darunter) und Profil
  (Konto, Plus, Symbolzeilen, Unterseiten mit Zurück) aufgeräumt. Info-Seite: ganz Deutschland, zwei Apps (bald),
  Aussagen zu Konto, Werbung und Preisalter richtiggestellt; unbenutzte Produktbilder aus `web/public` entfernt.
- Organisation (Betreiberentscheidung 12.12.2026): feste Arbeitsbereiche Zentrale, Website, Apps & Domain,
  Marketing, Monetarisierung und Steuer mit einem koordinierenden Chat; Regeln und Meldeweg in `docs/KOORDINATION.md`
  und `AGENTS.md`. Orca-Projekt heißt jetzt „Korblo“ (Ordner bleibt `Preisfuchs`).
- Basics-Bilder realistischer (nach Kritik des Betreibers, mit Agents erarbeitet): neue Prompt-Vorlage als
  Shopfoto-Beschreibung (Reinweiß, gerichtetes Licht, Schrift als Teil eines gedruckten Designs), Packungen wie im
  deutschen Handel (Giebelkarton, Butter von oben, geschlossener Eierkarton mit Banderole, hoher Joghurtbecher,
  flache Quarkschale). Pilot mit Milch, Butter, Eiern, Joghurt, Quark.
- Basics mit Etikett: Butter („Butter 250 Gramm“), Eier (10 sichtbar, „Eier aus Bodenhaltung“), Naturjoghurt
  (blauer Deckel, „3,5 % Fett“) und Magerquark freigegeben (Lauf auf Kaggle, je ein winziges ® wegretuschiert).
  Sahne neu als „Sahne 30 % Fett 200 Gramm“, weil „Schlagsahne“ immer als „Schlogsahne“ kam.
- Täglicher Preis-Lauf: Pillow in backend/jobs/requirements.txt, der Test der Bild-Veröffentlichung brach
  dort seit 10.12. mit „No module named PIL“ ab.
- KI-Bilder auf Kaggle wahlweise mit Z-Image-Turbo (Feld „model“ im Workflow AI packshots, nur Basics):
  Ausweichweg für Basics-Etiketten, wenn der eigene PC aus ist. Z-Image rechnet auf T4/P100 in bf16, in fp16 kamen
  nur schwarze Bilder heraus; dort mit 768 statt 1024 px, sonst reicht der Grafikspeicher nicht.
- iPhone: Versionsnummer automatisch aus App Store Connect (offene Version oder +1 nach Freigabe, neue Version
  wird angelegt); größere Sprünge über das Feld „version“ im Workflow iOS TestFlight.
- iPhone: erster TestFlight-Build hochgeladen (1.0.0, Build 261211.2009); Signierung über API-Zertifikat
  und App-Store-Profil, ohne registriertes Gerät.
- Android-Darstellung auf allen Geräten (11.12.2026): Symbole werden mit größerer Systemschrift nicht mehr
  abgeschnitten; Schrift wächst höchstens 1,25-fach (Überschriften 1,1-fach). Hell/Dunkel-Umschalter,
  Profil-Kacheln, Einstellungszeilen, Kategorien und der Standort-Chip oben brechen nicht mehr mitten im Wort um.
- Standort nur noch über „PLZ oder Ort“ plus Umkreis oder „Ungefähren Standort verwenden“ (Android, Onboarding und
  Einstellungen); keine Straße mehr. Klappt der Geocoder des Geräts nicht, nimmt die App den Mittelpunkt der
  Filialen dieser PLZ. „Standort & Radius“ speichert jede erfolgreiche Suche sofort; ohne Standort zeigt die
  Startseite „PLZ eingeben“ statt leerer Reihen.
- Basics mit Etikett: Vollmilch 3,5 % und fettarme Milch 1,5 % (Kuh, Fettangabe, „1 Liter“) freigegeben (regen34,
  Prägeschrift auf der Lasche wegretuschiert). Butter, Eier, Joghurt, Quark und Sahne fielen durch („250 g.“,
  „Naturjoghurt,“, ®, „10 Stuck“, „Schlogsahne“): Soll-Text jetzt „250 Gramm“, „10 Eier“, Joghurt mit „3,5 % Fett“,
  Zeilen einzeln benannt statt mit Kommas, kein ®; `label_check` lehnt fremde Satzzeichen und Zeichen ab.
- Bilder nur noch aus der Datenbank (Betreiberentscheidung 11.12.2026): Website, Android- und iPhone-App bringen
  keine eigenen Produktbilder mehr mit. Die 70 Basics-Bilder liegen in der neuen Tabelle `basic_images`
  (Migration `20261211200000_basic_images.sql`, Bilder im Bucket `packshots`), freigegeben über
  `data/basic_images.json` und eingespielt von `publish_packshots.py` (läuft jetzt auch nach jeder Migration);
  die bisherigen Bilder liegen im Release `packshots-basics-20261211`. Entfernt: `web/public/ki-basics`,
  `mobile/assets/images/ki-basics`, `KIBasics.xcassets`, `scripts/install_basic_images.py`, die lokale
  Fotoliste `data/article_images.json`, fest hinterlegte Unsplash- und Open-Food-Facts-Fotos, der
  Bild-Zwischenspeicher im Browser und die Open-Food-Facts-Bildsuche aus dem Browser. Die Startseite holt ihre
  Basics-Bilder ebenfalls aus der Datenbank. Ohne Bild zeigt jede Karte die Schrift-Kachel.
- Produktinfos für rund 25.000 Barcode-Artikel (11.12.2026): `off_details_agent.py` liest monatlich den
  Open-Food-Facts-Export (Parquet, ODbL) und schreibt Bezeichnung, Zutaten, Nährwerte, Allergene und Spuren in
  `off_products` (Migration `20261211180000_off_product_details.sql`, RPC `apply_off_details`, Workflow
  `off-details.yml`). Live: 22.120 mit Zutaten, 6.645 mit Bezeichnung. Website, Android-App und iPhone-App zeigen
  im Produktblatt „Produktinfos“ (Nutri-Score, Siegel, Nährwerte je 100 g/ml, Zutaten, Allergene, Spuren, Hinweis
  „Angaben ohne Gewähr“).
- Doku: `docs/DATENQUELLEN_UND_HAENDLER.md` erklärt Offerista/ShopFully und Bonial (kaufDA) und enthält
  Anfrage-Entwürfe für eine Daten- und Prospektpartnerschaft.
- Website: Schrift-Kachel für Artikel ohne Foto (Betreiberentscheidung 11.12.2026). Statt des bloßen
  Kategorie-Symbols zeigen Produktkarte, Produktblatt und Katalogkarte ein Etikett mit Marke, Name (ohne
  doppelte Marke) und Packung auf der Kategoriefarbe (`ProductTile`, `tileLines`); dekorativ, für Screenreader
  verborgen. Android-App und iPhone-App genauso (`ProductImage` → `TextTile` bzw. `ProductTileText`). Damit hat jeder Artikel mit Preis ein Bild, bis ein geprüftes Foto da ist.
- KI-Basics mit Etikett wie im Laden, ohne Marke (Betreiberentscheidung 11.12.2026): `BASIC_LABELS` in
  `ai_packshots.py` gibt je Basic den Text auf der Packung vor (z. B. „Vollmilch, 3,5 % Fett, 1 Liter“); der
  Kernel schreibt ihn ins Motiv und prüft die Abschrift Wort für Wort (`label_check`: fehlende, falsche und
  fremde Wörter). Erster Probelauf mit Milch, Butter, Eiern (10 Stück), Naturjoghurt, Magerquark, Sahne.
- Bilder: 4 neue Prospekt-Markenartikel (Bihun-Suppe Indonesia, Delverde-Pasta, Ristorante-Pizza, Harry Sammy's)
  zeigen das geprüfte Bild desselben Katalogartikels (gleiche Marke, Sorte und Packung, int6).
- KI-Bilder: Markenware ohne erkannte Marke (Cola, Bier, Schokolade und Riegel, Fruchtgummi, Kekse und Waffeln,
  Chips, Eis, Kaffee, Kakao) zeigt kein neutrales Bild mehr, sondern den Platzhalter (`publish_packshots.brand_goods`
  nach Unterkategorie bzw. Name; Nüsse, Trockenobst und Obstchips bleiben).
- Basics: Markenware ist kein Basic mehr (Betreiberentscheidung 11.12.2026). Cola, Cola zero/light, Fruchtgummi,
  Pils, Schokolade, Butterkekse, Chips, Eiscreme, Röstkaffee, Kaffeebohnen und Backkakao sind aus den Basics
  entfernt (81 → 70 Typen; Migration `20261211160000_markenwaren_keine_basics.sql`), samt KI-Bildern in Web,
  Android und iPhone. Ihre Angebote kommen weiter über kaufDA, jetzt als Markenartikel (Suchbegriffe in
  `data/kaufda_queries.json`). Startliste und Beispiel-Favoriten der App nehmen Eier statt Kaffee.
- Packungen (Betreiberentscheidung 11.12.2026, ersetzt die vom 10.12.): Kästen und Mehrfachpackungen zeigen immer
  ihre Aufteilung („6 × 1 l“, „12 × 1 l“, „20 × 0,5 l“, „6 × 1,5 l“), nie „6 l (Kasten)“ oder „2 l
  (Mehrfachpackung)“; ohne eindeutige Aufteilung die übliche Kastenform. Bestehende Angebote zieht der nächste
  kaufDA-Lauf nach (`relabel_existing`).
- Packungen bei jedem Produkt, nicht nur Prospekt-Angeboten: gemeinsame Regel `backend/jobs/pack_labels.py` für alle
  Importe („340 g (4 x 85 g)“ → „4 × 85 g“, „9l“ Wasser → „6 × 1,5 l“, „7,92 l“ Beck's → „24 × 0,33 l“); Workflow
  „Relabel packages“ zieht den Bestand nach. „Erdbeere“ und „Himbeere“ gelten nicht mehr als Bier.
- Doku: `docs/DATENQUELLEN_UND_HAENDLER.md` (Händlerdaten, andere Quellen, Geld mit Händlern).
- Prospekt-Angebote: Die Packungsgröße aus dem Grundpreis muss den Grundpreis genau ergeben. Lidl Coca-Cola für
  3,99 € (2,02 €/l) ist 6 × 0,33 l, nicht 2 l.
- Basics (Web, iPhone): Ist ein Preis umgerechnet, steht die echte Packung mit ihrem Preis dabei („Coca-Cola
  (2 l für 1,49 €)“ neben 0,75 € je 1 l), wie in der Android-App.

- iPhone: Sicherheits- und Store-Prüfungen. Vor jedem TestFlight-Upload prüft der Build Manifest,
  Verschlüsselungsangabe, ATS und Schlüssel; `security.yml` hat einen Job `ios` (mobsfscan, osv-scanner auf den
  Swift-Paketen, Abgleich der Required-Reason-APIs); Skill `app-store-review` übernommen. Manifest nennt jetzt
  auch FileTimestamp (C617.1, Dateigröße beim Storage-Upload von supabase-swift); supabase-swift 2.55.8.
- Plus: Testphase mit Plus für alle angemeldeten Konten bis zur Bezahlschranke (`public.plus_open_phase`,
  Workflow „Plus grants“ → `testphase-an`/`testphase-aus`); seit 11.12.2026 an. Web und Android zeigen „Testphase“.
- iPhone: Anleitung für den App-Store-Release (`docs/APP_STORE_RELEASE.md`) mit Store-Texten,
  Datenschutz-Etikett, Altersfreigabe und Prüfer-Notiz; App-Version jetzt 1.0.0.
- Bilder: 3 Markenartikel ohne ausgewähltes OFF-Vorderseitenfoto zeigen ein anderes hochgeladenes Foto
  (Goldähren Dinkelkrüstchen, Kornmühle Mehrkornbrot, ja! Puderzucker).
- Bilder: 6 Markenangebote ohne Barcode zeigen das geprüfte Bild desselben Katalogartikels (Pfanni, Oro di Parma,
  Milbona Gouda, Bifi Tasty Bites, Chio Dip!, Hawesta).
- Bilder: 4 weitere andere OFF-Fotos desselben Produkts (Herta Finesse, Abraham Landschinken, Choco Crossies,
  Balconi Rollino); 72 Produkte mit Ersatzfotos geprüft.
- Bilder: erste Basics mit Z-Image-Turbo (Kokosmilch-Dose, Quarkbällchen im Beutel, Weißwein) ersetzen ältere
  FLUX-Fassungen; Datenquellen-Seite (Web, Android, iPhone) nennt das zweite offene Bildmodell.
- Bilder: Freeway Cola zeigt jetzt ihre Markendose (KI-Nachbau aus pc-marken5, Kunstschrift und Schein-Siegel
  unten wegretuschiert) statt der neutralen Dose (Hinweis des Betreibers 11.12.2026).
- Bilder: 18 weitere geprüfte Open-Food-Facts-Fotos für Markenartikel mit Barcode (Kinder Riegel, Jever Fun,
  Zott Monte, Gustavo Gusto, Milbona Süßrahmbutter …); 185 bisher ungeprüfte Fotos durchgesehen.
- Bilder: 9 Markenartikel zeigen ein anderes echtes Open-Food-Facts-Foto desselben Produkts, weil das
  Vorderseitenfoto abgelehnt war (Edeka Bio Kokosmilch, Karina Alpenrahm, Lord Nelson, Gut Bio Vanille …).
- Bilder: KI-Nachbauten von Markenpackungen scheitern fast immer an kleiner Schrift (marken2/3: 1 von 109
  fehlerfrei, Vly High Protein); weitere Markenläufe gestoppt, Schwerpunkt jetzt echte Open-Food-Facts-Fotos.
- Bilder: 99 geprüfte echte Open-Food-Facts-Fotos für Handels- und Herstellermarken mit Barcode
  (Milbona, ja!, Gutes Land, Mondo Italiano, Biscoteria …), vier Prüfer plus eigene Sichtprüfung;
  abgelehnt u. a. aufgestempelte Daten, Regale, Hände, angeschnittene Packungen (298 geprüft).
- Bilder: Handelsmarken sind jetzt Markensachen (Betreiberentscheidung 11.12.2026 mittags, nach
  „Freeway Cola“ mit neutraler Dose). Neutrale KI-Bilder nur noch für Basics ganz ohne Marke (Obst,
  Gemüse, Brot von der Theke …); Artikel mit Handels- oder Herstellermarke, auch nur im Namen, zeigen ihr
  Markenbild (KI-Nachbau oder geprüftes Foto) oder vorerst einen Platzhalter. Markenliste in
  `data/handelsmarken.json` ergänzt (Feine Welt, Bio Bio, Froop, Kosmonaut, Starbucks u. a.).
- Android-App: KI-Bilder der Standardprodukte kommen bei Änderungen von korblo.de
  (`ki-basics/manifest.json` mit Prüfsummen, `mobile/src/lib/ki-basic-images.ts`); eingebaute Bilder
  bleiben Ersatz ohne Netz, entfernte Bilder verschwinden. Neue oder getauschte Basics-Bilder brauchen
  damit keine neue App-Version mehr (Betreiberwunsch 10.12.2026).
- korblo.de läuft seit 10.12.2026 über Cloudflare (Sicherheits-Header, `docs/CLOUDFLARE.md`);
  Datenschutzerklärung um Cloudflare ergänzt.

- Android-App fragt nur noch den ungefähren Standort ab (Betreiberentscheidung 10.12.2026, ohne GPS;
  PLZ und Ort werden ausgefüllt, die Straße nicht mehr). Mikrofon, Overlay und alter Speicherzugriff
  entfernt (Ergebnis der Play-Richtlinien-Prüfung, `docs/STORES.md`). Datenschutzerklärung angepasst.
- Paket-Lücken behoben: npm-Updates in `mobile/` (cross-spawn, ws, node-forge, terser u. a.),
  Untergrenzen für anyio, certifi, idna im Backend; verbleibende Werkzeug-Funde mit Ablaufdatum in
  `osv-scanner.toml`.

- Sicherheit und Store-Regeln (10.12.2026): wöchentlicher Ablauf `security.yml` (gitleaks, osv-scanner,
  Semgrep CE, zizmor, OWASP-ZAP-Scan von korblo.de, Supabase Security Advisor); Dependabot auch für
  `mobile/`; Projekt-Skills `play-policy-insights` (Google) und fünf Expo-Skills in `.claude/skills/`.
  Upload-Schlüssel der Android-App als GitHub-Secret eingetragen, erster signierter Build für den
  internen Play-Test.

- KI-Bilder für Artikel ohne eigenes Bild (10.12.2026, Migrationen `20261210000000_article_packshot_links.sql`
  und `20261210010000_neutral_packshots.sql`, Betreiberentscheidungen vom 09.12.2026):
  - Angebote ohne Barcode oder über mehrere Sorten können das freigegebene KI-Bild eines passenden Produkts
    zeigen (`data/ai_packshot_links.json`, reason `gleiches_produkt` oder `sorte`).
  - Artikel ohne Marke (Obst, Gemüse, Frischware) bekommen neutrale KI-Bilder ohne Marke und ohne Foto-Vorlage
    (`data/neutral_packshots.json`, reason `neutral`); Urheber Korblo, im iPhone „Bild: Korblo“.
  - Alle 81 Grundprodukte (Basics) haben jetzt ein KI-Bild (12 neue, 6 davon im zweiten Anlauf).
  - Markenprodukte, bei denen kein fehlerfreies KI-Bild gelingt, bekamen zunächst ebenfalls ein neutrales Bild
    (10.12.2026, seit 11.12.2026 nur noch Handelsmarken; vom Neuversuch schwieriger Artikel bestanden nur 2 von 325 die Sichtprüfung). Ein späteres
    eigenes KI-Bild geht vor. Zugeordnet sind 1159 Artikel zu 670 Motiven, darunter alle Prospekt-Angebote;
    die Verknüpfungen werden aktiv, sobald das Motiv geprüft und freigegeben ist.
  - Bilder passen zur angebotenen Packung (Betreiberwunsch 10.12.2026, nach einem 2-l- und einem 12-l-Cola-
    Angebot mit dem Bild der 0,33-l-Flasche): ein KI-Bild einer anderen GTIN nur bei gleicher Größe (±15 %,
    g und ml gleichwertig), sonst ein Ersatzmotiv; Getränke-Motive nach Behälter und Größe (Kasten
    20 × 0,5 l, 24 × 0,33 l, 2-l-PET, Milch im Karton), Mehrfachpackungen mit mehreren Einheiten.
  - Katalog: Angebote ohne Barcode zeigen ihre eigene Packungsgröße statt der Standardgröße ihres
    Produkttyps (Beck's-Kasten „10 l“ statt „0,5 l“; Migration `20261210020000_article_package_size.sql`).
  - Packungsangaben der Prospekt-Angebote, für alle Produkte (Betreiberentscheidung 10.12.2026): die
    Aufteilung steht da, wenn sie eindeutig ist (Name nennt „6 x 1,5 l“ oder „4er“; Getränke-Kasten
    „24 × 0,33 l“, Bierkasten „20 × 0,5 l“, Corona „6 × 0,355 l“, Weinpaket „6 × 0,75 l“), sonst
    „12 l (Kasten)“ bzw. bei Bier „2 l (Mehrfachpackung)“. kaufDA nennt die Aufteilung nicht, darum wird
    nichts erfunden; Größen, die es als einzelne Flasche oder als Fass gibt, bleiben stehen. Ältere Angebote
    mit krummen Mengen („7,931 l“, „3,993 kg“) werden bei jedem Lauf nachgezogen (`relabel_existing`). Die
    Rundung nimmt jetzt die nächste übliche Größe (195 g blieb vorher nicht 195 g, sondern wurde 190 g). Nur der
    Text ändert sich, Mengen und Artikel-IDs bleiben gleich.
  - Neutrale Bilder zeigen das Produkt wie im Laden (Betreiberentscheidung 10.12.2026): in schlichter
    Verkaufsverpackung ohne Marke und Aufdruck (Fleisch und Fisch in schwarzer Schale mit Folie, Aufschnitt
    in flacher Klarsichtpackung, Joghurt im weißen Becher, Brot im Beutel), nicht angerichtet auf Teller oder
    Brett. 626 Motivbeschreibungen umgestellt; Hackfleisch und Weißfischfilet sind schon getauscht.
  - Bilder passend zu Anzahl und Menge: 14 neue Motive (Eier 12/15 Stück im Karton, Kartoffeln im Netz und
    im Sack, Orangen im Netz, Hundefutter-Sack, Doppelpack-Pizzen, 7 Waffeln, 7 Roggenbrötchen, 6 Mini-Rollen,
    Wasser 9 × 0,5 l und Kasten 12 × 0,75 l); 28 Artikel neu zugeordnet (z. B. 10er-Eier zeigten sechs Eier).
  - `local_packshots.py run --after LAUF`: der PC startet einen Lauf selbst, sobald der vorige fertig ist.
  - Neutrale Bilder nur noch für Basics (Betreiberentscheidung 11.12.2026): Artikel ohne Marke und mit
    Handelsmarke (Milbona, ja!, K-Classic, Gut & Günstig …, Liste `data/handelsmarken.json`). Herstellermarken
    zeigen nur ein fehlerfreies Markenbild (KI-Nachbau, sonst ein gutes Foto aus Open Food Facts), bis dahin
    einen Platzhalter; `publish_packshots.py` überspringt bei ihnen neutrale Verknüpfungen (614 von 1159),
    auch wenn die Marke nur im Namen eines Angebots steht („Pepsi“, „Monster Energy …“).
    Gebraucht werden damit 366 statt 675 neutrale Motive.
  - Erste neutrale Bilder im Stil „wie im Laden“ live: 104 aus dem Lauf regen20 (672 geprüft, davon 363 für
    Basics; streng aussortiert u. a. offene Tüten, zu kleine Flaschen, falsche Anzahl). Vier ältere,
    angerichtete Bilder (Garnelen, Trauben, Graved Lachs, Himbeeren) sind entfernt, bis sie neu gelingen.
  - Weitere 94 neutrale Bilder live: 84 aus regen21 (260 geschärfte Motive, vier Prüfer und eigene
    Sichtprüfung; u. a. Graved Lachs und Trauben jetzt in Packung) und 10 aus regen22 (neue Motive wie
    Erdbeeren, Rapsöl, Schalotten, Lachsforellenfilet). Damit 200 neutrale Motive freigegeben.
  - 54 weitere aus regen23 (186 zweimal abgelehnte Motive mit einfacheren Packungen neu beschrieben,
    z. B. Hackfleisch 1,2 kg, Burrata, Kimchi, Lasagneplatten); damit 254 neutrale Motive.
  - 49 weitere aus regen24 (133 dreimal abgelehnte Motive vereinfacht: schlichter Karton mit Fenster, Schale mit
    Folie), z. B. Zitronen im Netz, Fischstäbchen, Honig, Tzatziki, Spekulatius; damit 303 neutrale Motive.
  - 15 weitere aus regen25 (84 viermal abgelehnte Motive: Ware über kleines Fenster oder typische Packungsform
    erkennbar, z. B. Mettwurst in roter Hülle, Rotwein, Bierkasten, Knoblauch im Netz); damit 318 neutrale Motive.
  - Markenbilder aus echten Fotos (11.12.2026): geprüfte Vorderseiten-Fotos aus Open Food Facts
    (CC BY-SA 3.0) stehen in `data/off_photos_approved.json`; eine Freigabe gilt nur, solange Open Food Facts
    genau dieses Foto liefert (`publish_packshots.py`, `off_products_agent.py`). Von 263 Fotos für
    Markenartikel ohne Bild bestanden 78 die Prüfung (ganze Vorderseite, richtige Sorte und Größe, scharf,
    ohne Hand, Regal oder Preisaufkleber); dazu die 115 schon früher geprüften.
  - Angebote ohne Barcode zeigen auch ein echtes Foto (Migration `20261211010000_linked_off_photos.sql`):
    Eine Bild-Verknüpfung auf eine GTIN ohne fehlerfreies KI-Bild zeigt deren geprüftes
    Open-Food-Facts-Foto (`article_packshot_links.photo_gtin`, Wahl in `publish_packshots.link_target`).
    Sofort 22 Angebote mehr mit Bild; 17 weitere Markenangebote (Coca-Cola 2 l, Hellmann's, M&M's …) sind
    jetzt dem passenden Katalogprodukt zugeordnet.
  - Ist das Vorderseitenfoto abgeschnitten, unscharf oder mit Hand im Bild, darf ein anderes hochgeladenes Foto
    desselben Produkts freigegeben werden (`backend/jobs/off_photos.py`); `publish_packshots.py` schreibt es
    gleich nach `off_products.image_url`, wenn es bei Open Food Facts noch abrufbar ist. 37 solche Fotos
    freigegeben (damit 237 geprüfte echte Fotos).
  - Markenangebote ohne Barcode dürfen das geprüfte Foto eines passenden Open-Food-Facts-Produkts zeigen, das nicht
    im Katalog steht: `off_products_agent.py` lädt alle Ziel-GTINs aus `data/ai_packshot_links.json`, die Packung
    kommt dann aus der Mengenangabe von Open Food Facts (`publish_packshots.off_package`, ±15 % wie bisher).
    Erste 12 Angebote (Mövenpick, Meggle, Nescafé Gold, Ricola, Halloren, Dallmayr, Actimel, Milka, Leicht & Cross,
    Schogetten, Senseo) mit 11 geprüften Fotos; 21 Fotos geprüft, 10 abgelehnt (Datumsstempel, Hintergrund, Ausschnitt).

- Funktionslücken der Prüfung geschlossen (09.12.2026, Regeln in `docs/SUCHE.md` und `docs/LISTE_PLAN.md`,
  gemeinsame Fälle `data/fixtures/search-cases.json` und `list-plan-cases.json`):
  - Suche in allen drei Apps gleich: Bio mit Siegel (`en:organic`) oder dem Wort „Bio“, Eigenmarke
    (`brand_type = private_label`), „Höchstens 14 Tage alt“ nach Kalendertag in deutscher Zeit und die neue
    Sortierung „Entfernung“ (nächste passende Filiale des gezeigten Preises, bei Netto je Firma; nur mit
    Standort).
  - Web: „Meine Märkte“, dauerhaft im Browser gespeichert. Abgeschaltete Ketten zählen nirgends, auch nicht
    in der Liste.
  - Android: Preise tragen jetzt den Kalendertag in deutscher Zeit (vorher UTC-Datum).
  - iPhone: „Empfohlen“ stellt Artikel ohne Preis nach hinten, wie die anderen Sortierungen.
  - „Auf drei Märkte aufteilen“ mit Plus (Regel 6a): nur wenn es alles abdeckt und mindestens 1,50 € mehr spart
    als die beste Lösung mit weniger Märkten. Web und Android mit Oberfläche (Tipp, Vergleich, Einkaufsansicht
    „Zuerst / Dann / Zuletzt“); ohne Plus nur ein Hinweis im Vergleich. iPhone: nur die Rechnung, noch ohne Plus.

- Preisalarme, Server-Teil (09.12.2026, `docs/PREISALARME.md`, Migration `20261209230000_price_alerts.sql`):
  - Ein Alarm je Artikel oder Basics-Typ, mit oder ohne Wunschpreis; kostenlos 3, mit Plus unbegrenzt.
  - Prüfung sofort beim Anlegen und täglich im Workflow „Price alerts“ (07:45 UTC).
  - Push vorbereitet (`push_tokens`, `register_push_token`, Expo-Versand), aus bis
    `KORBLO_PUSH_ENABLED` = 1.
- Web: Preisalarme und Plus-Grenzen in der Website (09.12.2026, `docs/PREISALARME.md`):
  - Am Produkt (Katalogartikel und Basics) „Preisalarm“: abgemeldet mit Anmeldung, sonst anlegen mit
    optionalem Wunschpreis (Komma oder Punkt), bestehenden Alarm ändern oder löschen.
  - Profil → „Alarme“ (`#alarme`): heutiger Bestpreis mit Datum, Treffer hervorgehoben, „pausiert“ mit
    Plus-Hinweis, Löschen. Neue Treffer gelten beim Öffnen als gesehen; die Zahl steht am Tab und am Profil-Knopf.
  - Gruppen zeigen „2 von 2 Personen · bis 6 mit Plus“ (`my_household_limits()`). Listen außer der ältesten
    sind ohne Plus „Nur lesen – mit Plus wieder bearbeitbar“; Hinzufügen und Ändern nimmt der Korb dann zurück.
    Bei `plus_required` steht ein Link zur Plus-Seite (`#plus`).
  - Plus-Vergleich: Preisalarme gelten nicht mehr als „nur in der App“.
- Android: Preisalarme im Konto und Plus-Grenzen in Gruppen (09.12.2026, `docs/PREISALARME.md`):
  - Angemeldet gelten die Alarme im Konto (`my_price_alerts`): Produkt → „Preisalarm“ mit „günstiger als
    heute (ab X €)“ oder Wunschpreis, neue Seite „Preisalarme“ (Profil) mit Treffern, „pausiert“ und Löschen.
    Lokale Alarme werden nach der Anmeldung einmal ins Konto übernommen; abgemeldet bleibt alles lokal.
  - Treffer aus dem Konto erscheinen unter Mitteilungen und als lokale Mitteilung; Push-Token wird beim
    ersten Alarm angemeldet (`register_push_token`, nur in eigenen Builds mit EAS-Projekt).
  - Gruppen zeigen „2 von 2 Personen · bis 6 mit Plus“; Listen außer der Live-Liste sind ohne Plus nur lesbar.
- iPhone: Preisalarme im Konto (09.12.2026, `docs/PREISALARME.md`), eingebaut in den bestehenden „Preisalarm“:
  - Angemeldet ist der Server maßgeblich: „Preisalarm“ am Produkt (auch Basics) legt den Alarm im Konto an
    (Standard „günstiger als heute“, optional Wunschpreis mit Komma), zeigt Stand und Treffer, ändert und
    löscht. Badges an Karten, Zeilen und im Produkt zeigen Server-Treffer.
  - Gerätealarme werden nach der Anmeldung einmal je Konto hochgeladen (`max_price` = Zielpreis); bei
    `plus_required` bleibt der Rest auf dem Gerät. Abgemeldet bleibt alles wie bisher, mit Hinweis auf die Anmeldung.
  - Neue Server-Treffer kommen als dieselbe lokale Mitteilung wie bei Gerätealarmen (nur mit Erlaubnis, nur bei
    geöffneter App).
  - Profil → „Alarme“: Bedingung, heutiger Bestpreis mit Datum, Treffer hervorgehoben, „pausiert“ mit
    Plus-Hinweis, Löschen; neue Treffer als Badge am Profil, beim Öffnen als gesehen markiert.
  - Neue Seite „Korblo Plus“ (Vergleich kostenlos/Plus, „Bald verfügbar“) für `plus_required`.
  - Push vorbereitet: Nach dem ersten Alarm fragt die App nach Mitteilungen und meldet einen APNs-Token über
    `register_push_token` (`apns`). Ohne `aps-environment`-Berechtigung (noch nicht im Projekt) passiert nichts.
- Plus-Grenzen auf dem Server (09.12.2026, Migration `20261209220000_plus_limits.sql`):
  - Kostenlos 1 Gruppe mit 2 Personen und 1 gemeinsamer Liste, mit Plus 3 Gruppen mit je
    6 Personen und unbegrenzt Listen. Überschreitung gibt `plus_required`.
  - Endet Plus, bleibt alles erhalten, nur die älteste gemeinsame Liste bleibt änderbar.
  - Status für die Apps: `my_household_limits()`. Website und Android zeigen einen Plus-Hinweis.
  - Neuer Workflow „Database SQL check“ (`.github/workflows/db-sql-check.yml`): spielt Migrationen
    und SQL-Tests in einer Transaktion auf der echten Datenbank ein und rollt sie zurück.
- Nacharbeiten zur Prüfung (09.12.2026):
  - Kassenbon: Netto ist überall ein Eintrag. Gesendet wird immer die genaue Firma (`netto_md` / `netto_dansk`):
    aus Hinweisen auf dem Bon, aus der gewählten Filiale oder per Frage „Welcher Netto?“
    (`docs/KASSENBON.md`, Fälle in `data/fixtures/receipt-netto-cases.json`).
  - Android: Der Offline-Preiscache liegt als Datei im App-Ordner (`expo-file-system`) statt in AsyncStorage,
    das ab etwa 2 MB je Eintrag scheitert. Ein alter Cache wird einmal übernommen.
  - Android: Preisalarme zeigen lokale Mitteilungen (`expo-notifications`, Kanal „Preisalarme“) wie auf dem
    iPhone. Kein Push-Dienst. Die Erlaubnis wird erst beim Einschalten erfragt; Nachtruhe gilt; keine
    Mitteilung für Beispielpreise. Datenschutztexte angepasst.
  - Web: Der Overpass-Ersatz für Filialen folgt `data/chains.json` wie Android und Backend. „Aldi“ allein wird
    nicht mehr zu Aldi Süd; „Netto“ ohne Wikidata gilt wie im Backend als Netto Marken-Discount.
  - Daten: Alte Open-Prices-Zeilen nach derselben Regel wie der Import korrigiert (Migration
    `20261209210000_open_prices_price_checks`): 40 Streichpreise mit ≥ 50 % Rabatt entfernt, 1 Grundpreis neu
    berechnet. Die alten Werte stehen intern in `raw_payload.price_checks`.
  - GitHub: Neuer Workflow „Android checks“ (Typprüfung, Lint, Jest) für `mobile/` und die geteilten Daten.
  - Web: Basics-Karten zeigen Preis und Datum immer aus demselben Angebot. Vorher stand bis zum Laden der
    Angebote der niedrigste Preis der Übersicht neben dem neuesten Datum.
  - Datenschutzerklärung: Anmeldung mit Apple steht nicht mehr drin; Android blendet den Knopf aus, bis die
    Apple-Services-ID in Supabase eingerichtet ist.
  - Produktnamen: HTML-Zeichen aus den Quelldaten werden aufgelöst statt abgeschnitten
    (`&quot;the Simpsons&quot;` → `the Simpsons`), Anführungszeichen bleiben paarig. 59 Katalognamen mit dem
    Workflow „Clean catalog names“ neu geschrieben.

- kaufDA-Produkte sauberer (09.12.2026, nach Stichprobe der ersten 103 neuen Angebotsprodukte):
  - Kategorie: Eindeutige Marken bestimmen die Hauptkategorie (Lindt → Süßes statt Milch). Neue
    Produktwörter in `data/categories.json`: Lindor, Giotto, Mon Chéri, Lachgummi, Filterkaffee,
    Panettone, Zottarella, Pommersche, Teewurst.
  - Größen aus dem Grundpreis: Kästen und runde Werte statt „7,973 l“ oder „3,993 kg“.
  - Namen: Herkunftskürzel auch mitten im Namen („Dtsch./span.“, „Norweg.“), doppelte Namen
    („Clementinen Clementinen“), „Lay's“ statt „Lay-S“, „Whiskas mit Huhn“.
- kaufDA-Angebote ohne Produkttyp (09.12.2026, `backend/jobs/kaufda_offers_agent.py`,
  `docs/KATALOG_IMPORT.md`): Bisher blieben je Lauf nur ~66 Angebote übrig, weil alles ohne Basics-Typ wegfiel.
  - Jedes Angebot mit erkennbarer Packung wird übernommen. Typ-Angebote bleiben unverändert am Typ.
  - Andere hängen an einem geprüften GTIN-Artikel mit gleichem `family_key` und gleicher Größe (mit Bild),
    sonst an einem neuen Produkt `offer_<hash>` mit einem gemeinsamen Artikel für alle Ketten.
  - Verworfen werden: ohne Packung, „ab …“-Preise, unplausible Mengen, Nicht-Supermarktware.
    Größen werden nie geraten.
  - Aldi-Süd-Grundpreise („kg-Preis 9.98“) werden jetzt gelesen. Neue Rundungsgrößen 6, 9 und 12 l.
  - 20 breite Suchbegriffe in `data/kaufda_queries.json`. Budget 950 Seiten je Lauf, geplant 855.
    Workflow-Zeitlimit 80 Minuten.
  - Bericht mit `typed`, `untyped`, `matched_catalog`, `new_products` und `dropped` je Grund.
- Partnerfeeds (09.12.2026, `docs/PARTNERFEEDS.md`): Import für Produktfeeds von Awin-Programmen
  (`backend/jobs/partner_feed_agent.py`, Workflow „Partner feeds“ täglich, Einstellungen
  `data/partner_feeds.json`).
  - Formate: Awin-CSV (Komma/Tab/Pipe, gzip) und JSON Lines im Google-Format. Die Spalten werden per
    Konfiguration zugeordnet.
  - GTIN-Abgleich mit dem Katalog, neue Artikel abschaltbar (`create_articles`).
  - Stabile Preis-IDs. Nicht mehr gelistete Artikel gelten nur bis gestern.
  - Feed-URL nur als GitHub-Secret, nie im Bericht.
  - REWE Lieferservice, Picnic, myTime.de und Flaschenpost sind vorbereitet, aber ausgeschaltet.
  - Eigene Online-Händler mit `retailers.channel = 'online'` (Migration `20261209200000_online_shop_retailers`).
    Die Preise bleiben nicht öffentlich, bis die Apps Online-Shops getrennt von Märkten zeigen.
  - Den Partnerlink speichert der Import nur intern.
- Restliche Prüfbefunde (09.12.2026, drei Wellen):
  - Alle drei Plattformen:
    - Eine Farbpalette und eine Begriffsliste: Liste, „Auf die Liste“, Automatisch, „Gerade beobachtet“,
      Mitteilungen.
    - Gemeinsame Ketten-Tabelle `data/chains.json`. Aldi Nord und Süd sowie die beiden Netto sind getrennt.
    - Gleiche Listenrechnung mit gemeinsamen Testfällen.
    - Gleiche Filter, Sortierung und Umkreis-Stufen.
    - Teilen als `https://korblo.de/app/?cart=…`; das iPhone kann jetzt teilen.
    - Datum auch an „Vergleichbar: … ab …“.
    - Vollständige Datenquellen-Seiten, Hilfe-Kontakt `support@korblo.de`.
  - iPhone:
    - Seitenfarbe auf allen Screens. Warme, lesbare Warn- und Fehlerfarben.
    - „Automatisch“ wirkt ohne Neustart.
    - Deutsche System-Texte, Startbild in der Seitenfarbe.
    - PLZ und Umkreis filtern die Preise.
    - Offline-Start mit den zuletzt geladenen Preisen. Neu geladen wird erst nach 30 Minuten.
    - Entfernen von der Liste ist eindeutig.
  - Android:
    - TalkBack-Rollen und Tippflächen ab 48 dp.
    - Tab-Leiste in Korblo-Farben, dunkler Splash.
    - Kein Hängen beim Start: Zeitlimits für Preise und GPS.
    - Öffnungszeiten je Tag mit Feiertagen. Route über Google Maps. Keine feste Region.
    - Zurück-Taste verlässt die Favoriten.
    - Anzeigen-Platz außerhalb der Preisliste.
  - Web:
    - Dunkelmodus geschliffen: Blätter, Bild-Teller, Fokusringe, Platzhalter, Browserleiste.
    - Korb auch auf dem iPad quer erreichbar. Filter am Handy hinter „Filter (n)“.
    - Suche mit Relevanz, Umlauten und einem Tippfehler.
    - Grundpreis-Sortierung nur je Einheit.
    - Jede Karte zeigt genau eine Beobachtung.
    - Fehlerseite statt weißer Seite.
    - Datenschutzerklärung neu (Stand 09.12.2026).
  - Import: Ein falscher Grundpreis wird neu gerechnet oder weggelassen. Bei ≥ 50 % Rabatt fällt der Streichpreis
    weg (`backend/jobs/price_checks.py`).
- Kassenbon-Scan in allen drei Apps (09.12.2026, Vertrag `docs/KASSENBON.md`, Screen-Plan Nr. 24): Nur angemeldet.
  Foto aufnehmen oder wählen, Texterkennung auf dem Gerät, Wörter werden per gemeinsamer Regel zu Bonzeilen
  „NAME … PREIS A“ zusammengefügt (nach vertikaler Überlappung, links nach rechts; Tests in jeder App). Erst
  „Bon prüfen“ schickt den Text an `receipt_preview`. Prüfansicht mit Kette (Pflicht), Filiale (optional),
  Kaufdatum (höchstens 30 Tage), Positionen mit vorausgewähltem Artikel (Score ≥ 0,6 oder bestätigte Zuordnung),
  Ändern per Vorschlag oder Katalogsuche, Weglassen, „Nicht übernommen (n)“ und Hinweis, dass Preise vor dem
  Erscheinen geprüft werden. Danach Foto-Upload in `receipt-photos` (JPEG ≤ 3 MB, bei erneutem Senden
  wiederverwendet), `submit_receipt` und deutsche Fehlertexte (`rate_limited`, `duplicate`, `photo_*`,
  `invalid_field:…`, `login_required`). Web: Dialog aus „Preis melden“ und Produktblatt, tesseract.js 5.1.1 lädt
  erst beim Scan von jsDelivr (CSP in `web/app/index.html` auf genau diese Pfade, `wasm-unsafe-eval` und `blob:`
  erweitert). Android: Route `/kassenbon` aus „Preis melden“, Google ML Kit über
  `@react-native-ml-kit/text-recognition` 2.0.0 (neue Abhängigkeit, Lockfile ergänzt); in Expo Go nur ein Hinweis.
  iPhone: `ReceiptScanScreen` aus dem Produktblatt, Apple Vision und Dokumentscanner, reine Logik in PreisfuchsKit
  (`ReceiptLineGrouper`, `Receipt`, `ReceiptHTTP`) mit Tests.
- Kassenbon-Scan, Server (09.12.2026, Plan `docs/KASSENBON_PLAN.md`, Vertrag `docs/KASSENBON.md`): Migration
  `20261209190000_receipts.sql` mit `receipts`, `receipt_items`, `receipt_aliases` (RLS: nur eigene Bons lesen,
  schreiben nur per RPC) und privatem Bucket `receipt-photos`. `receipt_preview(lines)` erkennt Kette, Kaufdatum
  und Positionen (Menge, Gewicht, Rabatt, Storno; ohne Pfand, Summe, Zahlung, Steuer) und schlägt je Position bis
  zu drei geprüfte Artikel vor (bestätigte Zuordnungen der Kette zuerst, dann pg_trgm über einen neuen Index).
  `submit_receipt` prüft Datum (höchstens 30 Tage), Foto im eigenen Ordner, Preise und Artikel (10 Bons/Tag).
  Betreiber prüft mit `backend/jobs/review_receipts.py`; angenommene Positionen werden Preisbeobachtungen
  (Quelle „Kassenbon“, Kaufdatum, Filiale; immer der Regalpreis vor Rabatt, Coupons zählen nicht). Bonfotos löscht
  `report_photo_cleanup.py` wie die anderen Belegfotos. Zeilenregeln auch in Python
  (`backend/jobs/receipt_lines.py`) mit Tests an Lidl-, Aldi-, REWE- und Edeka-Bons und Abgleich der SQL-Muster.
- Prüfung aller Versionen, „Zuerst beheben“ (09.12.2026). Web: Ein geteilter Korb ersetzt den eigenen nicht mehr
  stillschweigend (zurückholen, zusammenführen oder behalten). Basics-Karten zeigen dieselben Angebote wie das
  Produktblatt (Preis, Marktanzahl, Datum). Bei unterschiedlichen Packungsgrößen wird nach Grundpreis
  verglichen. Impressum, Datenschutz und Support haben einen Dunkelmodus. Android: Tabs, Filter-Sheet und
  Plus-Seite liegen nicht mehr unter Status- und Navigationsleiste. Die Karte erscheint nur mit
  Google-Maps-Schlüssel (`GOOGLE_MAPS_ANDROID_API_KEY`), sonst eine Fläche statt eines Absturzes. Der
  Standort-Text ist wahr (Koordinaten gehen an den Korblo-Server). „Standort später einrichten“ löscht keine
  Einstellungen mehr. Demo-Preise zählen bei echten Preisen nicht in Summe und Empfehlung. Der Preisverlauf
  zeigt echte Tageswerte. Das Impressum steht vollständig in der App, mit Links zu korblo.de. iPhone: „Konto
  löschen“ im Profil, `PrivacyInfo.xcprivacy`, Links zu Impressum, Datenschutz und Support. Preis melden
  sucht Filialen auf dem Server statt einer abgeschnittenen Liste. Haupt-Buttons sind im Dunkelmodus lesbar.
  Unlesbare gespeicherte Listen werden vor dem Überschreiben gesichert. Das Datum steht nur als „03.12.26“
  unten rechts am Preis.
- Gleiche Produkte zusammenführen (09.12.2026, Web, Android, iPhone): Artikel mit demselben `family_key` und
  derselben Packungsgröße (Menge + Einheit aus `package`, sonst der Größentext) erscheinen in Katalog und Suche als
  eine Zeile, an der Stelle des ersten Treffers; gezeigt wird der Artikel mit Preis, dann mit Bild, sonst der erste.
  Zusammengeführt wird je geladener Menge; „mit Preis zuerst“ und das Nachladen bleiben. Artikel ohne Familie werden
  nie zusammengeführt. Neu im Produktblatt: „Andere Größen“ (z. B. Coca-Cola 0,33 l / 1 l / 1,25 l / 2 l) mit dem
  günstigsten aktuellen Preis je Größe (ohne App- und persönliche Coupons), Grundpreis und Beobachtungsdatum,
  sortiert nach Grundpreis; Größen ohne Preis zuletzt mit „Noch kein Preis“. Antippen öffnet die Größe.
  Logik: `web/src/families.ts`, `mobile/src/lib/families.ts`, `PreisfuchsDomain/ProductFamilies.swift` (mit Tests).
- Suche nach Wortteilen (09.12.2026): „Cola“ fand bisher alles mit den Buchstaben „cola“ irgendwo im Namen
  (Chocolate, Rucola, Agricola). Jetzt muss jedes Suchwort ein Wort beginnen (Cola, Coca-Cola, Colabier) oder ein
  zusammengesetztes Wort beenden (Vollmilch, Mineralwasser, Cherrytomaten); Treffer am Wortanfang stehen vorn.
  Gilt für `catalog_page` (Migration `20261209180000_search_whole_words.sql`, alle drei Apps), die lokale Suche
  in iPhone- und Android-App und „Nur Basics“. Bekannte Grenze: italienische Namen wie „Agricola“ enden auf „cola“
  und erscheinen deshalb ganz hinten.

- Produkte ohne Preis (09.12.2026): Katalogartikel ohne öffentlichen Preis (rund 96 % des Katalogs) sind in allen
  drei Apps sichtbar, aber immer hinter den Artikeln mit Preis (je geladener Menge, sonst alphabetisch). Jede Karte
  bzw. Zeile zeigt „Noch kein Preis“, bei bekanntem Produkttyp „Vergleichbar: Mineralwasser still ab 0,19 € je
  1,5 l“ (öffnet den Basics-Typ) und „Preis melden“ (Android: `preis-melden/[id]`, iPhone: Preis-melden-Blatt mit
  vorausgefülltem Barcode, Web: Korrektur-Dialog als „Preis melden“ mit Art „Preis“). Web „Preise vergleichen“:
  bei einer Suche zusätzlich „Im Katalog, noch ohne Preis“ aus `catalog_page` ohne Doppelte (nicht bei „Nur
  Basics“ und nicht in der Markt-Ansicht). Nutzt `basic_type` und `has_price` aus Migration
  `20261209150000_catalog_has_price.sql`; das Web spart damit die zweite Preisabfrage je Katalogseite.
- Kategorien (09.12.2026, `docs/KATEGORIEN.md`): „Vorratsschrank“ heißt „Kochen & Backen“. Getränke beginnen mit
  „Wasser still“, „Wasser mit Kohlensäure“ und „Wasser mit Geschmack“, dann „Saft & Schorle“ (vorher „Saft &
  Smoothies“). Artikel können in mehreren Gängen stehen (`products.extra_categories`: veganer Käse auch unter Käse,
  Fleischersatz auch unter Fleisch, Pflanzendrinks auch unter Molkerei, Nuss-Nougat-Creme auch unter Süßes);
  Katalogsuche und Kategorie-Zählung berücksichtigen sie. Regeln geschärft (Marken- und Produktwörter vor
  OFF-Tags, Tiefkühlware nach Namen, Kosmetik/Fisch in Wasser/Wasserkefir kein Wasser); Offline-Schätzung:
  „Sonstiges“ 437 → ~146, „Weitere Tiefkühlware“ 287 → ~119. Migration
  `20261209140000_products_extra_categories.sql`, danach „Recategorize catalog“ mit apply.
- Basics (09.12.2026, `docs/BASICS.md`): Mineralwasser getrennt in „still“ (`water_15l`, ID bleibt, alte Listen
  zeigen stilles Wasser) und „mit Kohlensäure“ (`water_sparkling_15l`, Medium zählt dazu); Regeln ohne Wasser mit
  Geschmack, Tafel-/Heil-/Kokoswasser und Kosmetik. Elf neue Alltags-Basics: Margarine, Gouda am Stück,
  Frischkäse, Kaffee ganze Bohne, Apfelsaft, Cola zero/light, Spülmaschinentabs, Zahnpasta, Duschgel, Shampoo
  (81 Typen, kaufDA 675 statt 612 Anfragen je Lauf). Schalter „Nur Basics“ in Web („Preise vergleichen“), App und
  iPhone (Suche), Standard aus. Migration `20261209130000_basics_water_split.sql`; Bildmotive für die neuen Typen in
  `data/basic_image_subjects_todo.json`, bis dahin Kategoriesymbol.
- Produktnamen einfach (09.12.2026): Namen kommen ohne Grundpreis-, Aktions- und Packungstext
  („Coca-Cola 1l = 0,75“ → „Coca-Cola“, „Kinder Riegel 10er + 1 gratis“ → „Kinder Riegel“, „Span. Zitronen“ →
  „Zitronen“) und mit dem Produkt zuerst, dann der Marke („Tomatenpolpa Demeter Campo Verde“, „Popcorn salzig
  Heimatgut“, „Speisezwiebeln gelb, regional“). Markenprodukte wie Duplo, Kinder, Nutella, Coca-Cola und Bier
  behalten die Marke vorn; Markenschreibweisen sind einheitlich (ja!, K-Classic, Gut & Günstig). Regeln zentral in
  `backend/jobs/product_names.py`, genutzt von kaufDA-, Open-Prices- und OFF-Import und dem Preisjob; der
  Originalname bleibt in `automatic_values.source_name`. Bestand: Workflow „Clean catalog names“ (erst Vorschau,
  dann `apply`) mit RPC `apply_article_names`. Einzelfälle korrigiert `data/product_name_overrides.json`.

- Web-App: Layout nach dem Konzept „WebApp“ auf Betreiberwunsch komplett zurückgenommen, wieder die helle Leiste
  links und die helle Kopfzeile wie vorher. Sortieren und die Filter („Nur in meinem Umkreis“, „Höchstens 14 Tage
  alt“, „Auch Artikel ohne Preis“) bleiben und stehen über den Artikeln.
- Web-App: Kontomenü im dunklen Kopf wieder lesbar (Schrift war hell auf Weiß).
- Web-App „Preise vergleichen“: Sortieren (Empfohlen, Grundpreis, Preis, Neueste Beobachtung; Artikel ohne Preis
  hinten) und die Filter aus dem Konzept: „Nur in meinem Umkreis“ (aus = Preise aller Märkte), „Höchstens 14 Tage
  alt“ und „Auch Artikel ohne Preis“. Die Wahl merkt sich der Browser; `/app/#preise` öffnet den Bereich direkt.
- Web-App nach dem Konzept „WebApp“: dunkler Kopf mit Wortmarke, Suche, PLZ, Hell/Dunkel, Konto und „Korb · N“,
  darunter die Bereiche als Reiter (am Handy weiter als Tab-Leiste unten). „Preise vergleichen“ hat drei Spalten:
  Kategorien mit Artikelzahl und Preis-Filter links, Artikel in der Mitte, Korb rechts (schmaler: Korb unter den
  Artikeln; Handy: Kategorien und Filter als Leisten). Die Leiste links entfällt.
- KI-Produktbilder: 487 Artikel live (Höchststand 656; am 10.12.2026 nach einer zweiten, strengeren Sichtprüfung aller Bilder 177 offline genommen: verschriebene Schrift, aufgedruckte Daten und Chargen, Preisaufkleber, leere Flecken statt Siegeln; sie werden neu erzeugt. Vom Neuversuch schwieriger Artikel (325) bestanden nur 2 die Sichtprüfung, vom Lauf regen13 6 von 329; dazu die ersten 9 neutralen Bilder, 12 neutrale Motive mit geschärfter Beschreibung neu) nach strenger Prüfung und Sichtprüfung; ausgesondert wurden u. a.
  Preisschilder und Datumsstempel im Bild, verstümmelte oder abgeschnittene Schrift (auch Kleinschrift) und seltsame
  Formen. Grundprodukte: 69 von 70 (neu Dosentomaten, Kekse, Cornflakes, Gummibärchen, Linsen, Joghurt,
  Fischstäbchen); Käsescheiben folgen.
- Liste einfacher (08.12.2026, Plan in `docs/LISTE_PLAN.md`): oben eine Antwort „Am günstigsten · Lidl · 6,74 €“
  mit „Einkaufen bei Lidl“, darunter wie vollständig („Alle 4 Artikel“ oder „3 von 4 · für Butter fehlt ein
  Preis“) und der Abstand zum nächsten Markt. Der Umschalter „Ein Markt / Zwei Märkte“, die grüne Karte, die
  Rangliste in der Liste, der zweite Knopf und die „Demo“-Schilder je Zeile sind weg. Zwei Märkte nur noch als
  Tipp ab 1,50 € Ersparnis. Neues Blatt „Märkte vergleichen“ (alle Artikel da / nicht alles da / aufteilen),
  Antippen wählt den Markt, die Wahl gilt je Liste. Tippen auf einen Artikel öffnet Menge, Preise und Entfernen.
  Der Einkaufsmodus zeigt dieselben Preise und dieselbe Summe wie die Liste, bei zwei Märkten nach Laden
  getrennt („Zuerst Lidl“, „Dann Rewe“), und hält den Bildschirm an. Behoben: Die Liste blieb auf Demo-Preisen
  (React Compiler sah nachgeladene Preise nicht), Spaghetti wurden zu Maccheroni (Standardartikel heißen jetzt
  wie ihr Produkttyp). Angebote: Kategorien, Standard „Neueste zuerst“, dazu „Höchster Rabatt“ („Niedrigster
  Preis“ entfällt). In Android-App, Website und iPhone-App (iPhone noch nicht gebaut, „iOS checks“ abwarten).
- Basics wie normale Produkte (08.12.2026): Antippen eines Basics-Artikels („Butter · 250 g“) öffnet die normale
  Produktseite mit Bild, „ab“-Preis, Preisen je Markt (mit dem konkreten Artikel der Kette) und „Auf die Liste“
  bzw. „In den Warenkorb“; das alte Basics-Blatt entfällt. Gleich teure Märkte zeigen „gleich günstig“.
- KI-Bilder auf eigener GPU: `backend/jobs/local_packshots.py` startet denselben Kernel per SSH auf einem
  Windows-PC mit AMD-Karte (PyTorch für ROCm), ohne Kaggle-Warteschlange; etwa 40 s je Artikel. Kernel-Pfade per
  Umgebungsvariable, Prüfmodell in bf16, wo die Karte es kann. Fällt die OFF-Suche aus, werden GTINs einzeln abgerufen.
  Freigegebene PC-Bilder kommen als Zip in ein privates Release (`local_packshots.py release`, Lauf „pc-<name>“),
  von dort holt sie `publish_packshots.py`. Prüfung: Bei Schriftverdacht wird die Vorlage gründlicher abgeschrieben
  (kleine Aufdrucke wie „glutenfrei“), damit echte Wörter nicht als Fantasiewörter durchfallen.
- Angebote ohne Hängenbleiben und Korrekturen von Nutzern (08.12.2026): kaufDA-Angebote bekommen Start- und
  Enddatum je Angebot aus den Seitendaten (vorher galt das erste Datum der Seite für alle, z. B. 19.12. statt 12.12.);
  Angebote der nächsten Woche erscheinen erst ab ihrem Start. Ein vollständiger kaufDA-Lauf blendet Angebote einer
  Kette aus, die er nicht mehr findet. Angebote ohne Enddatum (Open Prices) zählen nur noch 7 statt 90 Tage
  (sichtbare undatierte Angebote 319 → 38). Neu: „Fehler melden oder Vorschlag senden“ an Produkten mit acht Arten
  (u. a. „Angebot ist vorbei“, „Angebot gilt bis …“, Preis, Name, Packung, Bild), Foto als Beleg empfohlen, aber
  freiwillig (privater Bucket `feedback-photos`). Tabelle `product_feedback`, RPC `send_product_feedback`,
  Prüfung mit `backend/jobs/review_feedback.py`; „Angebot ist vorbei“ annehmen beendet das Angebot sofort.
  In Android-App, Website und iPhone-App (iPhone noch ungebaut, erst „iOS checks“ laufen lassen); Vertrag in
  `docs/KORREKTUREN.md`.
- Website: Korblo Plus sichtbar. Neue Seite `/app/#plus` mit Vorteilen, Vergleich Kostenlos/Plus und
  Tarifen (12,99 €/Jahr, 1,99 €/Monat, inkl. MwSt., 14 Tage Test, Gründerangebot 9,99 €). Unter
  „Mein Profil“ eine Plus-Karte: kostenlos mit „Upgrade ansehen“ oder „Aktiv“ mit Status (aus
  `my_plus()`, z. B. „Ohne Abo freigeschaltet, unbefristet“); Plus-Abzeichen am Konto, Eintrag im
  Kontomenü. Startseite: Abschnitt „Preise“ (#preise). Kaufen geht erst mit den Store-Apps, bis
  dahin „Bald verfügbar“. Fußzeile: fehlendes Leerzeichen nach „Open Food Facts contributors“.
- Stores: Bauabläufe ohne Mac. iPhone-App über `ios/scripts/testflight.sh`, gemeinsam genutzt von Codemagic
  (`codemagic.yaml`, 500 Gratis-Mac-Minuten) und `ios-testflight.yml`. Build-Nummer ist die UTC-Zeit. Android-App als
  `.aab` über `android-build.yml` auf Linux, signiert mit dem Upload-Schlüssel aus den Secrets. Anleitung für Apple,
  Codemagic und Google Play in `docs/STORES.md`, inklusive der 12-Tester-Regel.
- Website: neue Erklärungsseite auf korblo.de (nach dem Konzept „WebLanding“): Einstieg mit Handy-Vorschau
  (Beispielrechnung), Versprechen, „So geht’s“, „Ehrlich statt Lockangebot“ mit Preiskarten (Datum unten rechts),
  Datenquellen, Fragen, PLZ-Formular → `/app/?plz=…`. Hell/Dunkel wie die App, ohne fremde Schriften.
  Die Web-App liegt jetzt unter `/app/`; alte Links (Einladung, Korb-Link, Anmelde-Rückkehr, Profil-Anker) werden
  weitergeleitet. Einladungslinks (Web und Expo) zeigen auf `/app/`, PWA startet in `/app/`.
- Docs: Zwei Apps – SwiftUI (`ios/`) ist wieder die iPhone-App für den App Store, Expo (`mobile/`) die
  Android-App für Google Play (`AGENTS.md`, `docs/SWIFTUI_PLAN.md`, `memory.md`).
- Docs: `docs/GEWERBE_ANMELDUNG.md` – Gewerbeanmeldung im Nebenerwerb vorbereitet (Checkliste, Einträge für das
  Formular samt Tätigkeitstext, Fragebogen zur steuerlichen Erfassung mit Kleinunternehmerregelung und USt-IdNr.,
  IHK/BG/Gewerbesteuer/Rundfunkbeitrag, Folgeschritte für Apple, Google und Partnernetzwerke).
- KI-Bilder der Basics: 62 von 70 nach Sichtprüfung in App und Website (`web/public/ki-basics/`,
  `mobile/assets/images/ki-basics/`). Acht wirkten falsch (Dosentomaten in durchsichtiger Dose, runde Käsescheiben,
  Kekse, Cornflakes wie Chips, Fischstäbchen, Gummibärchen als Würfel, Linsen wie Kichererbsen, leerer Joghurtbecher)
  und bekommen genauere Beschreibungen für die nächste Erzeugung.
- Korblo Plus ohne Abo für Betreiber und Testkonten: Tabelle `plus_grants` mit `has_plus()`/`my_plus()`
  (Migration `20261208210000_plus_grants.sql`), Workflow „Plus grants“ (list/add/remove, Adressen im Log gekürzt).
  Expo-App lädt den Status nach der Anmeldung (`state/plus-state.tsx`): Plus-Seite und Profil zeigen „Aktiv“,
  Preisalarme ohne Grenze.
- Expo-App, Korblo Plus: Seite nach dem Plan vom 08.12.2026 – 12,99 €/Jahr (zum Start erstes Jahr 9,99 €) oder
  1,99 €/Monat, Vergleich kostenlos/Plus mit Gruppen (2 bzw. bis 6 Personen, 1 bzw. bis 3 Gruppen), Live-Listen,
  „Liste als Kopie senden“, Hinweis auf Erinnerung vor Testende. Hilfetext „Was kostet Korblo Plus?“ angepasst.
- Farben harmonisiert (Website und App): Navigation in Creme `#FFF1DE` (Website-Leiste links, am Handy Kopf und
  Tab-Leiste; App: Startkopf, Kopf der Unterseiten, Tab-Leiste), Inhalt warm-weiß `#FAF7F2` mit weißen Karten.
  Die kühlen, lila wirkenden Grautöne sind wieder warme Neutraltöne.
- Docs: `docs/MONETARISIERUNG.md` neu als Plan für Korblo Plus und Einnahmen. Marktvergleich (Bring!, kaufDA,
  marktguru, AnyList), Preisempfehlung 1,99 €/Monat bzw. 12,99 €/Jahr mit 14 Tagen Test und Gründerangebot,
  kostenlos 1 Gruppe mit 2 Personen und 1 Live-Liste, „Liste senden“ als Kopie immer kostenlos, Einnahmen im
  Vorder- und Hintergrund, rote Linien, grobe Rechnung, offene Betreiberentscheidungen.
- Website: linke Leiste wieder in Creme (aktiver Reiter weiß), Arbeitsbereich rechts kühl-hell mit weißen Karten,
  damit sich beide Bereiche klar trennen.
- Expo-App: Darstellung (Automatisch/Hell/Dunkel) schon auf der ersten Seite der Einführung wählbar, später unter
  Profil → Darstellung.
- Expo-App: Dunkelmodus. Profil → „Darstellung“ mit Automatisch/Hell/Dunkel (auf dem Gerät gespeichert,
  `lib/color-scheme.tsx`); dunkle Farben in `constants/theme.ts` (`DarkColors`, wie die Website), Kategorie-Pastelle
  gedeckt, native Leisten folgen über `Appearance.setColorScheme`, `userInterfaceStyle` jetzt `automatic`.
  Beim Wechsel baut sich die Navigation neu auf; Listen, Korb und Anmeldung bleiben.
- Website, Profil: neuer Tab „Listen“ (`#listen`) zum Verwalten aller Listen – eigene und je Gruppe, mit Artikelzahl,
  öffnen, teilen, umbenennen, löschen, neue Liste. Im Korb führt „Listen verwalten“ dorthin. Die Übersicht zeigt
  dafür eine Verknüpfung statt der Listenkarte.
- Website, Korb: „Warenkorb leeren“ steht jetzt oben rechts in der Artikelliste (rot, mit Rückfrage).
- Website: neue Farben und Dunkelmodus. Hell: weiße Seitenleiste und Karten auf kühlem, hellem Grund statt Creme,
  aktiver Reiter in hellem Tomatenrot, Butter nur noch als Akzent (Korb-Karte, PLZ). Dunkel nach den
  Markenfarben (Aubergine-Grund, helle Wortmarke `korblo-wordmark-dark.svg`). Umschalten über den Mond/Sonne-Knopf
  oben oder unter Profil → „Darstellung“ (Automatisch/Hell/Dunkel, nur im Browser gespeichert);
  `public/theme-init.js` setzt die Wahl vor dem ersten Zeichnen.
- Website: „Mein Profil“ hat die Tabs „Übersicht“ und „Gruppen“. Unter „Gruppen“: Einladungen an dich (annehmen
  oder ablehnen, mit Zähler am Tab), deine Gruppen als Karten, je Gruppe Mitglieder (mit Gründer), gemeinsame
  Listen mit Artikelzahl (offen/erledigt), neue Liste in der Gruppe, eigene Liste dazuholen, Leute per E-Mail-Adresse
  einladen (offene Einladungen sehen und zurückziehen) oder per Link/Code, Gruppe verlassen. Neue Migration
  `20261208200000_household_email_invites.sql` (Einladung an eine Adresse, nur für diese Adresse gültig; der Server
  verschickt keine Mail). Datenschutzerklärung ergänzt.
- Website, Korbvergleich: Hat kein Markt alle Artikel, ist die Aufteilung der Hauptvorschlag („Kein Markt hat
  alles – so bekommst du es“): je Markt Logo, Artikel und Teilsumme, dazu Artikel ohne Preis in der Nähe. Die
  Rangliste „Nur in einem Markt (unvollständig)“ nennt, was jeweils fehlt. Gilt auch für Korb-Spalte und Startseite.
- Website: Listen umbenennen, Symbol ändern und löschen (Stift-Knopf an jeder Liste im Profil, auch an
  Gruppenlisten). Löschen fragt nach; Gruppenlisten werden für alle Mitglieder gelöscht. Die letzte eigene
  Liste bleibt (nur umbenennen); ist die gelöschte Liste offen, wechselt der Korb vorher auf eine andere.
- KI-Produktbilder ohne sichtbares „KI“/„KI-Bild“-Kennzeichen (Website und App: Karten, Korb, Katalog,
  Basics, Produktseite). Der Hinweis auf KI-Bilder bleibt auf der Seite „Datenquellen“ und im Alt-Text bzw.
  Screenreader-Label (Betreiberentscheidung 08.12.2026).
- Plan: eigene Anmelde-Adresse `auth.korblo.de` direkt nach dem Buchen von Supabase Pro
  (`docs/SUPABASE_SETUP.md`, Abschnitt 9; Checkliste in `docs/START_VORBEREITUNG.md`).
- Website: neue Listen anlegen (Profil → „Meine Listen“ → „Neue Liste“ und „+ Neue Liste“ neben der
  Listenauswahl im Korb). Name mit Vorschlägen, Symbol wie in der App, „Nur für mich“ oder gemeinsam für eine
  Gruppe. Die Liste liegt im Konto (auch in der App) und wird gleich im Korb geöffnet.
- Website: Leute einladen und Listen teilen wie in der App. Unter Profil → „Meine Listen“ hat jede Liste
  „Teilen“ (Gruppe wählen oder gründen, danach Einladungslink). Unter „Familie & Gruppen“: Gruppe gründen,
  „Leute einladen“ (Link `korblo.de/?einladung=CODE` zum Kopieren/Teilen plus Code für die App, 7 Tage gültig),
  eigene Liste in die Gruppe holen, Gruppe verlassen (als letztes Mitglied kommen die Listen zu den eigenen).
  Wer den Link öffnet, landet im Profil, meldet sich an und sieht die Einladung zum Beitreten; der Code bleibt
  über die Anmeldung hinweg gemerkt. Die App teilt jetzt denselben Web-Link statt eines Expo-/`korblo://`-Links.
- App-Kennungen ohne „preisfuchs“: Slug und URL-Scheme `korblo`, iOS-/Android-Kennung `de.korblo.app`,
  Anmelde-Rücksprung `korblo://auth/callback`, Kontaktadresse `hallo@korblo.de`. Supabase: erlaubter
  Rücksprung `korblo://**` statt `preisfuchs://**`, Apple-Client-ID `de.korblo.app`. Der interne
  Codename bleibt nur für Repo, Ordner und lokale Speicherschlüssel.
- App: Google-Anmeldung in Expo Go über Tailscale endete bei „Sorry, you have been blocked“
  (Cloudflare vor Supabase sperrt Rücksprünge mit `exp://100.x.x.x`). Das iPhone springt jetzt über
  `preisfuchs://auth/callback` zurück; `preisfuchs://**` steht in den erlaubten Rücksprüngen.
- Anmeldung: „Anmelden oder registrieren“ mit Apple, Google oder E-Mail-Code, auf der Website und
  in der App gleich. Erst die Auswahl, bei E-Mail danach Adresse und Code. Website: Google/Apple über
  Supabase OAuth mit PKCE (Rücksprung mit `?code=`, danach ins Profil). App: Apple nativ auf dem
  iPhone (`expo-apple-authentication`, auch in Expo Go), Google wie bisher. Knöpfe erscheinen nur
  für Anbieter, die in Supabase eingeschaltet sind; Apple im Browser erst nach Einrichtung mit
  Apple-Developer-Konto (`APPLE_BROWSER_LOGIN_READY`). Preismeldungen bleiben beim E-Mail-Code.
  Workflow „Supabase auth config“ kann jetzt auch Anbieter setzen (`providers`). Anleitung:
  `docs/SUPABASE_SETUP.md`, Abschnitt 8. Datenschutzerklärung ergänzt.
- Bildnachweise („Foto: Open Food Facts contributors · CC BY-SA 3.0“, „KI-Bild nach Foto von …“)
  stehen nicht mehr an den Bildern, weder auf der Website noch in der App. Urheber und Lizenz
  stehen gesammelt unter „Datenquellen“; das Kennzeichen „KI-Bild“ am Bild bleibt.
- App (Web-Vorschau): keine verschachtelten Knöpfe mehr. Produktkarte, Suchtreffer und Favoriten
  haben „+“ bzw. Herz neben statt in der Karte; dazu die Warnung zu `accessible` an der Karten-Nadel.
- App: Markt-Ansicht. Auf der Startseite stehen unter der Suche die Märkte „In deiner Nähe“
  (Logo und Entfernung). Ein Tipp öffnet die Marktseite mit „Bei {Kette} beobachtet“: nur Artikel
  mit Preis bei dieser Kette, mit Datum am Preis und Chips für Alle, Angebote und Kategorien,
  24 Artikel je Seite mit „Weitere zeigen“. Der Demo-Prospekt-Slider auf der Marktseite entfällt.
- Website: Markt-Ansicht. Ein Klick auf einen Markt „In deiner Nähe“ zeigt nur Artikel mit
  beobachtetem Preis bei dieser Kette, mit deren Preis auf der Karte, Logo, nächster Filiale und
  Öffnungszeiten. Kategorien und Suche funktionieren darin; teilbar als `?markt=edeka`. Ohne
  Standort gibt es unter „Preise vergleichen“ eine Marktzeile mit Artikelzahl je Kette.
- Kategorien neu zugeordnet (Action „Recategorize catalog“, 717 Produkte geschrieben).
- KI-Produktbilder: Ein offenes Bildmodell (FLUX.2 klein, Gratis-GPU bei Kaggle) macht aus dem
  Open-Food-Facts-Foto eines Artikels ein Studio-Bild; ein zweites offenes Modell (Qwen3-VL)
  schreibt die Schrift auf Vorlage und KI-Bild ab und meldet Tippfehler-Verdacht und falsche
  Mengen. Freigegebene Bilder stehen in `data/ai_packshots_approved.json`; der Workflow
  „Publish AI packshots“ lädt sie in den Bucket `packshots` und die Tabelle `ai_packshots`.
  App und Website zeigen sie mit „KI-Bild“ (in der App auf Vorschaubildern kurz „KI“),
  Herkunft unter „Datenquellen“.
- KI-Produktbilder, Qualitätsregeln (nach Durchsicht des ersten großen Laufs): ein Kaggle-Kernel
  für Erzeugen und Prüfen. Vor dem Erzeugen prüft das Bild-Text-Modell, ob das Vorlagefoto die
  Vorderseite zeigt (auch als „front“ eingetragene Fotos zeigten Rückseiten), sonst nächstes Foto
  oder kein KI-Bild. Zwei Fassungen je Artikel, Sichtprüfung (gleiche Packung, intakt, nicht
  verzerrt) und strengere Schriftprüfung (auch Fantasiewörter); die beste Fassung gewinnt. Nur
  Bilder ohne jeden Fund gehen live; 27 schwache Bilder wieder offline genommen. Regeln mit Tests
  (`backend/jobs/test_ai_packshot_rules.py`). Basics-Karten in App und Website können KI-Bilder
  der Produkttypen zeigen (`scripts/install_basic_images.py`).
- Kategorien: Säfte, Joghurts, Konserven, Gewürze und Tees mit Obst- oder Gemüsenamen landen nicht
  mehr in „Obst & Gemüse“. Website: Angebote behalten die Kategorie aus der Datenbank, ein Stichwort
  wie „Banane“ verfeinert nur noch die Produktart (vorher wurden z. B. „albi Banane 1 l“, „Zentis
  Konfitüre Erdbeere“ und „Wolf Paprika Lyoner“ zu Obst & Gemüse gezogen). Klassifizierer:
  Obst & Gemüse nur noch als letzte Wahl, mehrere Musterfehler behoben („\w*gel“ traf Geflügel und
  Spargel, „Pralinentomaten“, „Gewürzgurken“, „Wildpreiselbeeren“). kaufDA: „Tomaten Polpa/Passata“
  gilt nicht mehr als frische Tomate.
- Neue Hauptkategorie „Tierfutter“ (Hund, Katze, Weitere Tiere & Zubehör); „Baby & Tier“ heißt
  jetzt „Baby“. Website, App, Datenbank (Migration) und Taxonomie angepasst.
- Echte Händlerlogos statt Buchstaben-Kreisen: Website (Produktkarten, Produktblatt mit
  Preisliste und Bestpreis, Korb-Zeilen, „Am günstigsten in einem Markt“, Korbvergleich mit
  Rangliste und Aufteilung, Basics, Ketten in der Nähe) und Expo-App (Preisliste im
  Produktblatt, Rangliste im Korb). Unbekannte Händler behalten den Anfangsbuchstaben.
- Händlerlogos als gleich große quadratische Kacheln (`scripts/make_store_tiles.py`): breite Logos
  wie Rewe, Netto und Norma wirken nicht mehr winzig, hohe wie Edeka nicht mehr übergroß.
- Website: Standort-Auswahl neu. Die Pille oben zeigt PLZ, Ort und Umkreis und öffnet ein
  Panel „Wo kaufst du ein?“ (auf dem Handy als Blatt von unten): großes PLZ-Feld mit Ort-Bestätigung
  und ohne Adress-Vorschläge des Browsers, „Meinen Standort verwenden“ (einmalig, Umrechnung in
  eine PLZ über Nominatim), Umkreis als Tasten statt Auswahlliste und Vorschau, wie viele Ketten
  im Umkreis liegen. Halbe PLZ-Eingaben lassen die bisherigen Märkte stehen. Ohne PLZ ist die
  Pille als „PLZ wählen“ hervorgehoben. Datenschutzerklärung ergänzt.
- Expo ist jetzt die Haupt-App für iPhone und Android (SwiftUI eingefroren). Start, Produkt und
  Liste nach dem Konzept „Markt“: Wortmarke, Standort-Pille, Korb-Karte, Pastell-Kategorien mit
  den 14 neuen Kategorien, Fredoka für Überschriften und Preise. Animiertes Intro beim Start.
  Doppelte Marken im Namen („Ehrmann Ehrmann …“) entfernt.
- Expo, zweite Runde: Produktseite als eigene Seite (zurückwischen), Karten ohne Foto mit
  Pastellfarbe der Kategorie, Stecknadel in der Standort-Pille. Liste, Korb, Einkaufsmodus und
  Marktvergleich rechnen mit echten Basics-Preisen (günstigstes passendes Angebot je Kette,
  z. B. „bei Lidl: Milbona H-Milch 1,5 %“); Demo-Preise nur noch, wenn es keine echten gibt.
  Einkaufsmodus im Stil der Liste.
- Expo: „Liste leeren“ mit Rückfrage und Rückgängig (auch für geteilte Listen). Optionale
  „Kurze Einführung“ in 8 Karten (Liste, Märkte, Einkaufsmodus, Teilen, Preise), am Ende der
  Einrichtung angeboten und unter Profil → Hilfe jederzeit abrufbar; bestehende Nutzer sehen
  einmal einen Hinweis. Datum am Preis nur noch als „03.12.26“ unten rechts, alte Preise in
  Warnfarbe.
- Expo: Einführung fertig, jetzt 9 Karten. Neue Karte „Deine Listen überall“ (mit Konto
  dieselben Listen in der App und auf korblo.de, ohne Konto nur auf dem Gerät); Teilen-Karte
  nennt das Teilen-Symbol und dass Link-Kopien nicht abgeglichen werden. Die Einführung hat
  eine Fassungsnummer: wer nur die erste Fassung kennt, sieht auf Start einmal „Einführung
  ergänzt“. Profil erklärt das Konto jetzt mit Listen in App und Website.
- Website im Markt-Look der App: Fredoka, Wortmarke, Standort-Pille „PLZ Ort · km“ mit Ketten
  in der Nähe, Korb-Karte, Kategorie-Kreise, Basics als Scroll-Reihe, Produktblatt wie in der
  App, Tab-Leiste auf dem Handy. Keine falschen Symbolbilder mehr (Packungsfoto, passendes
  Obst/Gemüse-Foto oder Kategorie-Symbol). Umkreis wirkt jetzt auch auf Filialpreise; nur
  Standard-Ketten im Vergleich; Kettennamen ohne Ort; „Warenkorb leeren“; Datum nur „03.12.26“
  unten rechts, alte Preise (über 30 Tage) in Warnfarbe.
- Eigene Listen im Konto: Jeder Nutzer hat einen privaten Bereich „Meine Listen“
  (Haushalt `privat`, RPC `ensure_personal_household`). Die App gleicht angemeldet alle
  eigenen Listen in beide Richtungen ab (Offline-Warteschlange, Live-Updates), führt beim
  ersten Anmelden die Handy-Listen zusammen und behält beim Abmelden eine Kopie.
- Website: Angemeldet zeigt „Dein Korb“ dieselben Listen wie die App (Meine Listen und
  Gruppenlisten, Live-Abgleich, einmaliges Zusammenführen des Browser-Korbs), Gruppen beitreten
  per Code, Konto löschen. Website lädt jetzt alle 1.141 Produkte mit Preis statt nur 15
  (Abfragegrenze von 1.000 Zeilen umgangen).
- Website: Anmeldung per E-Mail-Code mit demselben Konto wie in der App („Anmelden“ immer
  oben rechts, Reiter „Profil“ auf dem Handy), Seite „Mein Profil“ mit Konto, Standort und
  Links. Datenschutzerklärung um die Web-Anmeldung ergänzt.
- Prototyp „AI packshots“: KI-Produktbilder mit FLUX.2 klein 4B (Apache 2.0) auf einer
  Gratis-GPU bei Kaggle, gestartet über GitHub Actions.
- Prototyp „Packshot studio“: GitHub-Action bereitet Open-Food-Facts-Fotos im Studio-Look auf
  (Freistellung, heller Grund, Schatten) und legt Vorher/Nachher als Artefakt ab.
- Website unter eigener Domain: https://korblo.de (GitHub Pages, HTTPS). `www` und die
  alte Pages-Adresse leiten weiter. Schalter ist die Repo-Variable `PAGES_CUSTOM_DOMAIN`.
- Login-Codes kommen jetzt von `login@korblo.de` über Brevo, mit Korblo-Vorlagen.
  Neuer Workflow „Supabase auth config“ setzt Site URL, Redirect-URLs, SMTP und
  Mail-Vorlagen über die Supabase Management API (erst `plan`, dann `apply`).
- Neue Seite „Hilfe und Kontakt“ unter https://korblo.de/support/ (für App Store Connect).
  Impressum und Datenschutzerklärung als Entwürfe in `docs/legal/`.

- Produkttypen („Basics“): 70 vergleichbare Typen wie „Butter · 250 g“ fassen Eigenmarken
  und Markenartikel aller Ketten zusammen (`data/product_types.json`). Views
  `public_basic_summary` und `public_basic_prices` liefern den günstigsten Vergleichspreis
  je Typ und Kette, mit Normalpreis und App-Hinweis.
- kaufDA-Angebote für die Testphase: `kaufda_offers_agent.py` holt montags und donnerstags
  die Prospektangebote zu allen Produkttypen (Workflow „kaufDA offers“).
- Preise zeigen keine Quelle mehr, nur noch das Datum. Lizenzhinweise stehen gesammelt
  unter „Datenquellen“.

- Neue Kategorien: 14 Gänge wie im Markt mit 61 Unterkategorien (`data/categories.json`,
  [Doku](docs/KATEGORIEN.md)). Zuordnung über Open-Food-Facts-Tags (spezifischster Tag gewinnt),
  Namen und deutsche Komposita. „Sonstiges“ sinkt von 781 auf 440 Artikel, „Trockenware“ und
  „Frische“ entfallen. Migration für `products.subcategory`, Kategorienliste und
  Unterkategorie-Filter; GitHub-Action „Recategorize catalog“ für die Neuzuordnung.

- Neues Korblo-Logo: Wortmarke „korbl“ in Fredoka Bold mit rotem Ring als „o“,
  App-Symbol „k + Ring“ auf Aubergine. Formen als Pfade in `docs/brand/`;
  alle App-Symbole (iOS, Web, Expo, Android) neu aus `scripts/render_brand_icons.py`.
  Wortmarke in der iOS-Kopfleiste und im Web-Kopf.

- Neuer Name **Korblo** mit eigenem Branding: lächelnder Korb als Zeichen,
  Tomate, Aubergine, Butter und Creme als Farben, iOS mit SF Pro Rounded.
  App-Symbole für iOS, Web und Expo/Android entstehen aus
  `scripts/render_brand_icons.py`. iOS-Bundle-ID jetzt `de.korblo.app`;
  interne Speicherschlüssel und Expo-Kennungen bleiben. [Marke](docs/BRANDING.md)

- Start, Produktdetail und Einkaufsliste in SwiftUI gestaltet. Zwei versetzte
  Preisschilder bilden das Zeichen für iOS, Expo und Web.
- Freigegebener Gesamtkatalog mit seitenweiser Suche und Kategorien in App und
  Web. Packshots sind an genaue GTIN, Freigabe und Lizenz gebunden. Zehn
  geprüfte Bilder ergänzt und belegte Kategoriefehler korrigiert.
- Website auf GitHub Pages liest jetzt live aus Supabase (Build-Secrets
  `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` gesetzt); vorher lief sie nur als Demo.

- Der Arbeitsplan enthält gemessene Preisabdeckung und Abnahmepunkte für
  TestFlight, iOS-Start und Android. [Arbeitsplan](docs/ARBEITSPLAN.md)

- Backend: Filial-Import (`osm_stores_agent.py`) holt nach. Er läuft täglich um 02:17 UTC, lädt aber
  nur Bundesländer, deren Stand mindestens 6 Tage alt ist; Open Food Facts bleibt montags.
  Leere oder abgeschnittene Overpass-Antworten (unter 80 % der bekannten aktiven Filialen)
  werden verworfen statt geschrieben. Nicht mehr gefundene Filialen werden je Bundesland direkt
  nach dessen Aktualisierung deaktiviert. Ausweichserver jetzt maps.mail.ru statt
  overpass.kumi.systems (hing bis zum Timeout). Der Lauf schlägt nur fehl, wenn ein Land
  älter als 9 Tage ist; sonst Warnung. Anlass: Am 29.11. deaktivierte eine leere Antwort für
  Mecklenburg-Vorpommern 874 Filialen, am 30.11. fehlten vier Länder wegen Overpass 502.

- App (`mobile/`): Upgrade auf Expo SDK 58, damit die App mit Expo Go SDK 58
  auf iOS startet. Expo-Abhängigkeiten abgestimmt; `expo-doctor` besteht 20/20
  Prüfungen und das iOS-JavaScript-Bundle wird erzeugt.

- Umbenennung in Korbwert: Anzeigenamen und Texte in SwiftUI, Expo und Web sowie
  Backend-User-Agent aktualisiert. SwiftUI nutzt `de.korbwert.app` mit eigener
  Test-Bundle-ID; Repo, Swift-Module und Targets behalten den Codenamen Preisfuchs.
  Bestehende Expo-/EAS-Kennungen, OAuth-Redirects und gespeicherte Daten bleiben
  kompatibel. Ihre spaetere Migration erfordert eine abgestimmte Umstellung.

- iOS (`ios/`): Domain- und Datenmodell mit Demo-/Supabase-Preisdiensten,
  E-Mail-Code-Auth-Verträgen und fünf SwiftUI-Tabs. Start und Suche zeigen
  Beobachtungspreise mit Markt, Quelle und Datum; Demo-Daten tragen einen
  sichtbaren Hinweis. Favoriten und Einkaufsliste funktionieren lokal in der
  laufenden Sitzung. Tests für Datenladen, Suche und Auswahl ergänzt. Der
  iOS-CI-Lauf ist grün: 24 Pakettests, 3 App-Tests und Build/Test auf dem
  iPhone-17-Simulator.

- iOS (`ios/`): Phase 0, WP0. Neues Gerüst für die SwiftUI-App mit XcodeGen (`project.yml`),
  xcconfig-Konfiguration mit gitignorierten Secrets (Demo-Modus ohne Werte) und Swift-Paket
  `PreisfuchsKit` (Domain/Data mit Platzhaltern). Das alte Xcode-Projekt und der Stub sind
  entfernt, `PriceModels.swift` liegt als Portierungsquelle im Kit. CI `ios-checks.yml`
  (Kit-Tests auf Linux, App-Build und Tests im Simulator auf macOS), dazu die abgeschaltete
  Skizze `ios-testflight.yml` (nur manuell, nur mit Repo-Variable).

- App (`mobile/`): Onboarding hat nach dem Intro einen Willkommens-Screen mit „Mit Google
  fortfahren“, E-Mail-Code und „Ohne Konto weiter“ (gemeinsame `LoginPanel`-Komponente,
  auch im Konto-Sheet). Google-Anmeldung funktioniert jetzt auch in Expo Go über den Browser
  (Supabase OAuth mit PKCE, WebCrypto-Ersatz über expo-crypto); im eigenen Build nativ.
  „Einführung erneut ansehen“ im Profil. „Code erneut senden“ beim E-Mail-Login.

- App (`mobile/`): „Mit Google anmelden“ (`@react-native-google-signin/google-signin`,
  Supabase `signInWithIdToken`), nur im eigenen Build sichtbar, nicht in Expo Go.
  App-ID `de.preisfuchs.app` (iOS und Android) in `app.json`. Google-Cloud-Projekt
  „Preisfuchs“ mit Web-Client (Supabase) und iOS-Client angelegt.

- App (`mobile/`): Familie & Gruppen. Optionales Konto per E-Mail-Code (Supabase Auth,
  Sitzung bleibt auf dem Gerät), Konto löschen. Gruppen (Familie/WG/Freunde, max. 6)
  erstellen, per 8-stelligem Code (7 Tage gültig) einladen und beitreten, verlassen.
  Eigene Listen mit der Gruppe teilen; gemeinsame Listen werden live abgeglichen
  (Supabase Realtime) und zeigen „von …“/„abgehakt …“ sowie den letzten Abgleich.
  Schema in `backend/supabase/households.sql` (RLS, RPC-Funktionen). Datenschutztext ergänzt.

- App (`mobile/`): Mehrere Einkaufslisten („Meine Listen“, neu/umbenennen/löschen, Symbol);
  der Warenkorb zeigt die aktive Liste, alter Warenkorb wird zur Liste „Wocheneinkauf“.
  Liste teilen als Text oder als Link (`preisfuchs://liste?...`), der in Preisfuchs als
  eigene Kopie übernommen wird (kein Live-Abgleich; Mitglieder kommen mit Familie &
  Gruppen). „Einkauf abgeschlossen“ nach dem Einkaufsmodus mit geschätzter Summe und
  Ersparnis (Vergleich zum Durchschnitt der aktiven Märkte, als Schätzung gekennzeichnet);
  Profil zeigt die geschätzte Monatsersparnis. Leerer Warenkorb mit Vorschlägen und Scanner.
  Benachrichtigungs-Inbox (Glocke auf Start, Profil): erreichte Wunschpreise und
  Wochenangebote, gelesen/ungelesen, lange drücken entfernt; kein Push.
  Typecheck, Lint, expo-doctor (21/21) und iOS-Bundle bestanden; nicht auf dem iPhone getestet.

- App (`mobile/`): Onboarding beim ersten Start (3 Intro-Seiten, Datenschutz-Einwilligung
  mit gleichwertigem Ablehnen/Akzeptieren, Standort, Lieblingsmärkte, Mitteilungen);
  bestehende Nutzer mit Standort überspringen es. Barcode-Scanner (`expo-camera`, EAN-8/13,
  UPC) mit manueller Eingabe und „Kein Treffer“-Zustand; Scan-Button auf Start und in der
  Suche. Suche mit „Zuletzt gesucht“, „Beliebt“, Filter-Sheet (Sortierung Grundpreis/Preis/
  Rabatt, Nur Angebote, Nur Bio, Märkte) und „Meintest du …“ bei keinem Treffer.
  Systemzustände: Fehler-Screen (Router-ErrorBoundary), echte Preise werden lokal
  zwischengespeichert und ohne Verbindung mit Datum angezeigt („Erneut laden“).
  Typecheck, Lint, expo-doctor (21/21) und iOS-Bundle bestanden; noch nicht auf dem
  iPhone getestet.

- Echte Preise für ganz Deutschland: `open_prices_de_agent.py` holt täglich alle
  neuen deutschen Open-Prices-Beobachtungen (kein Serverfilter vorhanden, daher
  Cursor über alle Preise). Jede GTIN wird ein eigenes Produkt (`gtin_<EAN>`,
  Kategorie aus Open Food Facts). Automatische Prüfung: Produkt in Open Food Facts,
  Menge eindeutig, plausibler Grundpreis, nur echte Geschäfte, höchstens 90 Tage alt.
  kaufDA dient nur als interner letzter Check (starke Abweichung -> intern zur
  Prüfung), nie als angezeigter Preis. Erster Lauf (60 Tage): 1.439 importiert,
  1.109 öffentlich zu 1.059 Artikeln, 13 Bundesländer (vorher 4 Preise).
- Preismeldungen ohne Konto: Tabelle `price_reports`, privater Bucket
  `price-report-photos`, Edge Function `report-price` (Validierung, Rate-Limit
  3/Minute und 20/Tag je Gerät und IP, nur gesalzene Hashes). Veröffentlichung nach
  zweiter übereinstimmender Meldung von anderem Gerät und anderer IP oder mit
  plausiblem Belegfoto. Live getestet, Testdaten entfernt.
- Web-App lädt Filialen im PLZ-Umkreis jetzt aus Supabase (26.300 Filialen,
  wöchentlich aus OpenStreetMap); Live-Overpass nur noch als Ausweichweg.
  Aldi Nord wird nicht mehr als Aldi Süd erkannt. 36 Webtests und Build bestanden.
- Wöchentliche Daten-Agents (`.github/workflows/weekly-data-agents.yml`, montags
  02:00 UTC), ein Job pro Quelle: `osm_stores_agent.py` lädt Filialen von 16
  Ketten in allen 16 Bundesländern mit Adresse, Koordinaten und Öffnungszeiten
  (ODbL); `off_products_agent.py` lädt Name, Marke, Menge, Nährwerte, Labels und
  Frontbild je GTIN aus Open Food Facts (Bilder bleiben bis zur Prüfung
  `image_reviewed = false`). Schema um `stores.opening_hours/is_active/last_seen_at`,
  neue Ketten und `off_products` erweitert. Open Prices bleibt täglich.
  kaufDA bleibt gesperrt. Probelauf: Bremen 188 Filialen, 6/6 GTINs.
  Migration in Supabase eingespielt. Erster Volllauf: 26.300 Filialen in allen
  16 Bundesländern (davon ca. 94 % mit Öffnungszeiten), 6 Produkte aus Open Food Facts.
  Neue Tabelle `retailer_offers` und Agent
  `retailer_offers_agent.py` (Rewe-Adapter, robots.txt-Prüfung, ehrliche Quelle);
  noch nicht geplant, weil Händlerseiten automatische Abrufe derzeit blocken.
- Design-Konzept in Google Stitch erstellt (Projekt "Preisfuchs Grocery Comparison
  App", 04.10.2026): alle App-Seiten inkl. Onboarding, Suche, Produkt, Warenkorb,
  Favoriten, Profil, Systemzustaende und Monetarisierung. Ausrichtung jetzt
  deutschlandweit. Screen-Plan in `docs/APP_SCREENS_PLAN.md`, Umsatzmodell
  (Plus-Abo, markierte Anzeigen, Partnerlinks) in `docs/MONETARISIERUNG.md`.
  Noch nicht programmiert.
- Neue App in `mobile/` (Expo SDK 57, Expo Router, Plus Jakarta Sans) mit Demo-Daten:
  Start, Suche, Produktdetail als Sheet, Warenkorb mit Marktvergleich und Aufteilen
  auf 2 Maerkte, Favoriten, Profil. Testbar auf dem iPhone ueber Expo Go.
  Typecheck, Lint und expo-doctor bestanden; iOS-Bundle baut.
- App-Design nach erstem iPhone-Test: SF-Pro-Systemschrift, weißer Hintergrund,
  echte Händlerlogos (Wikimedia Commons, siehe `THIRD_PARTY_NOTICES.md`),
  Eckenradius 5 px, gestaffelte Innenabstände (`Inset` in `mobile/src/constants/theme.ts`),
  SF Symbols statt Emoji-Icons, Angebotswoche als Datumsbereich statt Kalenderwoche
  und neu gestaltete Profilseite (Kopfkarte, Kennzahlen, Plus-Karte, gruppierte
  Einstellungen).
- Unterseiten der App nach `docs/APP_UNTERSEITEN_PLAN.md` umgesetzt: ausgebautes
  Produkt-Sheet (Bestpreis, alle Märkte inkl. „kein Preis bekannt“, Preisverlauf,
  Produktinfos, Alternativen), Preisalarm-Sheet (3 kostenlos), Standort & Radius
  (mit GPS-PLZ), Meine Märkte, Markt-Detail, Mitteilungen, Datenschutz & Werbung,
  Datenquellen, Hilfe & Feedback, Rechtliches, Konto-Sheet, Plus, Alle Angebote,
  Kategorie, Marktvergleich. Preisvergleich nutzt nur aktive Märkte; Einstellungen
  werden lokal gespeichert. Leeres Produkt-Sheet behoben (formSheet ohne Höhe).
  Rechtstexte und Kontaktadresse sind Platzhalter für die Testversion.
- Farbschema „Fuchsrot“ (`docs/FARBSCHEMA.md`, Variante A nach Stitch-Vergleich):
  Rot für Marke und Angebote, Grün nur für Ersparnis, schwarze Auswahl-Chips.
- Standort: beim ersten Start sofort Standortabfrage, sonst Adresseingabe; Märkte
  werden per OpenStreetMap (Overpass) am genauen Standort gesucht und ersetzen die
  Tübinger Beispielmärkte. Karte mit Apple Maps, Radius und Logo-Markern
  (Google Maps vorbereitet, braucht eigenen App-Build mit API-Schlüssel).
- Einheitliche Logo-Quadrate, Produkt-Sheet mit ScreenContentWrapper gegen leeren
  Inhalt, Warenkorb mit Rangliste und neuem Einkaufsmodus.
- Supabase-Anbindung der App (`mobile/src/lib/supabase.ts`, anon-Key in
  `mobile/.env.local`): Filialen aus `stores` (26.300 aktive, OSM-Import) statt
  Overpass live (Overpass bleibt Fallback); neue Ketten Aldi Nord, Netto, Norma.
  Echte Preise aus `current_price_observations` mit Quelle, Ort, Beleg-Link und
  Hinweis „möglicherweise veraltet“ (älter als 30 Tage); übrige Preise bleiben
  als Demo markiert.
- Migration `open_public_prices_germany`: öffentliche Preis-Policy und View ohne
  BW-Filter (deutschlandweit); in `backend/supabase/schema.sql` angehängt.
- BW-Pilot vom 06.09.2026 veröffentlicht: drei geprüfte Artikel mit sechs
  Open-Prices-Beobachtungen; vier Artikel-/Standorteinträge in der öffentlichen
  View. Preise vom 02.06. bis 22.08. werden als möglicherweise veraltet gezeigt.
- Barcode-Preisadapter an den offiziellen Vertrag angepasst: `PRODUCT` hat
  leeres `price_per`; widersprüchliche Preisbasis und ungeklärte Rabatte bleiben
  ausgeschlossen. Begrenzte BW-Kandidatensuche als separates Leseskript ergänzt.
- Drei belegte Artikelkorrekturen hinterlegt. Wiederholter Import erhält ihre
  Werte und bestehende zulässige Freigaben; nachweislich unzulässige Quellen-IDs
  werden zurückgezogen. 8.941 Beobachtungen nach Reimport, keine doppelten IDs.
- Geprüftes Öl-Frontfoto mit fester Artikel-/Packungszuordnung und sichtbarer
  CC-BY-SA-Attribution lokal eingebunden. Preisquellen führen direkt zum Beleg.
- Prüfstand vom 06.09.: 33 Webtests, 19 Backendtests, Build, echte öffentliche
  API und Browserfluss bei vier Breiten bestanden. Vite meldet eine Größenwarnung
  für das etwa 501-kB-JavaScript-Bündel. Pilotbericht und nächste Schritte ergänzt.

- Supabase wieder aufgenommen, alle 8.935 Altbeobachtungen lokal gesichert und
  sechs Erweiterungsmigrationen ausgerollt. Migrationshistorie abgeglichen;
  alte kaufDA-Daten erhalten und wegen ungeklärter Lizenz intern gehalten.
- Strukturierte Pflichtmerkmale für alle 76 Produktarten, globale Artikel-IDs,
  numerische Packungen, Cent-/Bedarfsrechnung und dauerhafte Korrekturen ergänzt.
  Titelähnlichkeit allein gibt keine Eigenmarken-Zusammenführung mehr frei.
- Open-Prices-Import prüft Datum, Quellen-ID, Preisbasis, GTIN, OSM-Shoptyp,
  Händler und BW-Bezug; Seitenbudget, Wiederholungen, Prüfliste und Laufstatus
  ergänzt. Erster Pilot am 05.09.: drei GTINs, sieben unpassende Treffer,
  keine Veröffentlichung.
- Web nutzt ausschließlich die geprüfte Preisview und übernimmt beobachtete
  Standorte. Unterschiedliche Filialen werden nicht als Ein-Laden-Einkauf
  kombiniert. Neue strukturierte Artikel erhalten gekennzeichnete Symbolbilder.
- Remote-Prüfung für anon/authenticated/service_role mit zurückgerollten
  Testeinträgen bestanden. API-Negativtests prüfen konkrete Rechtefehler.
- Prüfstand dieser Erweiterung: 32 Webtests, 17 Backendtests, Webbuild und
  Browsercheck einschließlich strukturiertem Katalogfixture erfolgreich.

- Wiedereinstieg vom 05.09.2026 geprüft: claude-mem weiterhin deaktiviert,
  lokale Web-/Backendtests und Build erfolgreich; Supabase-Projekt inaktiv.
  Keine Behauptung einer dauerhaft behobenen Hook-Ursache.
- Ausführlichen Gesamtplan sowie Merkmalmatrix für alle 76 Seed-Produktarten
  und geplante Kinder-Joy-/Pokémon-Erweiterungen ergänzt.
- Neue Webgestaltung für Desktop und Mobil mit Einkaufszettel-Einstieg,
  sichtbarem Demo-/Beobachtungsstatus, Händlerabdeckung und Quellen/Datum an
  Produktkarten. Unbelegte Wochenangebotswerbung entfernt.
- Wirkungslose Filter entfernt; Produkte mit Preisbeobachtung sind auswählbar.
  „Einkauf vergleichen“ ersetzt die bisherige Kassenbezeichnung; personalisierte
  Coupons können auch mobil separat ein- und ausgeschaltet werden.
- Eigenmarken nur bei passender vollständiger Beschreibung zusammengeführt;
  unbekannte Marken sowie abweichende Bio-/Fettstufen als ungeprüfte Varianten
  erhalten. Markenerkennung verwendet Wortgrenzen, Multipacks bleiben vollständig.
- Bananen-Süßigkeiten und Schoko-Bananen als Süßigkeiten eingeordnet;
  Kategorien erkennen vollständige Wörter statt etwa „Eis“ innerhalb von „Reis“.
- Reproduzierbaren Playwright-/Edge-Check mit vier Bildschirmbreiten und
  Warenkorbfluss ergänzt; eigener Vite-Prozess wird unter Windows beendet.

- Reguläre, öffentliche App- und personalisierte Preise werden je Händler
  getrennt auf Aktualität geprüft; danach gewinnt die günstigste aktivierte
  Preisart. Bei Gleichstand wird die Variante ohne App-Bedingung bevorzugt.
- Erfundenen Rabatt-Prozentwert aus Angebotskarten entfernt. Ohne beobachteten
  Normalpreis zeigt die App keine rechnerische Ersparnis an.
- Warenkorbvergleich zeigt die echte Differenz zwischen Ein-Laden-Einkauf und
  Mehr-Läden-Aufteilung sowie den Hinweis, dass Fahrtkosten und Zeit fehlen.
- Standortanzeige nutzt den zur PLZ ermittelten Ort statt fest „Stuttgart“,
  meldet den Lookup-Status sichtbar und akzeptiert nur vollständige 5-stellige
  deutsche Postleitzahlen.
- Entfernte Warenkorbartikel können 6 Sekunden lang rückgängig gemacht werden;
  mobile Rabattbox und Such-/Standortleiste wurden gegen Überbreite gehärtet.
- Native iOS-Einkaufsliste um Ein-Laden-vs.-Mehr-Läden-Vergleich und getrennte
  Opt-ins für öffentliche App-Rabatte und personalisierte Coupons ergänzt.
- Drei Produktbarcodes über Open Food Facts verifiziert. Der Open-Prices-Dry-Run
  normalisiert damit 4 offen lizenzierte, aber klar veraltete Beobachtungen.
- Nicht passende Packshots für Barilla, Backpulver und Senf entfernt und den
  Seed-Katalog um GTIN-Prüfsumme, Eindeutigkeits- und Pflichtfeldtests gehärtet.
- Supabase-Smoke-Test prüft nun Rabatt-/Publikationsschema, aktuelle View sowie
  den gesperrten anon-Zugriff auf Rohpayloads und interne Update-Läufe.
- Data-API-Rechte für `service_role` explizit gemacht, direkte npm-Versionen
  gepinnt und eine restriktive Basis-CSP für die Web-App ergänzt.
- Unbegrenzte parallele Open-Food-Facts-Bildsuche entfernt: standardmäßig aus,
  optionales Entwicklungs-Opt-in mit höchstens 4 Suchen pro Ladevorgang.
- Preisvergleich korrigiert: pro Händler zählt die neueste aktive Beobachtung
  statt des historischen Tiefstpreises; abgelaufene und zukünftige Angebote
  werden ausgeschlossen.
- Fehlende Preise werden in Ein-Laden- und Mehr-Läden-Plänen als fehlend
  ausgewiesen. Unvollständige Summen heißen Teilsumme und können nicht mehr
  künstlich als günstigster kompletter Warenkorb erscheinen.
- Web-Warenkorb startet leer, bleibt lokal gespeichert und kann als validierter
  Link geteilt und wieder geöffnet werden.
- App-Rabatte standardmäßig deaktiviert; personalisierte Coupons besitzen ein
  separates ausdrückliches Opt-in. Erfundenes `Gültig bis` wurde entfernt.
- Native iOS-Liste um Mengen, Teilsummenhinweis und ShareLink ergänzt; iOS nutzt
  dieselbe Aktualitäts- und Rabattlogik wie die Web-App.
- Supabase-Zugriff gehärtet: RLS für `update_runs`, explizite Spaltenrechte,
  kein Browserzugriff auf Rohpayloads und private Standardrechte für neue
  Tabellen.
- RLS-respektierende Supabase-View für aktive neueste Preisbeobachtungen
  ergänzt, damit der Browser nicht mehr die vollständige Historie laden muss.
- Veröffentlichungs-Gate für Preisquellen ergänzt: neue Beobachtungen bleiben
  standardmäßig intern, nur lizenzgeprüfte Quellen werden per RLS publiziert.
- Täglichen Import auf Open Prices als Standardquelle begrenzt; ungeklärter
  kaufDA-HTML-Import ist deaktiviert. Update-Läufe und Importstatus werden
  protokolliert, Open-Prices-Zeilen plausibilisiert.
- GitHub Actions mit minimalen Rechten und vollständigen Commit-SHAs gehärtet;
  Web-Testworkflow, Dependabot und `SECURITY.md` ergänzt.
- Vitest- und Python-Regressionstests ergänzt; npm-Abhängigkeiten geprüft und
  alle gefundenen Audit-Warnungen durch kompatible Updates behoben.
- Recherche zu GitHub-Repositories, Skills, Reddit-/X-Erfahrungen, Tokenkosten,
  Memory, Security und Datenquellen in `docs/RESEARCH_REPOS_SKILLS.md`
  dokumentiert.
- App-exklusive Preise als eigene bedingte Preisart ergänzt: Web-Vergleich mit
  und ohne App-Rabatte, sichtbare App-/Aktivierungs-/Personalisierungshinweise,
  Warenkorbwarnung sowie entsprechende SwiftUI-Darstellung.
- Supabase-Preisbeobachtungen um App-Name, Coupon-Aktivierung,
  Personalisierung, Normalpreis, Gültigkeitsbeginn und Rabattbeschreibung
  erweitert; kaufDA-Treffer werden nur bei eindeutigen App-Markern als
  App-Rabatt klassifiziert.

- Web/PWA von einer Preisübersicht zu einer Shopping-Oberfläche mit
  Angebots-Hero, Händler-Leiste, Angebotskarten, Produktkarten und sichtbarem
  Warenkorb umgebaut.
- Web/PWA näher an die Shopping-Referenz angepasst: linke Leiste mit
  Shopbereichen und Filtern, obere Such-/PLZ-/Radius-/Warenkorb-Leiste,
  Prospekte-&-Deals-Tab und eigene Kassenansicht.
- Mobile Shopping-Ansicht überarbeitet: Navigation, Suche, Prospekte,
  Produktkarten, Marktvergleich, Warenkorb und Sparoptionen stapeln sich auf
  kleinen Displays sauber ohne überlappende Desktop-Spalten.
- Produktbilder werden in der Web/PWA über eine kuratierte Bildliste mit
  Open-Food-Facts-Packshots und echten Produkt-/Lebensmittelfotos gesetzt; die
  freie Open-Food-Facts-Suche ist nur noch Fallback für verpackte Produkte.
- Bekannte Prospektprodukte erhalten jetzt zuerst produktspezifische Packshots
  aus geprüften Quellen, z. B. Haribo Goldbären, Katjes Tappsy, Pringles,
  Milka Alpenmilch, Barilla Spaghetti, HiPP Fruchtbrei und Fairy Spülmittel.
- Standardkatalog von 51 auf 76 Produkte erweitert; gezielter Supabase-Import
  schrieb 25 neue Produkte und 144 neue kaufDA-Preisbeobachtungen für 21 neue
  Produkte.
- Standardkatalog auf konkrete Produkt-, Marken- und Packungsnamen umgestellt,
  statt nur generische Begriffe wie Butter, Schokolade oder Chips zu zeigen.
- Web/PWA erzeugt aus `price_observations.product_name` eigene Produktvarianten
  und macht Prospektdetails als einzelne Warenkorb-Produkte sichtbar.
- Prospektvarianten werden anhand ihres echten Angebotstitels neu klassifiziert,
  damit z. B. Apfelschorle, Babybrei oder Wurst nicht mehr im Äpfel-Tab landen.
- Kategorien um eine Produktart-Auswahl ergänzt, z. B. Chips, Gummibärchen,
  Kekse, Schokolade und Nüsse innerhalb von Süßigkeiten.
- Warenkorb mit Mengensteuerung, Entfernen, Warenkorb-Summe und Checkout-
  Vergleich ergänzt: günstigster Gesamtpreis in einem Laden vs. maximal
  günstige Aufteilung über mehrere Läden.
- Händlerdarstellung von falschen Logo-Kacheln auf klare markenfarbige Badges
  umgestellt und Marktvergleich pro Produkt auf den besten Preis je Händler
  verdichtet.
- Open-Prices-Import gegen das offizielle API-Schema geprüft und den nicht
  dokumentierten `country`-Parameter entfernt.
- Open-Prices-HTTP-Fehler pro Barcode abgefangen, damit der tägliche Import
  bei API-Ausfällen mit den übrigen Quellen weiterlaufen kann.
- kaufDA-Parser robuster gegen UTF-8/Windows-Mojibake, echte Umlaute,
  Euro-Zeichen und `Gültig bis`-Datumsangaben gemacht.

## 0.1.0 - 2026-05-09

- Projektordner in `Preisfuchs` umbenannt.
- SwiftUI-iOS-App mit Demo-Preisvergleich angelegt.
- Web/PWA-Testversion für Windows und Handy-Browser angelegt.
- Web/PWA kann Produkte aus Supabase laden und fällt bei fehlender Konfiguration auf Demo-Daten zurück.
- Web/PWA um PLZ-/Umkreisfilter, Filialadressen, Öffnungszeiten und näheres App-Design erweitert.
- Supabase-Schema für Produkte, Händler, Filialen und Preisbeobachtungen angelegt.
- Supabase-Smoke-Test und Setup-Anleitung ergänzt.
- Supabase-Migrationsordner für GitHub-Integration ergänzt.
- Täglichen GitHub-Actions-Workflow für Preisupdates vorbereitet.
- Automatischen kaufDA-Angebotsimport in den täglichen Preisjob integriert.
- Standard-Produktliste für Lebensmittel-MVP erstellt.
- Standard-Produktliste auf 51 Lebensmittel in neun Kategorien erweitert.
- Web/PWA-Design mit Kategorie-Navigation, Lebensmittelbildern, Produkt-Hero und
  Bildkarten überarbeitet.
- Supabase mit erweitertem Produktkatalog und 549 Preisbeobachtungen aktualisiert.
- Fuchs-Logo, Händler-Logo-Badges und aufklappbare Einkaufsliste oben rechts
  ergänzt.
- Web/PWA lädt bis zu 5000 Preisbeobachtungen aus Supabase und zeigt in der
  Hauptauswahl nur Produkte mit echten importierten Preisen.
- kaufDA-Import um mehrere Suchbegriffe und Händler-Alias-Erkennung erweitert;
  letzter Import: 549 Preisbeobachtungen für 48 Produkte.
