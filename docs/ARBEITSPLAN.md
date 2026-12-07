# Arbeitsplan von der Probe bis zum Store-Start

Stand 05.12.2026 · Technische Basis `05eb34f` · Internes Projekt Preisfuchs

Die App heißt seit 06.12.2026 **Korblo** ([Marke](BRANDING.md)). Ziel
ist eine App für Deutschland, in der man ohne Konto Produkte sucht, beobachtete Preise im eigenen Umkreis
vergleicht und eine Einkaufsliste zusammenstellt. Die erste Veröffentlichung konzentriert sich auf SwiftUI für
iPhone. Android folgt mit Expo. Die Webprobe bleibt ein Weg, den Vergleich zu zeigen und später die Support-
und Datenschutzseiten zu verlinken.

## Was heute steht

| Bereich | Geprüfter oder dokumentierter Stand |
| --- | --- |
| SwiftUI-Probe | iOS 17+, fünf Tabs, Demo und Supabase, Suche einschließlich Serversuche, Favoriten, gespeicherte Einkaufsliste, Marktvergleich mit Mengen und Abdeckung, Einkaufsmodus. Produktdetails mit Preisquelle, Datum, 90-Tage-Verlauf und lokalem Preisalarm. Preis melden mit E-Mail-Code, Filialauswahl und Barcode oder manueller Eingabe. [iOS-CI vom 30.11.](https://github.com/HamidK193/Preisfuchs/actions/runs/46475634877) |
| Prüfungen | Kit-Tests unter Linux, App-Tests und UI-Test auf dem iPhone-Simulator grün für `492cf3f`. Der Simulatorlauf verwendet Demo-Daten. Der TestFlight-Workflow ist vorbereitet und hat noch keinen ausgeführten Lauf. [TestFlight-Workflow](../.github/workflows/ios-testflight.yml) |
| Backend | Täglicher Import aus Open Prices, Katalog aus Open Food Facts und Marktstandorte aus OSM. Öffentliche Preise ohne eigenes Gültigkeitsende laufen nach 90 Tagen aus. Der Filial-Nachlauf vom 02.12. aktualisierte vier zuvor ausgefallene Bundesländer. Meldungs-API, Moderations-CLI und wöchentliche Wartung sind eingerichtet. [Datenpipeline](swiftui-plan/04-daten-pipeline.md), [Moderation](MODERATION.md), [Wartung](WARTUNG.md) |
| Web und Expo | Webprobe mit Produkt- und Warenkorbvergleich, Teilen per Link und Pages-Workflow. Expo hat SDK 58, geprüfte Jest-Suiten und Typprüfung. Der neue Vertrag für „Preis melden“ ist umgesetzt. Ein eigener Release-Build und ein aktueller Gerätetest stehen aus. [Pages-Deployment vom 30.11.](https://github.com/HamidK193/Preisfuchs/actions/runs/46466603910), [Expo-Probe](../mobile/README.md) |

### Preisabdeckung am 05.12.2026 um 21:13 MEZ

| Messung | Anzahl |
| --- | ---: |
| OFF-Produkte im Katalog | 29.446 |
| Aktive Filialen aus OpenStreetMap | 32.371 |
| Öffentliche Preisbeobachtungen im aktuellen Preisbestand | 1.142 für 1.093 Artikel |
| Preisbeobachtungen aus den letzten 14 Tagen | 142 |
| Preiszeilen mit aktiver, geokodierter Filiale | 1.077 an 112 Filialen in 84 Filial-PLZ, davon 130 Zeilen aus den letzten 14 Tagen |

Die Zählung stammt aus `data_status`, `current_price_observations` und dem belegten Join über `stores.id`. Im
öffentlichen Bestand gab es sechs Artikel mit Preisen bei zwei Händlern innerhalb derselben Ortsgruppe
(Strausberg). Für die letzten 14 Tage lag diese Zahl bei null. Die Stichprobe zählt regulär zugängliche
Preise und gruppiert nach Ort und Bundesland. Die Auswertung nach Suchradius steht aus. Der tägliche
Preisimport lief am 05.12. erfolgreich.

In SwiftUI werden PLZ und Radius gespeichert. Der Preisabruf läuft derzeit für ganz Deutschland. Für die
Produktfreigabe sind der tatsächliche Umkreisfilter und genügend belegte Preise für einen brauchbaren
Vergleich die beiden wichtigsten Aufgaben. [Standortauswahl](../ios/Preisfuchs/App/LocationSheet.swift),
[Preisabruf](../ios/Preisfuchs/Services/SupabasePriceService.swift)

## Reihenfolge und Abnahme

| Etappe | Ergebnis | Abhängigkeit |
| --- | --- | --- |
| 1. Interne iPhone-Probe | Signierter Build ist auf einem echten iPhone installiert und getestet. | Apple-Konto, App-ID, Symbol und Build-Konfiguration |
| 2. Regionale Beta | Ein echter Standortvergleich ist reproduzierbar. Testende können eine Liste vergleichen und Preisfehler melden. | PLZ/Radius, regionale Preisabdeckung, Datenschutz und funktionsfähige Meldungen |
| 3. iOS 1.0 | Der deutsche Store-Eintrag ist freigegeben. Betrieb, Support und Moderation haben Zuständige. | Geräte- und Beta-Abnahme, Store-Prüfung, veröffentlichte Rechtstexte |
| 4. Android 1.0 | Die Kernabläufe laufen in einem signierten Android-Build aus Google Play. | Fertige SwiftUI-Version, Expo-Abgleich und Play-Freigabe |
| Ausbau | Geteilte Haushalte, Widgets, Push und die geplante Monetarisierung werden paketweise ergänzt. | Je nach Paket Datenbasis, Konten, Nachweise oder Store-Freigaben |

Interne iPhone-Probe, Standortfilter und Datenerhebung können parallel vorbereitet werden. Für die regionale
Beta ist eine Testwoche als erster Durchlauf vorgesehen. Die weitere Dauer hängt von den Ergebnissen auf dem
Gerät, der Preisabdeckung und den Store-Prüfungen ab.

Das Projektteam bearbeitet die technischen Aufgaben. Der Betreiber entscheidet über Name und Ausgaben,
stellt Konto- und Anbieterangaben bereit und organisiert Geräte und Moderation.

## 1. Interne iPhone-Probe

- [ ] **Name und Kennung absichern.** Name Korblo und iOS-Bundle-ID `de.korblo.app` sind am 06.12. gesetzt.
  Offen: Markenrecherche in DPMAregister/TMview, App-Store-Suche und Kauf von `korblo.de`/`korblo.app`.
  Apple bindet die Kennung nach dem ersten Upload an den App-Eintrag. Domainkauf und Markenanmeldung sind
  eigene Kostenentscheidungen. [DPMA-Markenrecherche](https://www.dpma.de/marken/markenrecherche/), [Apple zu
  Bundle-IDs](https://developer.apple.com/documentation/xcode/changing-the-bundle-identifier)
- [x] **App-Symbol.** Der lächelnde Korb ist in iOS, Expo und Web eingebunden (`scripts/render_brand_icons.py`).
- [ ] **iOS-Build vorbereiten.** `PrivacyInfo.xcprivacy` mit
  begründeter Verwendung von `UserDefaults` in den App-Target aufnehmen und das Archiv auf Manifest und Symbol
  prüfen. Beratenden `swift-format`-Fehler gezielt korrigieren. [Apple zu Required Reason
  APIs](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api)
- [ ] **Apple-Zugang und Signierung.** Der Betreiber entscheidet über die Mitgliedschaft, nimmt Enrollment und
  Zahlung im eigenen Konto vor und gibt die benötigten Team-/App-Store-Connect-Zugänge frei. Danach
  App-Eintrag, Signierung, Release-Konfiguration für Supabase und Secrets einrichten. Apple nennt 99 USD pro
  Mitgliedsjahr bzw. den örtlichen Preis. Ohne Mac ist die Mitgliedschaft Voraussetzung für jeden Gerätetest:
  gebaut und signiert wird in GitHub Actions, installiert über TestFlight.
  [Apple-Mitgliedschaft](https://developer.apple.com/help/account/membership/program-enrollment)
- [ ] **Archiv und Installation belegen.** Manuellen TestFlight-Workflow nach Einrichtung ausführen,
  Archive/Export prüfen und Build intern installieren. Auf dem iPhone mit Supabase Suche, Quellenanzeige,
  Liste und Neustart prüfen. Mit Testkonto Kamera, manuelle Eingabe, E-Mail-Code und Meldung testen. Einen
  kontrollierten Testdatensatz nutzen, der aus öffentlichen Vergleichspreisen herausgehalten wird.
  [TestFlight-Workflow](../.github/workflows/ios-testflight.yml),
  [TestFlight](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/)

Für die **Abnahme** liegen Buildnummer und iPhone-Testprotokoll mit einem beobachteten Preis, gespeicherter
Liste und durchlaufener Testmeldung vor.

## 2. Regionale Beta

- [ ] **Echte PLZ- und Radius-Suche.** Standort in der Preisabfrage, Serversuche, Angeboten und im Warenkorb
  einheitlich berücksichtigen. Belegter Filialpreis, Händlerpreis und deutschlandweiter Richtwert erhalten
  eindeutige Labels. Filialzuordnung nur über einen belegten Standort. Fehlende Preise ergeben eine markierte
  Teilsumme. Preisquelle und Beobachtungsdatum stehen an jeder Preiszeile, einschließlich „ab“-Treffern aus
  der Serversuche. [Suchvertrag](SUCHE.md), [Vergleichsregeln](PRODUKT_VERGLEICHSREGELN.md)
- [ ] **Nützliche Preise für ein Pilotgebiet.** Frische, zulässige Packungspreise je PLZ-Radius, Artikel,
  Filiale und Händler messen. Ein Gebiet mit Prüfenden und ausreichenden Daten wählen, dort gängige Artikel
  über Open Prices und moderierte eigene Beobachtungen ergänzen. Gleiche GTIN/Packung, Pfand, Grundpreis und
  Rabattbedingungen stichprobenartig prüfen. Für ein Gebiet mit geringer Abdeckung verständliche Leerzustände
  testen. [Datenpipeline](swiftui-plan/04-daten-pipeline.md)
- [ ] **Erststart und Offline-Fälle.** PLZ und Lieblingsmärkte beim Einstieg verfügbar machen, Gastnutzung
  erhalten und Auswahl später änderbar machen. Letzten echten Preisstand für einen Offline-Neustart mit Datum
  vorhalten. Demo, alte Preise und Ladefehler sichtbar kennzeichnen. Beim Test auch fehlende Standortfreigabe,
  ungültige PLZ, Radiuswechsel und Netzverlust abdecken.
- [ ] **Konten und Mitmachen.** `delete_my_account` am Profil anbinden und Löschung, Ende der Sitzung und
  Verhalten nach Neustart mit einem Testkonto prüfen. E-Mail-Code mit genau sechs Ziffern, erneuten Versand
  und Zustellung an typische Mailanbieter testen. Eigenen SMTP-Versand mit Absenderdomain einrichten, sobald
  die benötigten Zugänge vorliegen. Die Preis-Meldung mit einem Betreiber testen, der mindestens wöchentlich
  prüft und Rückstände bearbeitet. Private Fotos und Löschfristen im Datenfluss berücksichtigen.
  [Preis melden](PREIS_MELDEN.md), [Wartung](WARTUNG.md),
  [Apple-Kontolöschung](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion)
- [x] **Gesamten Katalog zugänglich machen.** Am 06.12. sind 26.244 freigegebene Artikel in 15 Kategorien
  seitenweise abrufbar. App und Web bekommen Kategorien und Bilder aus derselben API. [Katalogvertrag](SUCHE.md)
- [ ] **Bilder.** Am 06.12. haben 115 Artikel einen freigegebenen Packshot. Die ersten 105 stammen aus der
  Prüfung der häufigsten Artikel. Zehn Packshots kamen beim Redesign hinzu. Weitere passende Packshots
  mit belegter Lizenz und Attribution freigeben. Bildlücken erscheinen als Kategoriesymbol.
- [ ] **Externe Beta.** Betreiber- und Supportangaben, Datenschutzhinweise für die Beta und vollständigen
  Testzugang vorbereiten. Ersten externen Build für TestFlight-Prüfung einreichen. Eine kleine Gruppe prüft
  echte Einkäufe, Vor-Ort-Preisabweichungen, leere Treffer, Liste, Abhaken und Feedback. [Apple zu externer
  TestFlight-Beta](https://developer.apple.com/testflight/)

Als **Abnahme** dient ein Beispielkorb mit fünf gängigen Artikeln und je einem belegten Preis aus den
letzten 14 Tagen für jeden Artikel bei zwei Märkten im gewählten Umkreis. Der Zielwert dient als Vorschlag
für die erste Beta. Ein zweiter Test in einem dünn versorgten Gebiet zeigt korrekte Lücken. Bei zu wenig
Preisen weitere Daten sammeln und die Aussage zum Startgebiet daran ausrichten.

## 3. iOS 1.0 und Betrieb

- [ ] **Einkaufsfunktionen fertigstellen.** Mehrere Listen und Teilen als Text oder Import-Link, korrekte
  Mengen und erneutes Öffnen nach Neustart. Markt-Detail und Kartenansicht mit Adresse, Öffnungszeiten und
  Preisabdeckung. Einen vollständigen Ein-Laden-Einkauf nur aus belegten Preisen berechnen. Die Webprobe kann
  auf mehrere Märkte aufteilen. Die native App zeigt Summen und Abdeckung je Markt.
  [Screen-Plan](APP_SCREENS_PLAN.md), [SwiftUI-Plan](SWIFTUI_PLAN.md)
- [ ] **Rechtliches und Web.** Betreiber, Supportkontakt und Moderationszuständigkeit festlegen. Öffentliche
  Seite mit Impressum, Datenschutz, Lizenzhinweisen und Support erstellen, in der App verlinken und auf Handy
  prüfen. Tatsächliche Datenflüsse dokumentieren, insbesondere PLZ/Geocoding, Login, Preisberichte, Bildhosts
  und Foto-Löschfristen. Nutzungsbedingungen externer Daten- und Kartendienste für die geplante Last prüfen.
  [Datenflüsse](PRIVACY_DATA_FLOW.md), [Apple zu
  App-Datenschutz](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy)
- [ ] **Freigabebuild testen.** App- und UI-Tests zum Release-Commit sowie die Geräteprüfung belegen. Auf
  kleiner und größerer Anzeige, mit VoiceOver und größerer Schrift testen. Updates erhalten Listen und
  Favoriten. Offline, Preisalter, fehlende Preise, Ablehnung der Kamera, Login und Löschen abdecken. Beim
  bestehenden Beratungsstatus des UI-Jobs seinen Ausgang separat prüfen.
- [ ] **Store-Eintrag erstellen.** Anzeigename, Beschreibung mit belegtem Datenumfang, Screenshots aus dem
  Freigabebuild, Alterseinstufung, Datenschutz- und Support-URLs, Datenschutzangaben, EU-Anbieterstatus und
  Review-Zugang in App Store Connect. Nach App Review manuell für Deutschland freigeben. [Apple zur
  Einreichung](https://developer.apple.com/app-store/submitting/), [Apple zum
  EU-Anbieterstatus](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/)
- [ ] **Betrieb übernehmen.** Verantwortliche für Importfehler, Moderation, Nutzeranfragen und Korrekturen
  benennen. Den täglichen und wöchentlichen Lauf beobachten, Preisabdeckung und DB-/Storage-Auslastung prüfen,
  Reserve und Vorgehen bei fehlerhaftem Import dokumentieren. Backup und Wiederherstellung vor größerem
  Rollout prüfen. Nach Veröffentlichung Bewertungen, Abstürze, Login-Zustellung und Preisprobleme auswerten.
  [Wartung](WARTUNG.md), [Moderation](MODERATION.md)

Für die **Abnahme** ist der freigegebene Store-Build installierbar. Der regionale Vergleich und die
Einkaufsliste funktionieren mit echten Daten, Rechtstexte sind erreichbar und der Routinebetrieb hat
einen Verantwortlichen.

## 4. Android mit Expo

- [ ] **Expo nach SwiftUI-Abnahme angleichen.** Gastnutzung, PLZ/Radius, Quellenanzeige, Suche, Vergleich,
  Preis-Meldung, Liste, Offline und Kontolöschung gegen dieselben Kriterien prüfen. Vorhandenes Onboarding,
  mehrere Listen, Teilen und Haushalte aus Expo berücksichtigen. Fehlerfälle und Gerätetests zusätzlich zu
  Jest und TypeScript belegen. [Expo-Probe](../mobile/README.md)
- [ ] **App-Kennung und signiertes Bundle.** Anzeigename, Android-Paket-ID, URL-Scheme und EAS-Verknüpfung
  abstimmen und ältere geteilte Links berücksichtigen. Google-OAuth-Clients, Redirects und Signing-Fingerabdruck
  für den tatsächlichen Release-Build prüfen. Signiertes AAB mit dem dann aktuellen Play-Ziel-SDK auf echten
  Android-Geräten und im internen Play-Track testen.
- [ ] **Google Play vorbereiten.** Betreiberkonto, Store-Angaben, Datensicherheit, Datenschutz, Support und
  erreichbaren Webweg zur Kontolöschung einrichten. Google nennt einmalig 25 USD für die Registrierung. Bei
  persönlichen Konten, die nach dem 13.11.2023 erstellt wurden, verlangt Google einen geschlossenen Test mit
  mindestens 12 Testenden, die 14 Tage durchgehend angemeldet bleiben. Danach Produktionszugang beantragen.
  [Play-Konto](https://support.google.com/googleplay/android-developer/answer/6112435),
  [Play-Testanforderungen](https://support.google.com/googleplay/android-developer/answer/14151465),
  [Play-Kontolöschung](https://support.google.com/googleplay/android-developer/answer/13327111)
- [ ] **Play-Start abnehmen.** Release aus dem Store installieren, Upgrade und Kernabläufe prüfen, Meldungen,
  Abstürze und Preisabdeckung wie bei iOS beobachten.

## Ausbau und offene Entscheidungen

- [ ] **Angebote und Aufteilung.** Befristete Community-Angebote mit gültigem Zeitraum unterstützen.
  Mehr-Läden-Plan und Route nach belegter Abdeckung ergänzen, sobald genügend Preise für einen Vergleich
  vorliegen. [Screen-Plan](APP_SCREENS_PLAN.md)
- [ ] **Belegfoto in SwiftUI.** Optionales Foto an die vorhandene Meldungs-API anbinden. Privaten Zugriff,
  Abbruch beim Upload und Löschen nach Moderation prüfen. [Preis melden](PREIS_MELDEN.md),
  [Wartung](WARTUNG.md)
- [ ] **Familie und Gruppen.** Vorhandenes Haushalts-Backend in SwiftUI anbinden. Einladungen, gemeinsames
  Abhaken, Austritt und Löschung mit zwei Konten testen. Benachrichtigungs-Inbox ergänzen.
  [SwiftUI-Plan](SWIFTUI_PLAN.md)
- [ ] **Einkaufsmodus und Alarme.** Widgets und Live Activity, danach serverseitige Preisalarme und Push mit
  opt-in und Abmeldung. Der lokale Alarm und die Preishistorie gehören schon zur Probe.
  [SwiftUI-Plan](SWIFTUI_PLAN.md)
- [ ] **Zusätzliche Anmeldung.** Google-Login auf iOS bei Bedarf ergänzen. Bei Drittanbieter-Login die
  gleichwertige Option nach Apples Richtlinie 4.8 prüfen.
  [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/#login-services)
- [ ] **Plus, Anzeigen und Online-Partner.** Der bestehende Entwurf sieht diese Pakete ab Launch vor. Für die
  Planung ist ein kostenloser erster Kernrelease angenommen. Falls die Pakete zu 1.0 gehören, Store-Abos mit
  Kauf, Wiederherstellung und Kündigung, Einwilligung, Partnerkonten und Freigaben als eigene Meilensteine vor
  die Store-Einreichung ziehen. Anzeigen als „Anzeige“, Affiliate als „Partnerlink“, Online-Preise als
  „Online-Preis“ kennzeichnen. Preis-Rangliste unabhängig halten. [Monetarisierung](MONETARISIERUNG.md)
- [ ] **Betreiberentscheidungen bündeln.** Name und iOS-Kennung, Apple-Mitgliedschaft und App-Store-Zugriff
  zuerst. Anbieter-/Supportangaben, Test-iPhone und Moderation für die Beta. Absenderdomain/SMTP, Domainkauf,
  Markenanmeldung und Partnerzugänge nach Bedarf. Google-Konto und Android-Geräte für Etappe 4.

Beim Expo-Abgleich auch den Audit-Stand prüfen. Die zuletzt dokumentierten npm-Funde betrafen Entwicklungs-
und Build-Werkzeuge.

## Nächste drei Arbeitspakete

1. **Interne Probe vorbereiten.** Namensprüfung, Icon-Skizze, Privacy-Manifest und Archivkonfiguration.
   Parallel Betreiberzugang und Geräte organisieren.
2. **Lokalen Vergleich herstellen.** PLZ/Radius als Grundlage für Preis- und Suchabfragen verwenden.
   Regionalen Messlauf mit einem konkreten Einkaufskorb wiederholen und Pilotgebiet aus den Daten wählen.
3. **Beta absichern.** Kontolöschung und Login-Zustellung prüfen, Support/Datenschutz ergänzen, TestFlight auf
   dem iPhone abnehmen und danach die externe Beta öffnen.

### Offen beim Betreiber: automatische Datenbank-Migrationen freischalten (ca. 10 min, geplant)

Seit 07.12.2026 spielt `.github/workflows/db-migrate.yml` neue Migrationen bei jedem Push auf `main` ein.
Der Lauf vom 07.12. endete aber mit „SUPABASE_ACCESS_TOKEN oder SUPABASE_DB_PASSWORD fehlt“. Bis die Secrets
da sind, werden Migrationen weiter von Hand im SQL-Editor eingespielt.

1. **Token:** supabase.com → Profil → „Access Tokens“ → „Generate new token“ (Name z. B. „GitHub Korblo“).
2. **DB-Passwort:** Projekt `eanggjsdpjjskqycvknx` → Project Settings → Database. Wenn das Passwort
   unbekannt ist, dort zurücksetzen. Die App nutzt Anon- bzw. Service-Role-Schlüssel und ist davon nicht betroffen.
3. **Eintragen:** GitHub → Repo → Settings → Secrets and variables → Actions → „New repository secret“:
   `SUPABASE_ACCESS_TOKEN` und `SUPABASE_DB_PASSWORD`. Keine Schlüssel in Chats oder ins Repo.
4. **Danach (Claude):**
   - Action „Database migrations“ einmal mit `mode=plan`.
   - Bereits von Hand eingespielte Versionen (u. a. `20261208090000_korblo_categories_v2`) mit
     `mode=mark-applied` eintragen.
   - Ab dann läuft es automatisch.

Fachlicher Ursprung und historischer Baden-Württemberg-Pilot sind im [Gesamtplan vom September](GESAMTPLAN.md)
beschrieben. Die [TestFlight-Bausteine](swiftui-plan/phase0/02-ci-build.md) und die
[SwiftUI-Teilpläne](SWIFTUI_PLAN.md) liefern technische Details.
