# Memory

## Plus-Ansicht (02.01.2027)

- Auf iPhone und Android ist der Jahrestarif vorausgewählt, sofern der Store ihn anbietet.
  Preis und Probezeit richten sich nach dem jeweils verfügbaren Angebot für das Konto.
  Erst der Kaufbutton öffnet den Store-Dialog.
- Die Web-App zeigt den Kontostatus und die geplanten Tarife ohne Kaufmöglichkeit.
  Die Verkaufsfreigaben und der bei Apple eingereichte Build 20 bleiben unverändert.
  Die Verteilung der neuen App-Ansicht und die Kaufprüfung am Gerät stehen aus.

## Direktanzeige unter „Angebote“ (01.01.2027)

- Die Testanzeige lässt sich nur in der Entwicklung einschalten. Eine echte Kampagne braucht
  eine neue App-Version. Persönliches Plus, Gruppen-Plus oder ungeklärter Status schließen die
  Anzeige aus. [Technische Voraussetzungen](docs/MONETARISIERUNG.md#technik)

## Plus-Einrichtung und Testverteilung (30.–31.12.2026)

- Apple und Google Play enthalten die deutschen Abo-Entwürfe mit 0,99 € im Monat, 9,99 € im Jahr und
  jeweils zwei Wochen Probe für berechtigte Neukunden. RevenueCat führt die Produkte beider Stores in `standard`.
- RevenueCat meldet für Apple und Google Play gültige Zugangsdaten. Die Play-Prüfung umfasst Käufe und
  beide Katalogabfragen. Das Google-Dienstkonto hat die App-Rechte für Korblo und die zwei für die
  Kaufprüfung erforderlichen Kontoberechtigungen.
- Ein Kauf von `plus_monat_test` im RevenueCat Test Store wurde am 30.12.2026 mit dem Web-SDK bestätigt.
  Der Sandbox-Beleg aktivierte `plus` für das synthetische Testkonto. Die App-Store- und Play-Käufe werden
  mit den jeweiligen Store-Sandboxes gesondert geprüft.
- Der App-Kandidat `apps/plus-store-probe` zeigt die tatsächlichen Store-Preise und die bestätigte Probe.
  Die persönliche Gratiszeit zeigt ihr eigenes Enddatum. Käufe werden vor der Freigabe mit einem
  Store-Testkonto geprüft. [Anleitung und Prüfungen](docs/PLUS_STORE_ANLEITUNG.md)
- Android 0.0.47 (Build 52) aus `cf165ca` ist im bestehenden internen Test aktiv. Die Play-API hat
  VersionCode 52 mit `completed` bestätigt. Der Knopf für den Play-Testkauf zeigt den Folgepreis
  aus dem Store. Die Kaufprüfung setzt dieselbe serverseitig bestätigte
  Korblo-E-Mail wie das Play-Lizenztestkonto voraus. Der Gerätetest prüft im Google-Play-Dialog die
  ausdrücklich gekennzeichnete Testzahlung mit Testkarte.
  [Build und Emulatorprüfung](https://github.com/HamidK193/Korblo/actions/runs/52863483118)
  [Play-Status](https://github.com/HamidK193/Korblo/actions/runs/52869147811)
- iPhone 1.0.1 (Build 18) aus `8e15a81` ist in TestFlight in „Freunde & Familie“ verfügbar.
  Die Simulatorprüfung deckt die Anzeige gespeicherter Körbe und die Plus-Ansicht als Gast ab.
  Die Kaufprobe prüft StoreKit-Sandbox vor Kauf und Wiederherstellung und verwendet eine eigene
  RevenueCat-Kennung. Der signierte Upload war erfolgreich. Nach HTTP 422 beim Beta-Submit
  bestätigte eine lesende Apple-Abfrage `APPROVED` und `IN_BETA_TESTING` in der bestehenden Gruppe.
  [iPhone-Prüflauf](https://github.com/HamidK193/Korblo/actions/runs/52870377607)
  [TestFlight-Status](https://github.com/HamidK193/Korblo/actions/runs/52876333065)
- Auf Betreiberwunsch endete die offene Plus-Gratisphase für alle Konten am 30.12.2026 um
  20:30 UTC. Die persönliche Freigabe des Betreiberkontos wurde beendet. Die Live-Prüfung
  von `my_plus()` bestätigte für dieses Konto `active: false`. Die native Kaufprobe läuft in
  der jeweiligen Store-Sandbox.

## Einkauf für Haushalt und Küche (29.12.2026)

- [Alltagseinkauf](docs/ALLTAGSEINKAUF.md) erfasst Artikel, Suchbegriffe und Preisabdeckung getrennt.
  Die gemeinsame Suche erkennt 50 Haushaltsgruppen auf Deutsch, Englisch und Türkisch. Der offene
  Packungsextrakt liegt in `data/alltag_katalog_seed.json`, redaktionell belegte Einzelartikel in
  `data/redaktionelle_katalogartikel.json`. Die Quellen belegen Stammdaten. Vor einer Preisanzeige
  braucht es eine gültige Beobachtung. Zwei widersprüchliche Packungen bleiben aus der gezielten
  Haushaltssuche.
- Die Website führt direkt zum Angebotsvergleich und zum gemeinsamen Korb. Die öffentliche Seite
  `/einkaufskosten-vergleichen/` erklärt Teilsummen und ist über die Sitemap erreichbar. Das Skript
  für alte App-Links verwendet im HTML eine Versionskennung, damit der CDN-Cache den neuen Einstieg unterstützt.
- `/android/` erklärt den internen Play-Test mit bestehender Einladung und zeigt eine Aufnahme des
  geteilten Korbs. `/iphone/` erklärt den TestFlight-Zugang. Die Web-Suche und der Artikelkatalog
  lassen echte Artikel ohne Preis in den Korb.
- Bestätigte Konten mit Anlagedatum vor dem öffentlichen App-Start bekommen ab dem Start drei
  Kalendermonate Plus. Das tatsächliche Startdatum wird einmal beim Release gesetzt. Der Server
  liefert die Gratiszeit als persönliche Freigabe über `my_plus()`.
- Tarifentscheidung vom 29.12.2026 für Deutschland: 0,99 € brutto pro Monat und 9,99 € brutto pro Jahr.
  Berechtigte Neukunden können 14 Tage im Store testen. Ohne fristgerechte Kündigung läuft das Abo
  zum gewählten Tarif kostenpflichtig weiter. [Preise und Fahrplan](docs/MONETARISIERUNG.md)
- Die neuen Basics-Motive für Toilettenpapier, Küchenrollen und Magerquark bestanden den Blindvergleich.
  Drei geprüft zugeordnete Originalfotos ergänzen die Bildrunden. Bei bepreisten Artikeln blieben nach
  dem Abgleich 357 von 1.253 sichtbaren Katalogtreffern ohne Bild-URL.

## Bildarbeit wieder aufgenommen (27.12.2026)

- Bildlücken an der öffentlich ausgelieferten Bild-URL und am aktuellen Preis prüfen. Der erste
  Abgleich ergab 119 Lücken unter 986 bepreisten Katalogtreffern, davon 77 seit dem 21.12. angelegt.
- Basic-Butter `butter_250` nutzt ein markenfreies Studiofoto. Bei Markenartikeln bleiben exakt
  zugeordnete Originalfotos eine Option, wenn die Studioaufnahme Aufdrucke verändert.
- Der Bildjob gleicht nach den Zuordnungen die Bildkennzeichen im Suchindex ab. Der frühere Aufruf
  im deaktivierten BW-Seed erreicht die regulären Preisläufe nicht.

## Sprachübergreifende Katalogsuche (21.12.2026)

- iPhone, Android und Web senden Suchanfragen online an `catalog_page`. Die kuratierte Zuordnung
  englischer und türkischer Begriffe liegt in `20261221193434_katalogsuche_sprachen.sql` und gilt
  unabhängig von der Oberflächensprache. Offline bleibt die Abdeckung auf den verfügbaren lokalen
  Katalog und die jeweilige lokale Suchlogik beschränkt.
- Der SQL-Prüflauf deckt `water` und `su`, Anfragen mit Marke oder Packungsgröße, Preisfilter und
  Folgeseiten ab. [Suchvertrag](docs/SUCHE.md#deutsch-englisch-und-türkisch) · [SQL-Prüfung](https://github.com/HamidK193/Korblo/actions/runs/50926574794)

## Erster Nutzen und Vertrauen (20.12.2026)

- Den ersten Korbvergleich ohne Konto ermöglichen. Optionale Rechte, Bewertung und Feedback an
  den passenden Nutzungsschritt knüpfen. Beispiele als Demo zeigen und Preisbeobachtungen datieren.
- Die ersten drei Store-Motive zeigen Angebote, den Korbvergleich und gemeinsames Einkaufen.
  Website, App-Zustände und Abnahme folgen [Erster Nutzen und Vertrauen](docs/ERSTER_NUTZEN_UND_VERTRAUEN.md).
- Der Packshot-Folgelauf akzeptiert erfolgreiche Datenbankläufe aus demselben Repository auf `main`.

## Gemeinsam einkaufen und Angebotskarten (20.12.2026)

- Tester-Feedback vom 20.12.2026: Die Korbverwaltung im Menü „…“ und die Einladungen im Profil
  wurden nicht gefunden. Nach der ersten Änderung nahm die zusätzliche Schaltfläche „Körbe verwalten“
  zu viel Platz im Korbkopf ein. Für den nächsten Stand führt der Korbname mit Abwärtspfeil zur Übersicht.
  Im Profil bleibt „Körbe verwalten“ der Einstieg zu eigenen Körben, gemeinsamen Körben und Gruppenaktionen.
- „Teilen“ steht im Korb neben „…“. „Gemeinsam bearbeiten“ führt zur Einladung, „Als Kopie senden“
  erstellt eine Kopie. Bei ungeteilten Körben erscheint ab drei Artikeln der schließbare Hinweis
  „Zusammen einkaufen?“. Geteilte Körbe zeigen die Beteiligten und kennzeichnen Beiträge anderer.
- Ein Tipp auf die Korbzeile wechselt direkt. In jedem Gruppenabschnitt und auf der Gruppenseite
  ist „Neuer Korb“ sichtbar, auch bei null Körben.
  Das Namensformular speichert in der ausgewählten Gruppe und öffnet den Korb nach erfolgreichem Erstellen.
- Die App-Einführung enthält „Gemeinsam einkaufen“. Gruppeneinladungen führen über `/einladung/` zur
  eingerichteten App oder zur Web-App. Ältere Links mit `/app/?einladung=…` bleiben nutzbar. Der Link
  enthält den Code für den automatischen Beitritt und bleibt bei Bedarf bis nach der Anmeldung erhalten.
  Die Zuordnungsdateien für iOS Universal Links und Android App Links sind live. Die Prüfung mit den
  installierten signierten Testversionen steht aus. Die manuelle Code-Eingabe bleibt verfügbar.
- Auf Produktkacheln sitzt das Rabattfeld oben links im Bild. Angebotspreis und durchgestrichener
  Normalpreis stehen in einer Zeile. Karten einer Reihe sind gleich hoch. Kette und Beobachtungsdatum
  stehen unten. Die Angebotsfarbe ist `#C2341D` im hellen und `#FF8F73` im dunklen Design.
  [Vorgaben und Abnahme](docs/UX_V3_EINFACH.md)

## UX v3 aus dem Tester-Feedback (17.–18.12.2026)

- Start, Korb und Suche bleiben auf kleinen Bildschirmen auf die wichtigsten Aktionen konzentriert.
  Gespeicherte Körbe zeigen nach Möglichkeit bereits auf Start den günstigsten Laden und die Summe.
  Bei fehlenden Preisen steht „Teilsumme“. Die Abnahme prüft iPhone 13, iPhone SE und kleine Android-Geräte.
- Kurze Suchbegriffe wie „Wasser“, „Katzenfutter“ und „Schokolade“ sollen auch passende Unterarten ohne den Oberbegriff
  im Artikelnamen finden. Die gemeinsame Katalogabfrage gilt für iOS, Android und Web. Nach einer
  erfolgreichen Antwort zeigen die Clients deren Reihenfolge und wenden die aktiven Filter an.
  Belegte Unterarten stehen im optionalen Feld `search_kind`. Unter den ersten Treffern können bis zu drei
  Suchvorschläge zu sichtbaren Produktarten stehen. Sortenoffene Angebote behalten ihre bisherige
  Kurzbeschreibung. Die Testfälle stehen in `docs/UX_V3_EINFACH.md`.
- „Für Einkauf kopieren“ übernimmt einen gespeicherten Korb in eine Arbeitskopie. Der Originalkorb
  bleibt nach dem Einkauf für die nächste Verwendung verfügbar.
- Der Korb lässt zwischen „Ein Laden“ und „Günstigster Preis je Artikel“ wählen. Die automatische
  Auswahl zeigt die Ladenkombination, wenn sie in einem Korb mehr Artikel mit Preis abdeckt als jeder
  Einzelladen. Der Einkaufsmodus gruppiert nach Laden. Fehlende Preise bleiben offen und in der
  Abdeckung sichtbar. Regeln und gemeinsame Testfälle stehen in `docs/LISTE_PLAN.md`.
- Die Web-App übernimmt beim Öffnen einer Startkarte deren Produktbild als Rückfall. Der Produktdialog
  gleicht die Artikel-ID ab, damit gleich große Varianten wie Gerolsteiner Naturell und Sprudel getrennt
  bleiben. Der veröffentlichte Fix wurde am Gerolsteiner-Dialog im Browser geprüft.

## Studiofotos in kurzen ImageGen-Läufen (16.12.2026)

- Am 18.12.2026 hat der Betreiber die Bildarbeit gestoppt. Die Orca-Automation
  `Korblo – Studiofotos prüfen und weiterführen` ist deaktiviert, die Studio-Terminals sind geschlossen
  und der PC-Wächter ist aus. Bildläufe erst nach Freigabe wieder starten.
- Artikel aus der aktuellen Bildlücke abfragen. Je Artikel die genaue Packung, Sorte und Menge anhand einer
  Vorderseitenvorlage bestätigen. Vorschläge ohne eindeutige Vorlage halten die übrigen Bilder nicht auf.
- Kleine Gruppen parallel in ImageGen erzeugen, eine Fassung je Artikel. Zeiten ab Start festhalten und nach
  60 Sekunden je Gruppe den Zuwachs melden. Alte PC-Experimente mit einer abhängigen Modellwarteschlange
  wurden gestoppt. `korblo-pc-waechter.timer` ist für diesen alten Ablauf deaktiviert.
- Als Nächstes das Bild direkt mit der Vorlage vergleichen. Kritische Abweichungen einzeln nacharbeiten.
  Freigegebene Bilder in einer eigenen Gruppe sofort veröffentlichen. Vorlagen bleiben lokal.
- `backend/jobs/studio_packshots.py report <batch.json>` rechnet die Minutenbilanz aus den gemessenen
  Erzeugungszeiten. `bundle` erstellt das Release-Archiv und die Einträge für `data/eigene_bilder.json`.
  Der Publizierjob übernimmt `studio-…`-Archive. `live` prüft danach Bild und Vorschau je Katalogartikel
  über die öffentliche Supabase-URL und den öffentlichen Schlüssel (`SUPABASE_URL`, `SUPABASE_ANON_KEY`).
- Pilot mit drei Gruppen und zehn Fassungen: je Gruppe in Minute eins 2/2/1 und in Minute zwei 1/2/2.
  Fünf neue Bilder freigegeben und Originalgröße sowie Vorschau live geprüft. Fünf Fassungen mit abweichenden
  oder aus der Vorlage nicht belegbaren Aufschriften zurückgehalten.

## Eigene Produktbilder (Betreiberentscheidung 16.12.2026)

- Zuerst Artikel mit Preis ohne Bild ergänzen. Danach vorhandene Originalfotos nach derselben Methode ersetzen.
- Markenartikel aus einer exakten Vorlage als neues Studiofoto rendern. Packungsform, Marke, Sorte, Aufdruck
  und Menge müssen stimmen. Die Vorlage vor der Freigabe mit dem fertigen Bild vergleichen.
- Prospektfotos dienen intern als Referenz. Veröffentlicht wird das freigegebene Studiofoto. Quellen und
  Lizenzhinweise bleiben gesammelt auf „Datenquellen“.
- Lose Ware und Frischfleisch ohne Marke können als neutrales Motiv ohne Vorlage gezeigt werden.
- Die älteren Ersatzläufe regen83–86 wurden gestoppt. Offene Nachbesserungen warten, solange Bildlücken Vorrang haben.
- Bei Prospektvorlagen auf Menge, Altersangaben, Siegel und Nutri-Score achten. Der Prüfablauf erkannte diese
  Fehler bei der Stichprobe vom 16.12. nur teilweise. Eine Fassung pro Artikel dauerte im Lauf
  `kda16-details` im Median 11 Sekunden reine Erzeugung. Bei den Prospektvorlagen prüfen wir in kleinen
  Gruppen, bevor wir vergleichbare Vorlagen gesammelt rechnen lassen.
- Am 16.12. wurden die PC-Läufe `kda16-runde1` bis `kda16-runde6` gesichtet. Die jeweiligen
  `out/manifest.json` und `out/report.json` auf dem PC zeigen die schon versuchten Artikel.
  16 neue Studiofotos und ein bereits geprüftes Foto für ein zweites identisches Angebot
  ergänzen 17 Artikel. Kleine optische Mängel der freigegebenen Fassungen stehen in `data/nachbessern.json`.

## Produktansichten auf allen Plattformen (16.12.2026)

- Quellen, Urheber und Lizenzlinks gehören gesammelt auf „Datenquellen“. Die Produktansicht, Produktkarten
  und Suchergebnisse zeigen Produktinformationen und das Datum jeder Preisbeobachtung. Die Attribution der
  Kartenanbieter steht an der interaktiven Karte.
- Bei einem Angebot ohne bezifferbaren Rabatt steht „Angebot“. Zeiträume und Preisbedingungen
  einmal nennen. Die Darstellung auf Produktkacheln folgt dem Stand vom 20.12.2026 oben.
- Preisverlauf zeigt die niedrigste veröffentlichte Beobachtung je Tag. App- und personalisierte Rabatte sind
  ausgenommen. Hilfetexte und leere Zustände verwenden durchgehend dieselbe Typografie.
- Vor neuen Testversionen die Typografie und Bedienung auch in aufgeklappten Bereichen prüfen. Dazu zählen
  Preisverlauf, Preisalarm, Marktpreise, Filter und Dialoge auf iOS, Android und Web. Der Rundgang umfasst
  Start, Suche, Angebote, Korb und Profil mit großer Schrift sowie hellem und dunklem Design.

## Suche: Zeitgrenze und Abfragepläne (14.12.2026)

- anon hat eine Zeitgrenze von etwa 3 s; kalte Aufrufe brauchen ein Mehrfaches der warmen. Nichts in `catalog_page`
  über die ganze Sicht `public_catalog_articles` rechnen (Bild-Joins, off_products, has_price): Treffer aus
  `catalog_articles` + `products`, Sicht nur für die Zeilen der Seite (lateral über article_id).
- Abfragepläne und Vergleiche als anon: `db-sql-check.yml` mit einer Testdatei auf einem eigenen Zweig, Ausgabe per
  `raise exception` (Management-API zeigt sonst nichts). Zweige nur in einer eigenen Arbeitskopie
  (`git worktree add ../preisfuchs-daten <zweig>`), nie im gemeinsamen Ordner wechseln; zwei Läufe gleichzeitig
  bricht GitHub ab (gleiche concurrency-Gruppe wie db-migrate).

## Basics: Ketten, kaufDA-Lücken, Dubletten (14.12.2026)

- Basics zeigen nur Händler aus der Tabelle `retailers`; `public_basic_prices.chain_name` ist der Kettenname
  (`retailers.chain_name`, sonst `name`; „Netto“ für netto_md und netto_dansk). `retailer_name` bleibt der Händler
  (Umkreis-Regel je Firma). Neue Kette: in `osm_stores_agent.RETAILERS` und `data/chains.json` eintragen.
- kaufDA: Penny heißt dort `Penny-Markt`; Netto schreibt Grundpreise als „(5.52 / kg)“. Norma zeigt bei kaufDA nur
  Prospektseiten ohne einzelne Angebote (nicht lesbar). Aldi Süd fehlte am 14.12. früh nur, weil der neue Prospekt
  erst ab dem Tag galt.
- Herstellermarke nur im Namen (kaufDA ohne Markenfeld): `store_brands.maker_brand_in_name` mit
  `data/herstellermarken.json` (aus dem Katalog erzeugt, allgemeine Wörter und Handelsmarken entfernt). Im Katalog
  stehen viele Handelsmarken als brand_type unknown (Culinea, GutBio …); neue in `handelsmarken.json` eintragen.
- Mit 90 statt 30 Tagen kämen viele Open-Prices-Regalpreise in die Basics (z. B. Milch 3,5 % von 2 auf 7 Ketten);
  das 30-Tage-Fenster ist eine Entscheidung der Koordination vom 13.12.
- Dubletten (gleicher Artikel, andere Barcodes; 14.12.: 1.104 Gruppen, 115 mit Preis) nicht in `catalog_page`
  zusammenführen: Schon Bild-Spalten oder Regex je Treffer bringen die Suche über die Zeitgrenze (57014). Wenn,
  dann vorberechnet (Spalte an `catalog_articles`, Job), und `public_catalog_articles` nur mit der Bilder-Zentrale ändern.

## Basics: nur Handelsmarken, höchstens 30 Tage (13.12.2026)

- Ein Basic-Preis kommt nur von Ware ohne Marke oder mit Handelsmarke (`brand_type = private_label`); Herstellermarken
  sind eigene Markenartikel. Handelsmarken stehen in `data/handelsmarken.json`, erkannt über `backend/jobs/store_brands.py`.
  Neue Handelsmarke: dort eintragen; vorhandene Zeilen bekommen `private_label` erst beim nächsten Lauf der Quelle.
- `public_basic_prices` nimmt nur Beobachtungen der letzten 30 Tage. Basics ohne Preis stehen nicht in
  `public_basic_summary`; die Apps dürfen in „Günstig in deiner Nähe“ nur Typen aus dieser Sicht zeigen.
- Packungstexte: `pack_labels.display_package` schreibt einheitlich („1,25 l“, „1 kg“, „4 × 120 g“) und rundet nur,
  wenn daraus eine Aufteilung wird („7,931 l“ → „24 × 0,33 l“). relabel-packages bricht nach ~20.000 Einzel-Updates
  mit RemoteProtocolError ab; einfach erneut starten, der Lauf ist wiederholbar.

## GitHub-Zeitpläne verspätet: Zeitgeber auf dem Koordinationsrechner (13.12.2026)

- GitHub startet geplante Läufe (`schedule`) in diesem Repository seit Anfang Dezember 9 bis 17 Stunden zu spät
  („Daily price update“ 05:00 UTC lief am 12.12. um 20:14). Die Preise kamen dadurch abends statt morgens.
- Seit 13.12. 07:12 UTC stößt der systemd-User-Timer `korblo-ausloeser` auf dem Koordinationsrechner alle
  10 Minuten die zeitkritischen Workflows an: Partner feeds 04:15, Daily price update 05:00, kaufDA Mo/Do 05:30,
  Price alerts 07:45 (UTC) und `ios-testflight-external` alle zwei Stunden mit `pending_only=true`. Er startet einen
  Workflow nur, wenn seit dem Fälligkeitszeitpunkt noch kein Lauf da ist (Nachholfenster 20 h, TestFlight 2 h).
  Skript lokal unter `~/.config/korblo/zeitplan/ausloeser.py`, nicht im Repository, ohne eigene Schlüssel
  (nutzt die `gh`-Anmeldung). Die GitHub-Zeitpläne bleiben als Rückfall; doppelte Läufe schaden nicht.
- Neue zeitkritische Workflows dort in `JOBS` eintragen. Prüfen: `systemctl --user list-timers korblo-ausloeser.timer`,
  Protokoll: `journalctl --user -u korblo-ausloeser`.

## Android nach dem Umbau (13.12.2026)

- Die Betreiberwünsche vom 12.12. sind auf `main` umgesetzt (Commits 9cf6850, 6eb4f89, ef3f440, d0a14e4, Prüfung
  3e93e1f). Wichtige Bausteine: `lib/chain-logos.ts` + `data/chain-badges.ts` (Logos nur aus `chain_logos`),
  `components/scheme-curtain.tsx` (Hell/Dunkel), `lib/recent-products.ts` und `lib/result-layout.ts`
  (eigene kleine Speicher statt AppState), `components/result-bar.tsx`, `filter-sheet.tsx`, `product-list.tsx`
  (ein Filter-Stil für Suche, Angebote, Kategorie, Markt), `components/system-states.tsx` → `OfflineBanner` als
  die eine Daten-Hinweiskarte.
- Regel: Listen aus `products` immer über eine Funktion mit `priceData` als erstem Argument berechnen
  (`productsFor(priceData)`), sonst rechnet der React Compiler sie nicht neu. `__tests__/react-compiler.test.ts`
  prüft, welche Dateien der Compiler überspringt (`KNOWN_SKIPS`).
- Nicht auf Gerät geprüft: Statusleisten-Fläche über NativeTabs, Startbild → Animation, Profil-Scrollposition,
  Plan-Karte bei Schrift 1,3. Offen: Umbau ohne `key={scheme}`, Aufräumen (`HomeStores`, `DemoNotice`,
  `StatusBarCover`, `Chain.logo`), `KNOWN_SKIPS` leeren, Demo-Seeds aus der Produktivversion.

## iPhone-App wie Android (12.12.2026)

- Die iPhone-App ist nach dem gemeinsamen Konzept umgebaut (`docs/APP_ABGLEICH.md`, Team-Vertrag und Stand in
  `docs/IOS_ANGLEICHUNG_PLAN.md`). Grundlage: `KorbloTheme.swift` (Maße, Fredoka), `AppColors.swift`,
  `KorbloComponents.swift` (Bausteine), `ProductTile.swift` (Kachel, Reihe, Raster), `CategoryStyle.swift`,
  `Wording.swift` (alle Korb-Wörter und Tab-Namen). Neue sichtbare Texte mit „Korb“ nur über `Wording`.
- Kein Mac vorhanden: Jede Änderung wird über `ios-checks.yml` geprüft (manuell starten). Die Oberflächentests
  laden Bilder als Artefakt `ios-screenshots` hoch; `LiveScreenshotTests` zeigt die App mit echten Daten.
  Startargumente für Tests stehen in `LaunchFlags.swift`.
- Seiten mit eigenem Kopf (Start, Angebote, Korb) blenden die System-Navigationsleiste aus und zeigen den Titel
  in Fredoka (`ScreenTitle`).
- Externer TestFlight-Test seit 13.12.2026: Gruppe „Freunde & Familie“ mit öffentlichem Link, Adressen im
  Secret `TESTFLIGHT_TESTERS`, Skript `ios/scripts/testflight_external.py` (Workflow „iOS TestFlight extern“,
  Job `external` in `ios-testflight.yml`). Adressen, Kontakt und Link stehen in keiner Datei und keinem Protokoll.
  Erster eingereichter Build: 1.0 (261212.2047). Apple prüft je Version nur einen Build zur selben Zeit; ein
  weiterer „wartet“ und wird alle zwei Stunden nachgereicht (`pending_only`). Weil GitHub geplante Läufe in diesem
  Repository viele Stunden verspätet startet, löst das seit 13.12.2026 der Zeitgeber der Koordination aus
  (`korblo-ausloeser`); der Zeitplan im Workflow ist Rückfall, der Handweg Ersatz (`docs/STORES.md`).
- Build-Nummern zählen seit 13.12.2026 fortlaufend 1, 2, 3 … über alle Versionen (Betreiberentscheidung), erste
  Version damit 1.0.1. Quelle: höchste einfache Nummer in App Store Connect plus 1
  (`ios/scripts/marketing_version.py --build-number`); die Datumsnummern der Version 1.0 zählen nicht. Die App
  zeigt „Korblo · Version 1.0.1 (1)“ (`ProfileAppInfo`). `PF_BUILD_NUMBER` von Hand nur im Notfall setzen.
  Erster Build so: 1.0.1 (1) vom 13.12.2026 (Karte mit Filialen), in der externen Gruppe und zur Beta-Prüfung
  eingereicht. Die App-Store-Version heißt seitdem 1.0.1 (vorher 1.0, in Vorbereitung).
- „Meinen Standort verwenden“ (`ApproximateLocation.swift`, seit 13.12.2026): `ApproximateLocator` fragt den
  ungefähren Standort einmal ab (Info.plist `NSLocationDefaultAccuracyReduced`), `PostalCodeGeocoder` rechnet
  ihn über Apple in die Postleitzahl um; nur sie geht an den Server. Knopf `UseMyLocationButton` im
  Standort-Blatt und in der Einführung. App-Datenschutz: „Ungefährer Standort“ angeben
  (`docs/APP_STORE_RELEASE.md`).
- Karte im Standort-Blatt (`StoreMap.swift`, MapKit): Filialen der Standardketten im Umkreis
  (`NearbyStores.branches`), Umkreis als Kreis. Kacheln, die sich überdecken würden, fallen zu einer Kachel mit
  Zähler zusammen (`NearbyStores.groups`, `StoreMap.groups`; neu gruppiert nach jeder Kamerabewegung, nur für
  den sichtbaren Ausschnitt mit Rand). `LocationPreviewModel` lädt Filialen nur
  neu, wenn der Umkreis größer wird als der geladene. Das Blatt schließt man in Tests über „Abbrechen“, ein
  Wisch verschiebt die Karte.
- Markt-Logos nur aus der Datenbank (`ChainLogoCatalog`, Tabelle `chain_logos`), sonst Kürzel in Kettenfarbe
  (`ChainBadge` im Kit, gleiche Werte wie Android). Die geladenen Logos liegen im Cache-Ordner des Geräts.
- Bitte um Bewertung (Auftrag A5, 13.12.2026, noch in keinem Build): Regel in `ReviewPrompt` (Kit: ab dem zweiten
  abgeschlossenen Einkauf, 122 Tage Abstand, also höchstens dreimal in zwölf Monaten), Speicher
  `ReviewPromptStore`, Auslöser im Korb (`ShoppingScreen`, eine Sekunde nach dem Schließen des Einkaufsmodus, nur
  `requestReview`, kein eigener Dialog). Mit Beispieldaten nie; in TestFlight zeigt Apple die Abfrage nicht.
  „Korblo weiterempfehlen“ im Profil unter „Hilfe“ teilt `Wording.recommendText`.
- Offen: mehrere Körbe, Plus-Testphase liest den Server-Schalter noch nicht (`PlusScreen.isOpenPhase`),
  Standort nur PLZ.

## Arbeitsbereiche und Koordination (12.12.2026)

- Betreiberentscheidung: Ein Chat „Koordination“ (Workspace „Zentrale“, Hauptordner) verteilt Aufträge und
  sammelt offene Entscheidungen. Bereiche: Zentrale (Bilder, Daten), Website (neu, eigene Arbeitskopie),
  Apps & Domain (iPhone, Android, Stores, Domain), Marketing (neu), Monetarisierung (neu), Steuer (nur lokal).
  Regeln: `docs/KOORDINATION.md`. Ist der Betreiber weg, arbeiten die Chats weiter und fragen die Koordination.
- Der Workspace „Android-Arbeitskopie“ (Zweig `android-umbau`) ist der Arbeitsordner des Android-Chats und wird
  benutzt. Nicht entfernen, auch wenn dort kein Chat geöffnet ist.
- Das Orca-Projekt heißt „Korblo“. Der Ordner auf der Platte heißt weiter `Preisfuchs`: Pfade in Sicherung,
  Bild-Jobs und laufenden Chats hängen daran.

## Android: Darstellung auf allen Geräten, Standort nur PLZ oder Ort (11.12.2026)

- Ursache abgeschnittener Symbole: expo-symbols zeichnet Material Symbols auf Android als Text in festem
  Kasten size × size, ohne `allowFontScaling={false}`. `Icon` in `mobile/src/components/ui.tsx` rechnet die
  Systemschrift (`fontScale`) heraus. Neue Symbole immer über `Icon`, nie direkt `SymbolView`.
- Systemschrift begrenzt: `AppText`/`DisplayText` höchstens 1,25-fach (ab Größe 22: 1,1-fach), Eingaben über
  `AppTextInput` (statt `TextInput`). Schrift-Kacheln der Produktbilder skalieren gar nicht.
- Standort (Betreiberentscheidung 11.12.2026): nur ein Feld „PLZ oder Ort“ plus Umkreis, dazu „Ungefähren Standort
  verwenden“; keine Straße mehr. Im Onboarding fragt die App die Freigabe erst auf Knopfdruck.
  `mobile/src/lib/place.ts`: Geocoder des Geräts, sonst Mittelpunkt der Filialen dieser PLZ/dieses Orts aus
  `stores` (Supabase), sonst PLZ-Gebiet (erste vier Ziffern). Einstellungen speichern jede erfolgreiche Suche sofort.
- Offen iPhone: `LocationSheet.swift` nimmt schon nur die PLZ (keine Straße); Eingabe eines Orts statt PLZ fehlt dort noch.

## Produktinfos aus Open Food Facts (11.12.2026)

- Quelle: kompletter OFF-Export auf Hugging Face (`food.parquet`, ODbL), weil die OFF-Suche ein Konto verlangt
  und die Einzel-API auf 100/min begrenzt ist. `backend/jobs/off_details_agent.py` + `off-details.yml` (monatlich,
  2. des Monats). Erster Lauf: 29.763 Barcodes, 25.223 mit Angaben geschrieben.
- Anzeige in allen drei Apps nur für Barcode-Artikel, nicht für Basics; Allergene als die 14 EU-Hauptallergene.
- iPhone: `ProductDetails.swift` liest `off_products` mit einfachem `JSONDecoder()` (Nährwert-Schlüssel wie
  `energy-kcal_100g` nicht umwandeln).
- Datenpartner: Offerista/ShopFully und Bonial anfragen (Entwürfe in `docs/DATENQUELLEN_UND_HAENDLER.md`);
  der Betreiber schickt sie selbst.
- 11.12.2026 16:30: GitHub Actions startet keine Jobs mehr („payments have failed or spending limit“).
  Betreiber muss Billing prüfen; bis dahin laufen weder Preisjobs noch Prüfungen oder Deploys.

## Packungen: immer mit Aufteilung (11.12.2026)

- Betreiberentscheidung 11.12.2026, ersetzt die vom 10.12.: Kästen und Mehrfachpackungen stehen überall als
  „6 × 1 l“, „12 × 1 l“, „20 × 0,5 l“, nie als „6 l (Kasten)“ oder „2 l (Mehrfachpackung)“. Ist die Aufteilung
  nicht eindeutig, gilt die übliche Kastenform (`CASE_SPLITS`/`BEER_SPLITS` in `kaufda_offers_agent.py`).
- Größe aus dem Grundpreis: nur Größen, die genau den Grundpreis ergeben (3,99 € bei 2,02 €/l = 6 × 0,33 l,
  nicht 2 l). Vorher wurde 1,98 l auf 2 l gerundet (Lidl-Cola-Dosen standen als „2 l“ da).
- Gilt für jedes Produkt und jede Quelle: gemeinsame Regel `backend/jobs/pack_labels.py` (`display_package`), genutzt
  von kaufDA, Open Food Facts, Open Prices und Partnerfeeds; „340 g (4 x 85 g)“ → „4 × 85 g“, „9l“ Wasser →
  „6 × 1,5 l“. Bestand: Workflow „Relabel packages“ (606 Produkte laut Vorschau vom 11.12.).
- Datenquellen/Händler-Recherche 11.12.2026: `docs/DATENQUELLEN_UND_HAENDLER.md` (keine Händler-APIs; bester Hebel
  Offerista/Bonial-Partnerschaft; Geld mit Händlern erst lokal, Konzerne ab ~50.000 MAU).
- Basics in Web und iPhone wie Android: umgerechneter Preis mit der echten Packung und ihrem Preis
  („Coca-Cola (2 l für 1,49 €)“ neben 0,75 € je 1 l); vorher stand nur „(2 l)“ neben dem Literpreis.

## kaufDA: alle Angebote mit Packung (09.12.2026)

- Erster voller Lauf: 637 Angebote (vorher 66): 87 Basics-Typ, 35 an GTIN-Artikeln, 504 neue `offer_`-Produkte.
  547 ohne Packung verworfen. Katalog: 1.454 von ~27.000 Artikeln mit Preis (vorher 937).
- Kategorie der Angebotsprodukte: Quellname + Suchbegriff der Seite (aus `evidence_url`) + Markenregel.
  `recategorize_products.py` nutzt dafür `offer_categories` aus dem kaufDA-Agenten, nie nur den kurzen Namen.
- Offen: Produkt-ID hängt an Familie + Größe. Ändern Namensregeln oder Größenrundung beides, entsteht
  beim nächsten Lauf ein neues Produkt; das alte bleibt ohne aktuellen Preis stehen (Aufräumen noch offen).
  Restfehler in der Stichprobe: Herzogenkartoffeln → Gemüse, Piccolinis → Wurst, Allini Spritz → Obst.

## Partnerfeeds vorbereitet (09.12.2026)

- Import `backend/jobs/partner_feed_agent.py` + `data/partner_feeds.json` + Workflow „Partner feeds“; Anleitung
  und Betreiber-Schritte in `docs/PARTNERFEEDS.md`. Alle vier Feeds (REWE Lieferservice, Picnic, myTime.de,
  Flaschenpost) sind `enabled: false`, bis Awin-Zugang und Secret da sind.
- Online-Preise hängen an eigenen Händlern (`channel = 'online'`), nie an der Kette. Öffentlich erst mit
  `public` je Feed UND `apps_show_online_shops`, nachdem die Apps Online-Shops getrennt zeigen (Liste in der Doku).
- Partnerlink nur in `raw_payload.partner_link`; Feed-URL (mit Schlüssel) nur als Secret, nie im Log.

## Prüfung aller Versionen (09.12.2026)

- Volle Prüfung iPhone, Android und Web (hell und dunkel): 106 Befunde. Bis auf wenige ausgelassene sind alle
  erledigt (19 vorrangige, danach drei Wellen).
- Entscheidungen des Betreibers:
  - Eine Farbpalette überall, die Web/Android-Werte. Steht in `docs/BRANDING.md` zusammen mit der Begriffsliste.
  - Der Import korrigiert unplausible Preise (`backend/jobs/price_checks.py`).
  - Alle Apps teilen Listen als `https://korblo.de/app/?cart=id:menge` (`docs/PRIVACY_DATA_FLOW.md`).
  - Netto (Stavenhagen) gehört zur Kette „Netto“ (Name, Logo, Marktwahl, Listenrechnung). Im Umkreis zählt
    jeder Händler einzeln: Ein Stavenhagen-Preis zählt nur, wenn eine Stavenhagen-Filiale in der Nähe ist.
- Gemeinsame Regeln aller drei Plattformen, je mit Tests gegen dieselben Fälle:
  - `data/chains.json` (Ketten, `docs/KETTEN.md`). „Aldi“ allein ergibt keine Kette, „Netto“ allein ist Netto.
  - `data/fixtures/list-plan-cases.json` (Listenrechnung, `docs/LISTE_PLAN.md`).
  - Filter, Sortierung und Umkreis 2/5/10/15/25 km mit Standard 5 (`docs/SUCHE.md`).
- Vor dem Store-Start offen:
  - Android: Secret `GOOGLE_MAPS_ANDROID_API_KEY` setzen (beschränkt auf `de.korblo.app`), sonst keine Karte.
  - iPhone: Angaben in App Store Connect passend zu `PrivacyInfo.xcprivacy` (E-Mail, User-ID, Inhalte, Fotos,
    Kaufverlauf aus Kassenbons).
  - Nutzungsbedingungen fehlen noch als Webseite. Die Datenschutzerklärung (Stand 09.12.) ist rechtlich ungeprüft.
- Nacharbeiten erledigt (09.12.2026 abends):
  - Kassenbons: ein Netto-Eintrag, gesendet wird immer die Firma (`netto_md` / `netto_dansk`); erkannt, aus der
    Filiale oder per Frage „Welcher Netto?“. iPhone erst in `ios-checks` kompiliert.
  - Android: Preiscache als Datei (`expo-file-system`), Preisalarme als lokale Mitteilungen
    (`expo-notifications`). Nur mit Mock-Tests geprüft, nicht auf einem Gerät. In Expo Go zeigt die Mitteilung
    das Expo-Go-Symbol; ein eigenes 96×96-Statusleisten-Symbol fehlt noch.
  - Web-Overpass-Ersatz folgt `data/chains.json` (`retailerNameForOsmTags`).
  - Alte Open-Prices-Zeilen korrigiert (Migration `20261209210000`), danach lesend geprüft: 0 Befunde.
  - Workflow „Android checks“ läuft bei Änderungen an `mobile/` und den geteilten Daten.
  - Web-Basics-Karten warten auf die Angebote (Preis und Datum aus einem Angebot).
  - Apple-Login gibt es nirgends: Android zeigt ihn erst mit `APPLE_BROWSER_LOGIN_READY = true` (mobile und
    web), dafür Services-ID + Schlüssel aus dem Apple-Developer-Konto in Supabase eintragen und die
    Datenschutzerklärung wieder ergänzen. Supabase meldet Apple als eingeschaltet; ohne Knopf ist das harmlos.
  - Katalog: HTML-Zeichen in Namen behoben (59 Namen neu). Pizzateig liegt nicht mehr unter Müsli, Landliebe
    Butter fassen die Familien-Dubletten in allen Apps zu einer Zeile zusammen.
- Funktionslücken geschlossen (09.12.2026 abends): Bio-Siegel, Eigenmarke, „Höchstens 14 Tage alt“ und
  Sortierung „Entfernung“ in allen Apps (`docs/SUCHE.md`, `data/fixtures/search-cases.json`); Web „Meine Märkte“;
  „Auf drei Märkte aufteilen“ nur mit Plus (Regel 6a in `docs/LISTE_PLAN.md`, Schwelle 1,50 € gegenüber der
  besten Lösung mit weniger Märkten – vom Koordinator gesetzt, Betreiber kann ändern).
- Offen, mit Grund:
  - Google Play Billing für Plus: braucht RevenueCat-Konto, Abo-Produkte in der Play Console und einen
    Development Build (`docs/MONETARISIERUNG.md`, Technik). Wartet auf den Betreiber.
  - iPhone hat noch kein Plus, also auch kein Aufteilen auf drei Märkte.
  - Nicht auf Geräten geprüft: neue Filter, Sortierung und Drei-Märkte-Ansichten (nur Tests, Web im Browser).

## Suche nach Wortteilen (09.12.2026)

- Betreiber: „Cola“ zeigte Schokolade (Chocolate) – „ganz, ganz wichtig“. Regel jetzt überall gleich: Suchwort
  am Wortanfang oder am Ende eines zusammengesetzten Worts (≥ 3 Zeichen davor, -n/-s erlaubt), nie mitten im Wort.
- Server `catalog_page` (Migration `20261209180000_search_whole_words.sql`), iPhone `SearchWords.swift`,
  Android `src/lib/search-words.ts`. Wortanfang-Treffer zuerst; Cursor unverändert (Stufe rechnet der Server).
- Grenze: „Agricola“/„ruccola“ enden auf „cola“ und stehen ganz hinten; ohne Wörterbuch nicht trennbar.

## Basics: Wasser getrennt, neue Typen, „Nur Basics“ (09.12.2026)

- `water_15l` heißt jetzt „Mineralwasser still“ (ID bewusst behalten: Listen speichern nur die Typ-ID);
  `water_sparkling_15l` = mit Kohlensäure inkl. Medium. Wasser ohne Sortenangabe zählt zu keinem Typ.
- Neue Typen nur mit Standardprodukt + Regel (`standard_products.json`, `product_rules.json`) und neuer Migration
  (Produktzeile muss existieren, sonst scheitert der kaufDA-Upsert am Fremdschlüssel). Anfragebudget kaufDA:
  9 Ketten × (verschiedene `query` + `data/kaufda_queries.json`) ≤ 90 % von 950 (Test). Details `docs/BASICS.md`.
- „Nur Basics“ (Standard aus): Web-Schalter bei „Preise vergleichen“, App/iPhone in der Suche.

## Produktnamen einfach (09.12.2026)

- Anzeigename = Produkt zuerst, dann Marke, ohne Grundpreis/Aktion/Packung; Markenprodukte (Duplo, Kinder,
  Coca-Cola, Bier, Spirituosen, Softdrinks) mit Marke vorn. Regeln: `backend/jobs/product_names.py`,
  Daten `data/brand_aliases.json` und `data/product_name_words.json` (neu bauen mit `build_name_data.py
  catalog.json`), feste Ausnahmen in `data/product_name_overrides.json`.
- Quell-IDs (kaufDA-Artikel, Preis-IDs) bleiben am Rohnamen, sonst entstehen Dubletten. Der Name enthält immer die
  Marke, damit `productTitle` in den Apps nichts doppelt voranstellt.
- Bestand bereinigen: Workflow „Clean catalog names“ (Vorschau, dann `apply`).

## Liste einfacher: ein Einkaufsplan (08.12.2026)

- Plan und Begründung: `docs/LISTE_PLAN.md` (vom Betreiber freigegeben). Liste, Marktvergleich, Einkaufsmodus,
  „Einkauf fertig“ und Start-Karte lesen nur noch den Einkaufsplan (`mobile/src/lib/list-plan.ts`,
  `planForList`). Vollständige Märkte nach Summe, unvollständige getrennt; Tipp „zwei Märkte“ ab 1,50 €
  (`SPLIT_TIP_MIN`); Marktwahl je Liste in `planChoices` gespeichert.
- Ursache der zwei Summen (Liste 8,44 € vs. Einkaufsmodus 6,74 €): Der React Compiler (Expo,
  `reactCompiler`) merkt sich Ergebnisse; der Basics-Zwischenspeicher war eine veränderliche Modul-Variable,
  die Liste sah nachgeladene echte Preise nie. Regel: Daten außerhalb von React immer als unveränderliches
  Snapshot-Objekt über `useSyncExternalStore` lesen, nie veränderliche Modul-Variablen im Render.
- Standardartikel mit Basics-Preisen heißen wie ihr Produkttyp („Nudeln Hartweizen“), das konkrete Angebot steht
  darunter. Angebote-Tab: nach Kategorie filtern, immer höchster Rabatt zuerst („Niedrigster Preis“ entfernt).

## Angebote: Enddatum und Korrekturen (08.12.2026)

- Angebote ohne Enddatum gelten in `current_price_observations` nur 7 Tage ab Beobachtung (Annahme:
  Wochenangebote laufen Mo–Sa); mit `valid_until` bis zu diesem Tag, mit `valid_from` erst ab dann.
- kaufDA: Datum je Angebot aus `__NEXT_DATA__` (validFrom/validUntil, UTC → deutscher Kalendertag),
  sonst aus dem Kartentext („Noch 4 Tage gültig“), nie mehr das erste Datum der Seite. Nach einem
  vollständigen Lauf einer Kette: nicht mehr gelistete Angebote `is_public=false`, Grund `kaufda_not_listed`.
- Korrekturen/Vorschläge: `product_feedback` + RPC `send_product_feedback` (angemeldet, nicht anonym,
  5/Minute, 30/Tag, Duplikat 1 h). Foto freiwillig, empfohlen, privater Bucket `feedback-photos`.
  Prüfen: `backend/jobs/review_feedback.py` (list/photo/accept/reject). Vertrag `docs/KORREKTUREN.md`.

## Website: Erklärungsseite und Web-App (08.12.2026)

- `/` = Erklärungsseite (statisches HTML `web/index.html` + `src/landing.css/.ts`), `/app/` = Web-App
  (`web/app/index.html`, Vite mit zwei Einstiegen). `public/app-forward.js` leitet alte App-Links weiter
  (jeder Query-Parameter außer `utm_*`, jeder Hash außer den Abschnitts-Ankern der Startseite).
- Konzeptquelle: Claude-Design „Korblo Konzepte“ (Artboards WebLanding, WebApp). Die Startseite folgt dem Konzept.
  Die Web-App **nicht**: Der Umbau nach „WebApp“ (dunkler Kopf, Reiter, später Leiste links darunter) wurde am
  09.12.2026 vom Betreiber verworfen und komplett zurückgenommen. Es gilt das alte Layout: helle Leiste links
  (Creme), helle Kopfzeile mit Suche, PLZ, Konto und Korb; am Handy Tab-Leiste unten. Nicht erneut umbauen,
  ohne vorher zu fragen.
- Sortieren/Filter (09.12.2026): `web/src/productSort.ts`; Filter wirken nur auf die Artikelliste, Korb und
  Einkaufsplan rechnen weiter mit dem Umkreis. Einstellungen im Browser unter `korblo-listing-v1`.
- Beispielzahlen auf der Startseite heißen „Markt A/B/C“ und sind als Beispiel markiert (keine echten Preise).

## Gewerbe (08.12.2026)

- Betreiber meldet Korblo als Einzelunternehmen im **Nebenerwerb** an, Beginn so bald wie möglich,
  Gemeinde Althengstett. Plan: `docs/GEWERBE_ANMELDUNG.md`. ELSTER-Zugang war unklar (prüfen).
- Empfehlung: EÜR, Kleinunternehmerregelung ja, USt-IdNr. beantragen; Reverse Charge mit
  Steuerberatung klären. Danach USt-IdNr. ins Impressum.

## Korblo Plus und Monetarisierung (08.12.2026, damaliger Tarifstand)

- Plan in `docs/MONETARISIERUNG.md`. Betreiber hat die Empfehlungen übernommen (Preis, Gründerangebot
  erstes Jahr 9,99 €, Gruppen-Grenzen); offen nur noch Plus zu 1.0 und Anzeigen ab Launch.
- Empfehlung: 1,99 €/Monat, 12,99 €/Jahr, 14 Tage Test; 0,99 € nur als Einführungsangebot, nicht als
  Dauerpreis (nach MwSt. und Store-Anteil blieben ca. 0,71 €).
- Kostenlos: 1 Gruppe mit 2 Personen und 1 Live-Liste; „Liste senden“ als Kopie immer kostenlos.
  Bring! musste kostenpflichtige gemeinsame Listen nach Protest zurücknehmen.
- Plus ohne Abo: Betreiber bekommt Plus dauerhaft, weitere Testkonten schickt er nach und nach.
  Eintragen über Workflow „Plus grants“ (mode add, email, note, valid_until); Adressen nie ins Repo.
- Plus-Seite `mobile/src/app/plus.tsx` zeigt den neuen Stand; Kauf noch ohne Funktion. Die Grenzen
  (2 Personen, 1 Live-Liste) sind noch nicht auf dem Server umgesetzt.

## KI-Produktbilder (08.12.2026)

- Ablauf: `ai-packshots.yml` (mode=run) baut eine Liste und startet den Kaggle-Kernel
  `korblo-ai-packshots` (FLUX.2 klein 4B + Qwen3-VL-4B, T4×2, Budget höchstens 690 min) und
  wartet bei langen Läufen nicht (Repo privat, Actions-Minuten zählen). mode=check startet
  denselben Kernel als `korblo-packshot-check` ohne Erzeugen; er prüft die Ausgabe des
  gewählten Erzeugers (kernel_source, `gtins` = nur diese). Zuerst prüfen, dann denselben
  Erzeuger neu starten. mode=fetch / fetch-check fragen einmal nach und holen das Ergebnis.
- Open-Food-Facts-Daten in Sammelabrufen über die Suche (100 GTINs je Abruf); Einzelabrufe
  liefen von GitHub-Rechnern in die Drosselung (429).
- Freigabe: `data/ai_packshots_approved.json` (GTIN → Lauf-ID des Artefakts). Push startet
  `publish-packshots.yml`; schon veröffentlichte Bilder eines Laufs werden nicht neu geladen.
- Die Freigabeseite als Claude-Artefakt kann der Betreiber nicht öffnen (anderes Claude-Konto
  im Browser). Bilder darum direkt im Chat zeigen (`tools/packshot-review/chat_review.py`:
  nummerierte Übersicht, `apply` gibt unauffällige frei).
- Betreiberentscheidung 08.12.2026: nur fehlerfreie Bilder live, verdächtige nicht „auf Verdacht“
  freigeben, sondern verbessert neu erzeugen. Rückseiten als Vorlage und verzerrte Bilder dürfen
  nie live gehen. Darum ein Kernel mit allen Regeln (`ai_packshot_kernel.py`): Vorderseiten-Prüfung
  der Vorlage, 2 Fassungen, Sicht- und Schriftprüfung, beste Fassung. Kaggle erlaubt höchstens
  2 GPU-Läufe gleichzeitig; parallele Erzeuger über Input `kernel` (korblo-ai-packshots-2, -3).
  Auch ein wartender (queued) Lauf zählt mit, und eine neue Version desselben Kernels lässt sich
  dann nicht hochladen; ein Lauf kann abends stundenlang warten.
- Seit 08.12.2026 auch auf dem PC des Betreibers (RX 9070 XT, 16 GB, Windows, per SSH über
  Tailscale): `backend/jobs/local_packshots.py` startet denselben Kernel ohne Warteschlange
  (Python 3.12 + PyTorch 2.9.1 für ROCm 7.2.1 aus repo.radeon.com, Modelle unter `A:\korblo\hf`).
  Etwa 40 s je Artikel mit Vorlagenprüfung, 2 Fassungen und Prüfung; ohne
  `MIOPEN_FIND_MODE=FAST` sucht AMD je neuer Bildgröße lange nach Rechenkernen (Faktor 3–5
  langsamer). Prüfmodell dort in bf16 statt float32. Host und Schlüssel nur als
  Umgebungsvariablen (`KORBLO_GPU_HOST`, `KORBLO_GPU_KEY`), nicht im Repo.
- 16.12.2026, schnellerer erster Durchlauf auf dem PC. Bei regen74–76 entfielen rund 120 von 124 Minuten
  auf die Bilderzeugung. Für Motive ohne Vorlage ist eine Fassung der neue Standard. Die automatische
  Prüfung lässt sich dort mit `--manual-review` verschieben. Jedes veröffentlichte Bild wird visuell geprüft.
  Motive mit Fehlern stehen in `data/nachbessern.json`. Erst die Bildlücken schließen, dann diese Motive
  gezielt nachprüfen oder neu erzeugen. Bei späterer Prüfung übernimmt der Kernel Etikett und Motiv aus
  dem gespeicherten Manifest.
- Nacht zum 16.12.2026: 569 Originalfotos, sechs Bilder von Getränkegebinden und 49 KI-Motive veröffentlicht.
  Der Abgleich über den vollständigen OFF-Export, die Produktsuche und die lokale OFF-Tabelle hat 41 Bildlücken
  bei Artikeln mit Preis geschlossen (Stand 02:08 Uhr deutscher Zeit). Alle zwölf Motive aus regen77 enthielten
  fehlerhafte Schrift. Elf Motive ließen sich durch neu gesetzte Schrift ohne zusätzlichen GPU-Lauf
  retten. Neue Versuche mit leerer Etikettfläche erlauben dieselbe Trennung von Motiv und Schrift.
  `--max-image-size 768` ist für Erstfassungen von Basics ohne Vorlage verfügbar. Die elf bereits
  korrigierten Motive wurden aus dem wartenden Lauf regen80 entfernt. Die verbleibende Schlagsahne
  brauchte 57 Sekunden für eine Fassung mit 768 Pixeln und 32 Sekunden für Modell und Start. Im Lauf
  regen78 waren es bei 1024 Pixeln im Schnitt 108 Sekunden je Fassung. Die Schrift wurde nach dem
  Rendern auf Becher und Deckel gesetzt. Lauf `nacht78` brauchte im Schnitt 62 Sekunden für jedes der
  sechs Motive. Nach Satz der Etiketten und Sichtprüfung konnten vier davon veröffentlicht werden.
- Fällt die OFF-Suche aus (503), ruft `off_products` die GTINs einzeln ab (etwa 1 pro Sekunde).
- Grundprodukte (70 Produkttypen) haben neutrale Motive (`BASIC_SUBJECTS`). Verpackte Basics können ein
  generisches Etikett tragen und lose Ware bleibt ohne Etikett;
  seit 11.12.2026 liegen sie nur in der Datenbank (`basic_images`, Freigabe über `data/basic_images.json`);
  Website und Apps bringen keine eigenen Produktbilder mehr mit.
- Markt-Logos liegen seit 12.12.2026 ebenfalls nur in der Datenbank: Tabelle `chain_logos`, Bucket `logos`.
  Neues Logo: quadratische Datei `data/chain_logos/<kette>.png` (ab 132 px, kein SVG) committen, den Rest
  macht `publish-chain-logos.yml`. Ohne Eintrag zeigen die Apps das Kürzel in Kettenfarbe.

## Domain korblo.de (08.12.2026)

- `korblo.de` bei IONOS gekauft (vorhandenes Betreiberkonto, statt INWX); `korblo.app`
  vorerst nicht. Website läuft unter https://korblo.de (GitHub Pages, HTTPS erzwungen).
- Schalter: Repo-Variable `PAGES_CUSTOM_DOMAIN=korblo.de` → Vite-Basis `/` statt
  `/Preisfuchs/`; Custom domain in Repo-Settings → Pages; Domain im GitHub-Konto
  verifiziert (TXT `_github-pages-challenge-hamidk193` bleibt stehen).
- IONOS-DNS: A/AAAA `@` auf GitHub Pages, `www` CNAME `hamidk193.github.io`;
  Mail-Einträge noch IONOS-Voreinstellung (MX mx00/mx01.ionos.de, SPF, DKIM, DMARC).
- E-Mail (IONOS Mail Basic, im Vertrag enthalten): Postfach `hallo@korblo.de`;
  `support@` und `datenschutz@` sind Weiterleitungen auf `hallo@`.
- Supabase Auth: Site URL `https://korblo.de`, Redirects `https://korblo.de/**` und
  vorerst `https://hamidk193.github.io/Preisfuchs/**`. Gesetzt über Workflow
  „Supabase auth config“ (`supabase/auth-config.json`, plan → apply).
- Login-Mails über Brevo (Free) seit 08.12.2026: Domain authentifiziert, Absender
  „Korblo“ <login@korblo.de> (Weiterleitung auf hallo@), Secrets SMTP_USER/SMTP_PASS,
  Vorlagen mit Korblo-Branding. Alles über Workflow „Supabase auth config“
  (parts urls/smtp/templates, plan → apply). Testkonto hallo@korblo.de in Auth.
- Apple-URLs online (statisch in `web/public/`, Stil `legal.css`):
  https://korblo.de/support/, /impressum/, /datenschutz/. Anbieter: Einzelperson,
  Privatanschrift = Geschäftsanschrift (Betreiber 08.12.2026). Telefon im Impressum eingetragen (Mobilnummer, 08.12.2026).
- Repo seit 08.12.2026 **privat** (GitHub Pro; Pages bleibt öffentlich). 3.000
  Actions-Minuten/Monat, macOS 10-fach: „iOS checks“ nur manuell, CodeQL deaktiviert.
- Google Cloud Projekt „Preisfuchs“ (stunning-choir-511210-b0): OAuth-Branding Name
  „Korblo“, Logo, Startseite https://korblo.de, Datenschutz-Link, Domain korblo.de
  autorisiert, Entwickler-Kontakt hallo@korblo.de. Status „Test“. Eigenes Google-Konto
  „Korblo“ = hallo@korblo.de (08.12.2026), im Projekt als Owner. Nutzersupport-Mail ist seit
  08.12.2026 hallo@korblo.de (umstellbar nur aus diesem Konto, Dropdown zeigt nur
  eigene Adressen). Keine private Adresse mehr im OAuth-Branding.
- Brevo: anonymes Tracking für Transaktionsmails an (ganz abschalten geht nicht).
- DB: source_license der Community-Meldungen „Korblo (Community-Meldungen)“
  (Migration 20261208130000).
- Login-Mail-Vorlagen mit Korblo-Branding sind aktiv (Test 08.12.2026). Supabase lädt
  geänderte Auth-Vorlagen erst nach einigen Minuten.

## Gestaltung und Katalog (06.12.2026)

- Start, Produktdetail und Einkaufsliste in SwiftUI verwenden Kirschrot und
  kompakte Preiszeilen. Expo und Web zeigen das Preisschild-Zeichen. Die
  sichtbaren Maskottchen und Fuchs-Texte wurden ersetzt.
- `catalog_page` und `public_catalog_categories` sind produktiv. Als anonyme
  Leserolle wurden 26.244 Artikel, 15 Kategorien und 115 freigegebene Packshots
  bestätigt. Für 1.071 Artikel liegt eine aktuelle öffentliche Beobachtung vor.
- Packshots brauchen eine zur GTIN passende Freigabe, Herkunft und Lizenz.
  Neue Bildrevisionen setzen die Freigabe zurück. Eine Stichprobe fand an
  Dattelcherrytomaten ein Hähnchenfoto. Das Foto ist ausgeblendet.
- Rollenprüfung und Migration sind dokumentiert. [Katalogvertrag](docs/SUCHE.md)

## Releaseplanung (05.12.2026)

- [Arbeitsplan](docs/ARBEITSPLAN.md) bündelt die Etappen von der iOS-Probe
  über TestFlight und den deutschen App Store bis Android. Roklu ist
  Namensvorschlag, der aktuelle Build heißt Korbwert.
- Am 05.12. um 21:13 MEZ gab es 1.142 öffentliche Beobachtungen. Davon waren
  142 höchstens 14 Tage alt. iOS speichert PLZ und Radius. Preisabruf und
  Serversuche brauchen den echten Standortfilter.
- Als Nächstes folgen die interne iPhone-Probe, der regionale Preisvergleich,
  die Kontolöschung und die Betriebsabläufe für die Beta.

## Entscheidung kaufDA für die Testphase (08.12.2026)

- Betreiber entscheidet: kaufDA-Prospektpreise werden in der Testphase genutzt und wie andere
  Quellen ganz normal angezeigt (öffentlich, auch auf der Website), ausdrücklich OHNE
  Tester-Sperre oder Release-Schalter.
- Plan des Betreibers: Release erst, wenn eine große alternative Datenquelle eingebaut ist.
- Risiko (kaufDA-AGB, Datenbankrecht) wurde benannt und vom Betreiber bewusst getragen.
- Import: `backend/jobs/kaufda_offers_agent.py`, Workflow „kaufDA offers“ (Mo + Do 05:30 UTC),
  seit 09.12.2026 alle Angebote mit Packung: Typ-Angebote am Typ, andere an einem GTIN-Artikel gleicher
  Familie + Größe oder als Produkt `offer_<hash>` (ein Artikel für alle Ketten). Zusatzbegriffe
  `data/kaufda_queries.json`, Budget ≤ 950 Seiten. Details `docs/KATALOG_IMPORT.md`.

## Keine Quelle am Preis (08.12.2026)

- Betreiber entscheidet: An Preisen steht nicht mehr, woher sie stammen (kein „kaufDA“,
  „Open Prices“, „Community“). Das Datum der Beobachtung bleibt sichtbar.
- Lizenzpflichten bleiben gebündelt auf der Seite „Datenquellen“ (ODbL, OSM, Foto-Lizenzen);
  Bildnachweise stehen seit 08.12.2026 auch nicht mehr am Foto, nur noch dort (Betreiberentscheidung;
  das „KI-Bild“-Kennzeichen am Bild bleibt). In der Datenbank bleibt `source` erhalten.
- Datum nur als Datum (08.12.2026): kein „Beobachtet am“, Format `03.12.26`, klein unten
  rechts auf jeder Preiskarte (in Listenzeilen rechts in der Meta-Zeile). Screenreader lesen
  „Beobachtet am 03.12.2026“. Alte Preise: Datum in Warnfarbe statt Extra-Satz.

## Zwei Apps: SwiftUI fürs iPhone, Expo für Android (08.12.2026, abends)

- Betreiber entscheidet: Die iPhone-App für den App Store wird in SwiftUI/Xcode gebaut (`ios/`),
  die Expo-App (`mobile/`, TypeScript) wird die Android-App für Google Play. Damit ist der
  Expo-only-Stand vom Morgen (nächster Abschnitt) für iOS überholt.
- Kein Mac vorhanden, und Swift Playgrounds auf dem iPad kann das Xcode-Projekt nicht öffnen.
  Betreiber: „erstmal gratis Server“. Die iPhone-App baut Codemagic (persönliches Konto, 500
  Mac-Minuten gratis) oder GitHub; beide rufen `ios/scripts/testflight.sh` auf. Die Android-App
  baut GitHub auf Linux (`android-build.yml`). Apple Developer Program und Google Play Console
  werden am 08.12.2026 gebucht. Anleitung: `docs/STORES.md`.
- Der Android-Upload-Schlüssel liegt nur auf dem Linux-Rechner unter
  `~/.config/korblo/android-upload/` (nicht im Repo). Der Betreiber sichert ihn und trägt ihn
  als GitHub-Secret ein.
- Das Repo ist privat. Ein Lauf von `ios-checks.yml` braucht etwa 25 macOS-Minuten, die
  zehnfach zählen. iOS-CI deshalb gebündelt anstoßen.

## Expo wird Haupt-App (08.12.2026)

- Betreiber entscheidet: Expo (`mobile/`) ist ab jetzt die eine App für iPhone und Android,
  damit beide fast identisch aussehen und sofort in Expo Go testbar sind. SwiftUI (`ios/`)
  ist eingefroren und dient als Vorlage. Eine spätere Aufteilung (SwiftUI fürs iPhone,
  Expo für Android) hält sich der Betreiber offen.
- Anlass: Expo sah nach dem Einfrieren anders aus als Konzept und SwiftUI.

## Testen ohne Mac (08.12.2026)

- Der Betreiber testet über Expo Go (`mobile/`). Dieser Rechner liegt in einem eigenen Netz
  (10.20.0.x); das iPhone erreicht Expo über Tailscale: `REACT_NATIVE_PACKAGER_HOSTNAME=100.127.221.10`,
  dann `exp://100.127.221.10:8081`. Die Expo-CLI ist als Betreiberkonto angemeldet.
- Lokal: Node 24 unter `~/.local/node/bin` (nicht systemweit). `web/.env.local` und
  `mobile/.env.local` enthalten nur die öffentlichen Supabase-Werte (gitignored).
- Domain und Anbindung (INWX, GitHub Pages, E-Mail, Supabase-Auth) laufen in einem eigenen
  Orca-Chat im Worktree `korblo-domain`.

## Name geprüft (08.12.2026)

- Betreiber hat das Verzeichnis der EU-Marke KORBO gelesen: nur Immobilien/Bau → Name Korblo bleibt.
- korblo.de, korblo.app, korblo.eu frei (Stand 07.12.), Empfehlung INWX; Details in `docs/START_VORBEREITUNG.md`.

## Kategorien v2 (08.12.2026)

- `data/categories.json` ist die einzige Quelle für Kategorien und Unterkategorien;
  Zuordnung in `backend/jobs/category_taxonomy.py`, Doku in `docs/KATEGORIEN.md`.
- Migration `20261208090000_korblo_categories_v2.sql` am 08.12. vom Betreiber im SQL-Editor
  eingespielt, danach Action „Recategorize catalog“ mit apply.
- Seit 08.12.2026 aktiv: `.github/workflows/db-migrate.yml` spielt neue Migrationen bei Push auf
  main automatisch ein (Supabase CLI 3, `--remote --yes`). Secrets SUPABASE_ACCESS_TOKEN
  (projektbeschränkt, Full access, läuft spätestens nach 1 Jahr ab) und SUPABASE_DB_PASSWORD
  sind gesetzt; Historie ist synchron. Nie wieder SQL von Hand einspielen lassen.
- Lehre: neue Spalten in products brauchen `grant select (spalte) ... to anon, authenticated`,
  weil products nur spaltenweise freigegeben ist.
- Nächster Schritt: Produkttypen/„Basics“ aus `data/standard_products.json` für den
  Korbvergleich über Eigenmarken hinweg.
- 09.12.2026: „Vorratsschrank“ heißt „Kochen & Backen“ (ID `vorrat`), Getränke beginnen mit
  „Wasser still“ / „Wasser mit Kohlensäure“ (Standard ohne Hinweis) / „Wasser mit Geschmack“,
  „Saft & Schorle“. Neue Spalte `products.extra_categories` (weitere Gänge, z. B. veganer Käse auch
  unter Käse), Migration `20261209140000_products_extra_categories.sql`; danach „Recategorize
  catalog“ mit apply laufen lassen.

## Namensentscheidung (06.12.2026)

- Die App heißt Korblo (vom Einkaufskorb), Branding nach `docs/BRANDING.md`:
  lächelnder Korb, Tomate/Aubergine/Butter/Creme, iOS mit SF Pro Rounded.
- iOS-Bundle-ID jetzt `de.korblo.app`. Interne Speicherschlüssel `korbwert.*` bleiben.
- Expo-Kennungen damals unverändert; seit 08.12.2026 `de.korblo.app`, Scheme/Slug `korblo` (Betreiber: „preisfuchs muss alles weg“).
- Betreiber hat kein MacBook, nur iPhone und Apple-ID: iOS-Builds über GitHub Actions,
  Gerätetest über TestFlight (Apple Developer Program nötig).

## Frühere Namensentscheidung (28.11.2026)

- Die App heißt Korbwert: Namenskonflikt mit „Preisfuchs: Preis-Check“ im Play Store
  und belegte Domains. Preisfuchs bleibt interner Codename für Repo, Module, Ordner und Targets.
- SwiftUI: Anzeigename Korbwert, Bundle-ID `de.korbwert.app`; Test-IDs unter derselben Kennung.
- Expo: nur Anzeigename/Texte ändern; Slug und Scheme `preisfuchs`, Bundle-/Paket-ID
  `de.preisfuchs.app`, OAuth-Redirects, Google-Clients und EAS-Verknüpfung bleiben erhalten.
- Expo Go iOS-Teststand (28.11.2026): Projekt auf SDK 58.1 aktualisiert, passend zur
  installierten Expo-Go-Version; SDK-Abhängigkeiten abgestimmt.
- Bestehende Cloud-Projektnamen, Datenquellen-Werte und lokale Speicher-Schlüssel bleiben
  technische Kennungen. Ältere Einträge unten dokumentieren den damaligen Stand.

## Filial-Import (02.12.2026)

- `osm_stores_agent.py` läuft täglich, lädt aber nur Bundesländer mit Stand ≥ `OSM_REFRESH_DAYS` (6).
  „Stand“ = neuestes `last_seen_at` der OSM-Filialen des Landes; deshalb wird ein Land nur
  geschrieben, wenn das Ergebnis plausibel ist (nicht leer, ≥ 80 % der bekannten aktiven Filialen).
- Overpass-api.de antwortet oft sofort mit 502 („at capacity“); overpass.kumi.systems hing bis zum
  Timeout. Ausweichserver ist maps.mail.ru (VK), lieferte für Bremen dieselben 321 Elemente.
- Ein Lauf ohne fällige Länder schreibt keinen `update_runs`-Eintrag. Exit 1 nur, wenn ein Land
  älter als `OSM_ALERT_DAYS` (9) ist; sonst `::warning::`.

## Aktueller iOS-Stand (28.11.2026)

- SwiftUI-App unter `ios/Preisfuchs/` mit fünf Tabs: Start, Suche,
  Einkaufsliste, Favoriten, Profil. Start/Suche zeigen Produkte und bis zu drei
  Vergleichspreise mit Händler, Ort, Quelle, Beobachtungsdatum und Hinweis bei
  alten Beobachtungen.
- Demo-Modus ist Standard ohne Supabase-Konfiguration; Demo-Preise sind sichtbar
  als Beispiele markiert. Favoriten und Einkaufsliste sind vorerst nur im
  Arbeitsspeicher der App gespeichert.
- Domain/Data, Supabase-Preisservice und E-Mail-Code-Verträge liegen in
  `ios/Packages/PreisfuchsKit/` und `ios/Preisfuchs/Services/`.
- 28.11.2026: macOS-CI grün (24 Kit-Tests, 3 App-Tests, iPhone-17-Simulator).
  Für TestFlight stehen Apple Developer Program, App-Symbol sowie App-Store-
  Connect-Zugangsdaten noch aus.

## Projektentscheidungen

- App-Name: Korbwert (interner Codename Preisfuchs)
- Zielregion: Baden-Württemberg
- Erste Märkte: Aldi Süd, Lidl, Rewe, Edeka, Kaufland
- Produkte: 76 Standard-Lebensmittel und Alltagsprodukte, gruppiert nach Kategorien statt langer
  Linkliste
- Cloud-Empfehlung: Supabase
- GitHub-Repo: privat (wieder seit 08.12.2026)
- OpenAI: später, nicht im ersten MVP

## Architektur

- iOS-App liest im ersten Schritt lokale Demo-Daten.
- Web/PWA-Testversion unter `web/` erlaubt Tests auf Windows und Handy-Browser.
- Backend-Jobs bereiten tägliche Aktualisierung über offene Quellen vor.
- Supabase speichert Produkte, Händler, Filialen, Preisbeobachtungen und
  Update-Läufe.
- Preise sind Beobachtungen mit Quelle und Zeitstempel.
- Der tägliche Import nutzt standardmäßig nur Open Prices. Der vorhandene
  kaufDA-HTML-Parser ist wegen ungeklärter Erlaubnis/Datenlizenz deaktiviert
  und nur über ein ausdrücklich gesetztes Experiment-Flag erreichbar.
- Web: zuerst neueste aktive Beobachtung je Artikel, beobachtetem Standort und
  Preisbedingung, dann günstigster erlaubter Preis je Händler. Fehlende Preise
  erzeugen eine gekennzeichnete Teilsumme und werden nie als `0 €` ausgegeben.
- Web-App lädt Filialdaten im Browser über OpenStreetMap/Overpass anhand von
  PLZ und Radius. Importierte Standortpreise bleiben am belegten Quellenort;
  eine andere nahe OSM-Filiale bekommt diesen Preis nicht zugeschrieben.
- Web-App nutzt links Kategorie-Kacheln mit Lebensmittelbildern. Produktwahl
  erfolgt im Hauptbereich über Bildkarten und aktiven Produkt-Hero.
- Web-App zeigt ein Fuchs-Logo, Händler-Logo-Badges in Preiszeilen und eine
  aufklappbare Einkaufsliste oben rechts.
- Web-App filtert Produkte ohne echte Preisbeobachtung aus der Hauptauswahl,
  damit keine Platzhalterpreise angezeigt werden.
- Web-App wurde am 2026-05-10 in Richtung Shopping/Angebotsseite umgebaut:
  Angebots-Hero, Händler-Leiste, Prospekt-/Angebotskarten, Produktkarten mit
  `Hinzufügen`, rechter Warenkorb und Checkout-Vergleich.
- Warenkorb rechnet zwei Varianten: günstigster kompletter Einkauf in einem
  Laden und maximal günstige Aufteilung über mehrere Läden.
- Web-Warenkörbe werden lokal gespeichert und können als validierter,
  importierbarer URL-Parameter geteilt werden. Für den MVP ist dafür kein
  Account und kein zusätzliches Auth-System nötig.
- App-Rabatte starten aus. Öffentliche App-Preise benötigen ein Opt-in;
  personalisierte Coupons ein separates zweites Opt-in. Händler-Zugangsdaten
  werden nicht erhoben.
- Web und iOS wählen je Händler die neueste aktive Preisbeobachtung; fehlende
  `valid_until`-Werte werden nicht durch erfundene Gültigkeitsdaten ersetzt.
- Die nächste OSM-Filiale ist nur Navigations-/Öffnungszeitenhilfe. Ein
  händlerbezogener Preis wird nicht als für diese Filiale bestätigt dargestellt.
- Supabase-RLS gilt auch für `update_runs`. Browserrollen haben nur explizite
  Lesespalten und keinen Zugriff auf `raw_payload`; der Service-Role-Key bleibt
  im Backend.
- `current_price_observations` reduziert den Browser-Download auf aktive,
  neueste Beobachtungen pro Produktvariante, Händler und Rabattberechtigung.
  Die View läuft mit `security_invoker`, damit RLS und Spaltenrechte gelten.
- Preisbeobachtungen sind standardmäßig nicht öffentlich. Erst `is_public =
  true` nach Quellen-/Lizenzprüfung macht sie über RLS und die aktuelle View
  sichtbar; bestehende Open-Prices/ODbL-Zeilen werden per Migration freigegeben.
- Web-Prüfung: Vitest-Unit-Tests, Produktions-Build, npm-Audit und ein
  Playwright-Smoke-Test. GitHub Actions sind SHA-gepinnt und minimal berechtigt;
  Dependabot überwacht npm, pip und Actions.
- Memory bleibt kuratiertes Markdown. `claude-mem` wird auf Windows wegen
  aktueller Prozess-/Port-/Speicher-Issues nicht aktiviert; Serena/Repomix sind
  erst bei messbarem Bedarf vorgesehen. Recherche: `docs/RESEARCH_REPOS_SKILLS.md`.
- Händler werden als markenfarbige Badges statt als falsche Logo-Bilder
  dargestellt. Der Marktvergleich zeigt pro Produkt nur den besten Preis je
  Händler, damit dieselben Märkte nicht mehrfach hintereinander auftauchen.
- Produktkatalog wurde am 2026-05-10 auf 76 Produkte erweitert. Neu sind u.a.
  Toastbrot, Aufbackbrötchen, Vollkornbrot, Müsli, Cornflakes, Marmelade,
  Honig, Saucen, Fleisch/Wurst, Drogerie, Baby und Tierbedarf. Ein gezielter
  Import schrieb 144 neue kaufDA-Preisbeobachtungen für 21 der 25 neuen
  Produkte in Supabase.
- Produktkatalog wurde am 2026-05-10 von generischen Slots auf konkrete
  Produkt- und Packungsnamen umgestellt, z. B. `Milka Alpenmilch Schokolade
  100 g`, `funny-frisch Chipsfrisch Oriental 175 g`, `Milbona H-Milch 1,5%
  1 l` und `Barilla Spaghetti n.5 500 g`.
- Web-App gruppiert `price_observations.product_name` zu eigenen
  Produktvarianten. Prospektdetails werden dadurch einzelne Warenkorb-Produkte,
  nicht nur Preiszeilen unter einem generischen Produkt.
- Prospektvarianten werden anhand ihres Angebotstitels neu klassifiziert. Treffer
  aus einer Apfel-Suche wie Apfelschorle, Direktsaft, Babybrei oder Wurst
  wandern dadurch in Getränke, Baby oder Fleisch statt in Obst/Äpfel.
- Kategorien besitzen jetzt eine Produktart-Auswahl. Unter `Süßigkeiten`
  erscheinen z. B. `Chips`, `Gummibärchen`, `Kekse`, `Schokolade` und `Nüsse`,
  danach erst die konkreten Marken-/Sortenprodukte.
- Web-App nutzt kuratierte Produktbilder aus `web/src/productImages.ts` zuerst,
  darunter Open-Food-Facts-Packshots und echte Produkt-/Lebensmittelfotos für
  frische Ware, Drogerie, Baby und Tierbedarf. Die freie Open-Food-Facts-Suche
  läuft nur noch für verpackte Produkte ohne feste Bildzuordnung.
- Für konkrete Prospektvarianten prüft die Web-App zuerst feste Packshot-Regeln
  mit verifizierten Bild-URLs. Abgedeckt sind u. a. Haribo Goldbären, Katjes
  Tappsy, Pringles Hot & Spicy, Milka Alpenmilch, Barilla Spaghetti, Milbona
  H-Milch/Gouda, HiPP Fruchtbrei, funny-frisch Oriental und Fairy Original.
- Shopping-Referenz vom 2026-05-10: linke Leiste soll wie ein Online-Shop
  Shopbereiche plus Filter enthalten; Suche, PLZ, Umkreis und Warenkorb gehören
  in die obere Leiste. `Prospekte & Deals` ist ein eigener klickbarer Tab.
  Klick auf den Warenkorb oben rechts öffnet eine eigene Kassenansicht.
- Mobile Web-App wurde am 2026-05-11 stabilisiert: Desktop-Spalten werden unter
  760 px konsequent zu einem einspaltigen Einkaufsfluss, die Seiten-Navigation
  wird zur horizontalen Kategorie-Leiste, Produktkarten werden kompakte
  Listenkarten und Warenkorb/Sparoptionen liegen ohne Überlappung untereinander.
- Open Prices wurde am 2026-05-10 gegen das offizielle API-Schema geprüft.
  Der `country`-Parameter ist nicht dokumentiert und wurde aus dem Job
  entfernt. Der Live-Endpunkt liefert für `product_code` aktuell HTTP 500;
  der Job überspringt solche Barcode-Fehler pro Produkt und läuft mit den
  übrigen Quellen weiter.
- kaufDA-Parser repariert bekannte UTF-8/Windows-Mojibake-Reste und erkennt
  echte Umlaute, Euro-Zeichen und `Gültig bis`-Daten robuster.
- Preisbedingungen werden seit 2026-08-28 zweistufig ausgewählt: je Händler und
  Preisart zählt zuerst die neueste aktive Beobachtung, anschließend der
  günstigste aktivierte Preis. Bei Gleichstand gewinnt die Variante ohne App.
- Angebotskarten erfinden keine Rabattprozente mehr. Ohne beobachteten
  Normalpreis wird nur die Angebotsart, aber keine rechnerische Ersparnis gezeigt.
- Standortkopf zeigt den per Nominatim ermittelten Ort statt fest `Stuttgart`;
  der Lookup benötigt eine vollständige 5-stellige PLZ und meldet seinen Status.
- Web-Warenkorb bietet Rückgängig nach Entfernen und zeigt die nachweisbare
  Differenz zwischen vollständigem Ein-Laden-Plan und Mehr-Läden-Aufteilung.
- Native iOS-Liste besitzt nun ebenfalls getrennte Rabatt-Opt-ins sowie
  Ein-Laden- und Mehr-Läden-Summen; Build-Verifikation bleibt auf Windows offen.
- Verifizierte GTINs sind für Milbona Bio H-Milch, Milbona Gouda und Kölln
  Blütenzarte Haferflocken hinterlegt. Open Prices lieferte dafür 4 normalisierte
  Haferflocken-Beobachtungen aus 2025, die als veraltet gekennzeichnet werden.
- Supabase-Smoke-Test prüft Schema und negative anon-Rechte. Die verbundene
  Instanz ist noch veraltet (`requires_app` fehlt); produktive Imports bleiben
  bis zum Migrations-Rollout gesperrt.
- Data-API-Rechte für `service_role` sind nach der Supabase-Änderung von 2026
  explizit in Schema/Migrationen gesetzt; npm-Direktabhängigkeiten sind gepinnt.
- Freie Open-Food-Facts-Bildsuchen sind im Browser standardmäßig deaktiviert;
  das Entwicklungs-Opt-in ist auf 4 Suchen pro Ladevorgang begrenzt.
- SwiftUI-App (Phase 0, WP0): XcodeGen-Projekt `ios/project.yml` (das `.xcodeproj` ist
  gitignored, nach jedem Pull `xcodegen generate`), Swift-Paket `ios/Packages/PreisfuchsKit`
  (`PreisfuchsDomain`, `PreisfuchsData`, ohne supabase-swift, läuft auf Linux).
  supabase-swift ist nur im App-Target und exakt gepinnt. Secrets liegen in
  `ios/Config/Secrets.xcconfig` (gitignored, Vorlage `Secrets.example.xcconfig`):
  `SUPABASE_HOST` ohne `https://`, leer = Demo-Modus. CI: `ios-checks.yml`
  (Linux-Kit-Tests + macOS-Simulator-Build); `ios-testflight.yml` läuft nur manuell
  und nur mit Repo-Variable `IOS_TESTFLIGHT_ENABLED=true`.
- Kollegen-Tests über Expo Go sind gescheitert (Oktober 2026): Expo Go verlangt denselben
  Expo-Account in CLI und App, auch über den Tunnel. Verteilung an Tester daher über
  TestFlight (braucht das Apple Developer Program, 99 €/Jahr, Entscheidung beim User).

## Offene Punkte

### 2026-10-09: Block G (Login, Familie & Gruppen)
- Login nur per E-Mail-Code (`signInWithOtp` + `verifyOtp`); Apple/Google brauchen einen
  Development Build. Dafür muss die Supabase-Vorlage „Magic Link“ `{{ .Token }}` enthalten
  (Dashboard → Auth → Email Templates). Der eingebaute Supabase-Mailversand ist stark
  begrenzt (wenige Mails pro Stunde) – vor dem Launch eigenen SMTP eintragen.
- Schema `backend/supabase/households.sql`: Mitgliedschaft nur über RPCs (create_household,
  create_household_invite, preview_household_invite, join_household, leave_household,
  delete_my_account), Listen/Artikel per RLS nur für Mitglieder, Realtime-Publication.
- Sync (`state/family-state.tsx`): Snapshot je gemeinsamer Liste; lokale Änderungen werden als
  Diff hochgeladen, Server-Änderungen ersetzen die lokale Liste (letzter Schreiber gewinnt).
  Offline-Änderungen an gemeinsamen Listen können beim nächsten Laden überschrieben werden.
- Am 10.10. in Supabase eingespielt (Migrationen `households_and_shared_lists`, `households_grants`).
  Das Projekt vergibt keine Standard-Tabellenrechte -> neue Tabellen brauchen explizite GRANTs.
  SQL-Probedurchlauf mit 3 Testnutzern (zurückgerollt): Erstellen, Einladen, Beitreten, Abhaken,
  Fremde sehen nichts, Admin-Übergabe, Konto löschen – alles bestanden. Advisor-Warnungen zu
  SECURITY-DEFINER-RPCs sind gewollt.
- Stand 08.12.2026: Website und App bieten Apple, Google und E-Mail-Code („Anmelden oder registrieren“).
  Apple nativ nur iPhone; Apple im Browser wartet auf Apple-Developer-Konto (docs/SUPABASE_SETUP.md §8).
  Google-Zielgruppe in Google Cloud noch „Test“ → für alle veröffentlichen.
- Login-Plan (Nutzer, 10.10.): Google jetzt, Apple-Login später (eingeplant, braucht Apple
  Developer Account + Development Build). App-ID-Vorschlag `de.preisfuchs.app` (noch nicht in app.json).
  Google Cloud: eigenes Projekt „Preisfuchs“ (ID `stunning-choir-511210-b0`), getrennt vom
  Make-Projekt „Gmail Integration Make“. Client-Secret trägt der Nutzer selbst in Supabase ein.
  Web-Client „Preisfuchs Supabase (Web)“ und iOS-Client „Preisfuchs iOS“ angelegt (IDs in
  `mobile/src/constants/app.ts`). App-ID `de.preisfuchs.app` steht jetzt in app.json.
  Supabase Google-Provider: beide Client-IDs (Web zuerst), Secret vom Web-Client, „Skip nonce checks“ an.
  Android-Client fehlt noch (braucht SHA-1 aus dem ersten Build).
- E-Mail-Vorlagen in `backend/supabase/email-templates/` (magic-link.html, confirm-signup.html).
  Neue Adressen bekommen bei „Confirm email“ = an die Vorlage „Confirm signup“, nicht „Magic link“ –
  beide brauchen `{{ .Token }}`. verifyOtp type 'email' deckt beide ab.
  Code-Länge: Nutzer will genau 6 Ziffern (Supabase „Email OTP Length“ = 6, App nimmt nur 6 an).
- Google in Expo Go: Browser-OAuth (signInWithOAuth + openAuthSessionAsync, flowType pkce).
  Seit 08.12.2026: iOS springt über `korblo://auth/callback` zurück (auch Expo Go), erlaubt über
  supabase/auth-config.json. exp:// mit Tailscale-IP blockiert Cloudflare vor Supabase (403).
- Nutzerwunsch: Abläufe gängiger Apps nachbauen; Skill „REA – Reverse Engineer Anything“ ist
  unbekannt, Quelle/Link vom Nutzer erbeten (nichts ungeprüft installieren).
- Noch nicht gebaut: Aktivitäts-Verlauf (Screen 50), Push „Papa hat 3 Artikel abgehakt“,
  „Ich gehe zu Lidl“.

### 2026-10-09: Block C+D (Listen, Teilen, Einkauf abgeschlossen, Inbox)
- Zustand: `lists` + `activeListId` statt `cart`/`checked` (Migration in `restore`);
  `cart`/`checked` bleiben als abgeleitete Werte der aktiven Liste erhalten. Neu `trips`,
  `inboxRead`, `inboxDismissed`.
- Inbox wird aus Alarmen/Angeboten abgeleitet (`lib/inbox.ts`), nicht gespeichert; Push fehlt
  weiterhin (expo-notifications, Development Build).
- Teilen ohne Konto per Link (`lib/share-list.ts`); kein QR-Code (bräuchte Zusatzpaket),
  kein Live-Sync. In Expo Go ist der Link `exp://…`, erst im eigenen Build `korblo://`.
- Nächstes: F (RevenueCat, AdMob, Partnerlinks) und G (Login, Familie) – Development Build nötig.

### 2026-10-08: App-Lücken A+B+E (Onboarding, Suche, Systemzustände)
- Umgesetzt in `mobile/`: `components/onboarding.tsx`, `app/scanner.tsx`,
  `components/search-filter-sheet.tsx`, `components/system-states.tsx`; Zustand um
  `onboarded`, `recentSearches`, `priceData` (live/cached/offline/demo) erweitert,
  Preis-Cache unter `preisfuchs-prices-v1`. `loadRealProducts` wirft jetzt bei Fehlern.
- Mitteilungen werden noch nicht verschickt (kein expo-notifications); Auswahl wird nur gespeichert.
- Skeleton-Ladezustand nicht nötig: Splash bleibt, bis Zustand und Preise geladen sind.
- Nächste Reihenfolge (vom Nutzer bestätigt): C+D (mehrere Listen, Teilen, Einkauf
  abgeschlossen, Benachrichtigungs-Inbox), danach F (RevenueCat, AdMob, Partnerlinks) und
  G (Login, Familie) – F/G brauchen einen Development Build statt Expo Go.

### 2026-10-07: Echte Preise und Preismeldungen
- Nutzerentscheidungen: automatische Prüfung für Open Prices; jede GTIN ein eigenes
  Produkt; Preismeldungen ohne Konto mit Bestätigung; kaufDA NUR interner letzter
  Check (nichts von kaufDA in der App).
- Open Prices API ignoriert alle Länder-/ID-Filter -> Agent pagt `order_by=-id` bis
  zum Cursor aus `update_runs` (source "Open Prices DE").
- `catalog_identity.parse_package` speichert Mengen als "5E+2" (Decimal.normalize).
  Funktioniert (JS Number/Python Decimal), aber Vergleichsschlüssel hängen daran;
  nicht ohne Migration der Schlüssel ändern.
- Offen: Bild-Pipeline (KI-Aufbereitung) wartet auf Freigabe einer kostenpflichtigen
  KI-API; AGENTS.md schließt Bezahl-APIs im MVP aus.

### 2026-10-04: Quellen-Agents
- Pro Datenquelle ein eigener Agent: OSM-Filialen und Open Food Facts wöchentlich,
  Open Prices weiterhin täglich (`price_update_job.py`).
- Nutzer wollte kaufDA-Preise veröffentlichen und die Quelle in der App nur als
  "Prospekt"/"Scan" ausweisen. Abgelehnt: verschleiert die Herkunft und
  widerspricht der Regel "Preisquelle immer sichtbar". Offen: Prospekte direkt beim
  Händler (mit ehrlicher Quelle) oder Lizenz-Feed von Bonial/marktguru.
- Schema-Zusatz (Migration `weekly_source_agents`) am 04.10. in Supabase eingespielt:
  `stores`-Spalten, 11 neue Ketten, `off_products`, `retailer_offers`.
- `retailer_offers_agent.py`: Adapter je Händler, prüft robots.txt, stoppt bei
  401/403/429, speichert keine Bilder, Quelle ehrlich z. B. "REWE Angebote (rewe.de), 5.–11. Oktober" (kein "KW" in der App, App ist für Privatleute).
  Stand 04.10.: Rewe erlaubt die Angebotsseiten per robots.txt, blockt aber Python-
  Clients per Fingerprint (403, curl bekommt 200) -> nicht umgehen. Netto und Kaufland
  403, Norma robots `Disallow: /`, Penny/Aldi laden Angebote per JavaScript-API,
  Lidl-Prospekt nur als Bilder. Agent ist deshalb NICHT im Workflow eingeplant.
  Realistische Wege: Lizenz-Feed (Bonial/marktguru/Händler) oder Nutzer-Scans
  (Kassenbon/Prospektfoto) in die Tabelle `retailer_offers`.
- Öffentliche View/Policy sind seit 07.10.2026 deutschlandweit geöffnet (Migration `open_public_prices_germany`, kein region-Filter mehr; country_code='DE' bleibt).

### Aktueller Stand, 2026-09-06: erster veröffentlichter BW-Pilot

- Die Ausführung wurde mit „weiter“ fortgesetzt. Keine globale Konfiguration
  geändert; claude-mem bleibt deaktiviert. Keine erneute Freigabe abgefragt.
- Lesesuche in vier BW-Stadtumkreisen: 141 Zeilen gesichtet, 86 Kandidaten.
  `scripts/discover_bw_prices.py` schreibt einen lokalen Bericht ohne Import.
  Kein Anspruch auf Vollerhebung oder aktuelle flächendeckende Preise.
- Drei neue GTINs anhand OFF-v3.6-Metadaten geprüft: Dobler Joghurt 500 g
  (4006888000565), bio Sonnenblumenöl 500 ml (4061461377601), EDEKA Herzstücke
  Stadionbratwurst 400 g (4311501134627). Die 76 Seed-Produkte bleiben erhalten.
  `data/catalog_corrections.json` enthält jetzt drei belegte Korrekturen.
  Unbekannte Merkmale verhindern weiterhin generische Eigenmarken-Gruppen.
- Open-Prices-Upstream bestätigt: `PRODUCT` mit Barcode hat leeres `price_per`.
  Adapter entsprechend korrigiert; gesetzte widersprüchliche Werte abgewiesen.
  Der frühere pauschale Ausschluss leerer Werte war zu streng.
- Dry-run mit sechs GTINs: 13 Treffer, sechs passend, sieben abgewiesen.
  Sechs echte Beobachtungen nach Prüfung öffentlich in Supabase geschrieben.
  Unmittelbarer Reimport ohne Publish-Flag erhält Korrekturen und Freigaben.
  Nachweislich unzulässige Quellen-IDs verlieren ihre Freigabe; Abruffehler
  lösen keine Löschung aus. `imported` zählt Upserts, nicht nur neue Zeilen.
- Remote nach Reimport: 8.941 Beobachtungen, davon sechs öffentlich; drei
  bestätigte Artikel, vier View-Einträge, keine doppelten Quellen-IDs.
  Alle 8.935 alten kaufDA-Zeilen bleiben intern. Keine neue DDL seit 05.09.
- Preisorte: Edeka/Rewe Fellbach und Aldi Süd Stuttgart. Beobachtet zwischen
  02.06. und 22.08.2026, also alle älter als 14 Tage am Prüftag. Sichtbarer
  Altershinweis; keine Live-Preis- oder Verfügbarkeitszusage.
- Öl-Frontbild visuell bestätigt und unverändert lokal unter
  `web/public/products/off-4061461377601-front.jpg` gespeichert. Zuordnung mit
  Artikel-ID, numerischer Packung, Herkunft und CC-BY-SA in `data/article_images.json`.
  Credits auf Karten und im Warenkorb. Joghurt-/Wurstbilder lieferten 403;
  diese Artikel verwenden Symbolbilder. Älterer Demo-Bildbestand nicht voll geprüft.
- Preisquelle auf Karten, Detail und Warenkorb verlinkt den konkreten Beleg.
  Browsermodus `--live` liest die echte öffentliche Preisview, simuliert nur
  Standortdienste und schreibt nichts in Supabase. Zusätzlich synthetische
  Katalogfixture zur Prüfung von Artikel, Multipack und Warenkorb.
- Prüfstand: 33 Webtests, 19 Backendtests, Webbuild und API-Smoke-Test bestanden.
  Browser bei 320/390/768/1440 px inklusive echtem Öl-/Warenkorbfluss geprüft.
  Vite-Größenwarnung bei etwa 501 kB JavaScript (146 kB gzip), kein Buildfehler.
  Bericht/Screenshots: `artifacts/live-pilot-20260906-final/`.
- Desktop und mobiler Warenkorb visuell geprüft. Verifizierte Packungsbilder
  werden vollständig eingepasst; auch Deal-Karten zeigen den Altershinweis.
- Arbeitsgrundlage: `docs/PILOT_2026-09-06.md`, `docs/KATALOG_IMPORT.md` und
  `docs/GESAMTPLAN.md`. Als Nächstes aktuellere Beobachtungen und Sortiment
  erweitern; danach Bedarfsbedienung, Adminoberfläche, Non-Food, Bild-/A11y-Audit.
  Native iOS-App liest Demo-Daten, Modellnachzug und Mac-/Xcode-Prüfung offen.
  Kein Commit/Push oder Webdeployment; geänderter CI-Workflow noch nicht ausgerollt.
  Ältere Abschnitte darunter sind historische Zwischenstände.

### Fortsetzung, 2026-09-05 ab 18:00 UTC

- Nutzer hat Ausführungsfreigaben abgeschaltet und „ok mach weiter“ gesagt.
  Aktuelle Umgebung: danger-full-access, approval_policy never. Keine erneute
  Nachfrage für bereits beauftragte Implementierung. Globale Codex-Konfiguration
  in dieser Fortsetzung nicht verändert; claude-mem bleibt deaktiviert.
- Supabase Preisfuchs `eanggjsdpjjskqycvknx` wieder aufgenommen, ACTIVE_HEALTHY.
  Backup in `artifacts/supabase-backup-20260905T180019Z/`: 76 Produkte, 5 Händler,
  8.935 Beobachtungen, keine Stores/Läufe; Counts/IDs/SHA-256 geprüft.
- Vier vorbereitete und zwei neue Katalogmigrationen remote ausgeführt.
  Initialschema war manuell vorhanden und ist jetzt als Baseline registriert;
  Connector-Zeitstempel auf lokale Migrationsversionen abgeglichen. Sieben
  Versionen stimmen überein. Abgleich-SQL im lokalen Sicherungsordner.
- Alle alten Beobachtungen sind kaufDA mit unbekannter Lizenz: erhalten,
  aber intern. 7.514 am Prüftag abgelaufen, neueste vom 10.08.2026.
  Keine Fake- oder Testpreise dauerhaft in Supabase eingefügt.
- Strukturierte Regeln für 76 Seed-IDs sowie Kinder-Joy-/Pokémon-Regeln in
  `data/product_rules.json`. Die beiden neuen Arten sind noch nicht befüllt.
  `catalog_identity.py`: stabile GTIN-/Quellenartikel-ID, vollständige Merkmale
  vor Eigenmarken-Gruppierung, numerische Packungen und Cent-Bedarfsrechnung.
- Dauerhafte `catalog_corrections.json` mit replace/isolate, Evidenz, Zeitstempel
  und vorher/nachher; zunächst leer. Automatische Werte und angewendete Korrektur
  bleiben am Artikel erhalten. Grafische Adminoberfläche/Konfliktvorschau offen.
- Preisimport: stabile Open-Prices-ID, echte Datums-/GTIN-/Centprüfung, OSM-
  Shoptyp, Land/BW und Händler. Keine Aldi-Nord-/Parkhaus-Zuordnung; unbekannte
  Preisbasis und Rabattbedingungen bleiben ungeprüft. Begrenzte Seiten/Retry,
  Schema-Preflight, no_data/partial/failed-Status und Bericht/Prüfliste ergänzt.
- Echter Pilot: 3/3 GTIN-Abrufe erfolgreich, 7 Treffer, 6 außerhalb/unbezüglich
  BW belegt und 1 Parkhaus; 0 importiert/veröffentlicht. Ein update_runs-Eintrag
  mit no_data gespeichert. `catalog_articles` leer, öffentliche Preisview leer.
- Web liest ausschließlich geprüfte View. Globale Artikel-IDs und strukturierte
  Packungen kommen im Warenkorb an. Filialen werden beim Ein-Laden-Plan getrennt;
  beobachtete Preise nicht einer anderen nahen Filiale zugeordnet. Neue Artikel
  erhalten gekennzeichnete Symbolbilder bis zum geprüften Packshot.
- Prüflauf: 32 Webtests, 17 Backendtests, Webbuild bestanden. Browserprüfung bei
  320/390/768/1440 px und synthetischer strukturierter Katalogfixture bestanden;
  Quelle, Multipack, Artikel-ID, Standort und Warenkorb geprüft. Screenshot
  `artifacts/catalog-20260905/catalog-fixture-390.png` visuell geprüft.
- Remote: `supabase/tests/catalog_roles.sql` mit anon/authenticated/service_role
  bestanden, alles zurückgerollt. API-Smoke-Test prüft explizit 42501 als
  Rechtefehler. Supabase nur erwarteter INFO-Hinweis update_runs ohne Client-Policy.
- CLI 2.116.0 über npx; Playwright 1.62.0 in scripts/requirements-browser.txt.
  Docker/psql fehlen, kein kompletter lokaler DB-Neuaufbau/pgTAP-Lauf. iOS noch
  nicht mit Xcode gebaut. Kein Commit/Push, kein Webdeployment.
- Neue Arbeitsgrundlage: `docs/KATALOG_IMPORT.md`. Nächster Schritt: gezielt
  passende BW-Beobachtungen/GTINs beschaffen, echte Artikel und Bilder bestätigen.
  Weiter offen: Non-Food-Befüllung, Bedarfsbedienung, Adminoberfläche, vollständige
  Bild-/Accessibility-Prüfung und iOS-Nachzug. Die älteren Abschnitte darunter
  sind historische Zwischenstände, insbesondere ihr INACTIVE-Vermerk.

### Fortsetzung nach Wiedereinstieg, 2026-09-05

- Gesamtplan: `docs/GESAMTPLAN.md`; Merkmalmatrix für alle 76 Seed-IDs:
  `docs/PRODUKT_VERGLEICHSREGELN.md`. Das ist die nächste Arbeitsgrundlage.
- `claude-mem@claude-mem-local` bleibt deaktiviert. Datei-/Suchaufrufe,
  Webtests und Backendtests liefen ohne gemeldeten Hook-Abbruch. SQLite-Log
  enthielt ab 10:11 UTC keine WARN/ERROR bzw. Hook-/Worker-Einträge; letzter
  auslesbarer Eintrag war 10:13:32 UTC. Nur dieses Zeitfenster ist belegt,
  die Ursache der früheren Abbrüche bleibt ungeklärt.
- Supabase-Connector ist verbunden; Projekt Preisfuchs `eanggjsdpjjskqycvknx`
  wurde als `INACTIVE` gemeldet. Kein Remote-Rollout, kein produktiver Import
  und keine Wiederaufnahme des Projekts durchgeführt. Augustzahlen historisch.
- Vorhandene Vorschau zuerst geprüft; danach neue Gestaltung in
  `web/src/shop.css` umgesetzt. `styles.css` enthält den vorherigen Entwurf
  und wird nicht mehr importiert. Desktop und mobile Demo bleiben lokal.
- Sichtbarer Datenstatus, Händlerabdeckung, Quellen/Datum an Produktkarten,
  funktionierende Auswahl „mit Preisbeobachtung“, Einkauf statt Kasse,
  öffentliche und personalisierte Rabattwahl auch mobil umgesetzt.
- Erste Zuordnungsabsicherung: Eigenmarken nur bei passender vollständiger
  Artikelbeschreibung; unbekannte Marken sowie Bio-/Fettstufenabweichungen
  bleiben als ungeprüfte Varianten getrennt. Kinder erkannt, Multipacktext
  erhalten, Bananen-Süßigkeiten und „Reis“/„Eis“-Fehlklassifikation abgesichert.
  Die vollständige strukturierte Matrix, numerische Packungs-/Bedarfsrechnung,
  dauerhafte manuelle Prüfliste und globale Hersteller-IDs bleiben offen.
- Bisheriger Prüfstand dieser Fortsetzung: 28 Webtests und Build erfolgreich,
  6 Backendtests erfolgreich. Browsercheck bei 320/390/768/1440 px ohne
  Seitenüberlauf und JS-Seitenfehler; Suche, Preisfilter, Rabattwahl, Mengen,
  Entfernen/Rückgängig, lokale Speicherung und Teilsummen geprüft.
- Browserwerkzeug: Python-Playwright im lokalen uv-Cache; Edge vorhanden.
  `scripts/inspect_web.py --start-server --verify` verwaltet den Node-Prozess
  direkt, weil der generische Serverhelfer unter Windows Kindprozesse übrig
  lassen kann. Bilder benötigen Netzwerkzugriff. Standortantworten sind im
  Test simuliert; Remote-Daten und echte Filialabdeckung nicht dadurch geprüft.
- Nächste Arbeit: vollständiges Merkmals-/Packungsmodell und Korrekturregeln;
  aktives Supabase-Projekt, Migrationen/Rechte frisch prüfen; erst dann kleiner
  Pilotimport mit belegten Quellen und Bildrechten. kaufDA bleibt deaktiviert.
  Kein KI-Bild erstellt, kein globaler Skill installiert, kein Commit/Push.

### Wiedereinstieg nach Codex-Neustart, 2026-09-05

- Nutzer hat vereinbart: zuerst Hook-Ausfälle stabilisieren, danach den
  ausführlichen Preisfuchs-Gesamtplan ausarbeiten und anschließend umsetzen.
- In der globalen Codex-Konfiguration wurde ausschließlich
  `plugins."claude-mem@claude-mem-local".enabled` auf `false` gesetzt.
  Die unveränderte Ausgangsdatei ist daneben als
  `config.toml.preisfuchs-hook-backup-20260905-100836-cf9f2af0b22a41af8ca2f21969cf8216.bak`
  gesichert. Der Vergleich bestätigte, dass keine andere Einstellung verändert wurde.
  Memory-Daten und die Claude-Installation wurden nicht verändert.
- Codex muss vollständig neu gestartet werden. Erst danach Datei-/Suchaufrufe
  und einen Projektcheck ausführen und neue Hook-Fehler prüfen. Die Ursache
  wiederholter Worker-Abbrüche ist noch nicht abschließend geklärt; nicht als
  behoben behaupten. Das Plugin nicht automatisch wieder aktivieren.
- Preisfuchs-Ziel: Einkauf vergleichen, zunächst Lidl, Aldi Süd, Rewe, Edeka
  und Kaufland in Baden-Württemberg. Bestehende lokale Vorschau zuerst ansehen;
  danach ein vollständiges neues Webdesign für Desktop und Mobilgeräte.
- Vor dem großen Import jede Produktart auf notwendige Trennmerkmale prüfen:
  etwa Bio/konventionell bei Bananen, Fettstufe/Bio bei Quark. Vergleichbare
  Eigenmarken bündeln, konkrete Markenartikel wie Kinder Joy händlerübergreifend
  zuordnen. Packungsgröße separat modellieren und beim Kaufpreis berücksichtigen.
  Keine Kategorien allein nach Titelteil bestimmen: Bananen-Süßigkeiten sind
  Süßigkeiten. Unsichere Zuordnungen prüfen statt automatisch zusammenführen.
- Sortiment einschließlich Tierbedarf, Drogerie und Non-Food wie Pokémon
  erweitern. Tatsächliche Quellenabdeckung kenntlich machen. Open Food Facts,
  Open Prices und Prospektseiten wie kaufDA als Kandidaten prüfen; ein produktiver
  kaufDA-Zugang und die erlaubte Weiterverwendung sind noch nicht bestätigt.
- Passende Originalbilder bevorzugen. Nutzer erlaubt KI-Bilder als Ersatz;
  für generische Produkte gekennzeichnete Symbolbilder, keine erfundenen
  Markenverpackungen. Bilder dauerhaft zuordnen und inhaltlich prüfen.
- Supabase-Zustand neu prüfen, Migration und Konnektoren planen, Importe und
  dauerhafte manuelle Korrekturen überwachen. Alte Datenstände unten sind historisch.
- Zusätzliche Werkzeuge sind recherchiert, aber noch nicht installiert:
  Playwright, @axe-core/playwright, Supabase CLI und Vercel React Best Practices.
  Vorhandene Design-/Supabase-Skills verwenden; OCR erst bei konkretem Bedarf.
  Autorisierung zur gezielten Installation und Umsetzung ist bereits gegeben.

- App-Rabatte sind seit 2026-08-10 als bedingte Preisbeobachtungen modelliert.
  Die Oberfläche kann mit/ohne App vergleichen und zeigt nötige Händler-Apps.
  Produktive Händler-Adapter oder Partnerfeeds für EDEKA App, Lidl Plus und
  weitere Apps fehlen noch; keine geschützten App-Schnittstellen automatisiert
  abrufen und personalisierte Coupons nie als allgemein verfügbar ausgeben.

- App-Rabatt- und Security-Migrationen in der verbundenen Supabase-Instanz
  ausrollen und danach RLS/Spaltenrechte mit anon-, authenticated- und
  service-role-Szenarien prüfen.
- Weitere konkrete, lizenzsaubere Barcodes/Produktzuordnungen ergänzen. Drei
  Produkte sind verifiziert; die übrige Katalogabdeckung ist noch offen.
- Optional Filialdaten später in Supabase cachen, damit die Web-App nicht bei
  jeder PLZ-Änderung direkt Overpass abfragen muss.
- Native iOS-App auf einem Mac mit Xcode bauen oder später per TestFlight verteilen.
- Prüfstand Supabase 2026-08-27: 76 Produkte, 8.935 Beobachtungen, davon 7.452
  abgelaufen; neueste Beobachtung 2026-08-10. `requires_app` war remote noch
  nicht vorhanden. Das ist ein Datenqualitätsstatus, keine Live-Abdeckung.
