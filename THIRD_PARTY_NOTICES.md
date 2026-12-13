# Drittquellen und Lizenzen

Diese Datei ist eine technische Bestandsaufnahme und keine Rechtsberatung.
Vor einer öffentlichen Veröffentlichung müssen Quellen, konkrete Assets und
die Art der Datenbankkombination rechtlich geprüft werden.

## Schrift im Logo

- Wortmarke und App-Symbol nutzen Buchstabenformen aus **Fredoka Bold**
  (Copyright 2016 The Fredoka Project Authors), lizenziert unter der
  SIL Open Font License 1.1: <https://openfontlicense.org>. Die Formen sind als
  Vektorpfade in `docs/brand/` gespeichert; die Schriftdatei selbst wird nicht
  ausgeliefert.

## Schrift in der App (`mobile/`, seit 08.12.2026)

- Überschriften und Preise der Expo-App nutzen **Fredoka** in den Schnitten
  SemiBold (600) und Bold (700), Copyright 2016 The Fredoka Project Authors,
  lizenziert unter der SIL Open Font License 1.1: <https://openfontlicense.org>.
- Die Schriftdateien stammen aus dem npm-Paket `@expo-google-fonts/fredoka`
  (Paketcode MIT, Schrift OFL 1.1; Lizenztext in `LICENSE_FONT` des Pakets) und
  werden mit der App gebündelt. Sie werden zur Laufzeit lokal registriert und
  nicht von Google-Servern geladen. Die Schrift wird nicht einzeln verkauft
  oder verändert; der OFL-Lizenztext muss einer App-Distribution beiliegen
  (z. B. in den Lizenzhinweisen der App).

## Schrift auf der Website (`web/`, seit 08.12.2026)

- Die Website nutzt **Fredoka** SemiBold (600) und Bold (700), Copyright 2016 The Fredoka
  Project Authors, SIL Open Font License 1.1. Die Dateien liegen in `web/src/assets/fonts/`
  und werden vom eigenen Server ausgeliefert (nicht von Google). Der Lizenztext liegt unter
  `web/public/fonts/OFL.txt` und ist unter https://korblo.de/fonts/OFL.txt abrufbar.

## Open Prices / Open Food Facts

- Preisfuchs nennt Open Prices als Quelle jeder übernommenen Beobachtung.
- Open-Prices-Daten stehen unter der Open Database License (ODbL) und verlangen
  Attribution sowie je nach Nutzung Share-Alike. Die offizielle Dokumentation
  warnt ausdrücklich davor, nicht frei weitergebbare Daten in denselben offenen
  Datenbestand zu mischen:
  <https://openfoodfacts.github.io/open-prices/guides/data/>.
- Open-Food-Facts-Produktdaten stehen ebenfalls unter ODbL; API-Aufrufe müssen
  die Quelle nennen, die Rate-Limits respektieren und einen eigenen User-Agent
  verwenden:
  <https://support.openfoodfacts.org/help/en-gb/12-api-data-reuse/94-are-there-conditions-to-use-the-api>.
- Die Lizenz eines konkreten Produktbilds muss vor Übernahme oder Self-Hosting
  einzeln geprüft und zusammen mit der nötigen Attribution dokumentiert werden.

## OpenStreetMap, Nominatim und Overpass

- Standortdaten: © OpenStreetMap-Mitwirkende, ODbL;
  <https://www.openstreetmap.org/copyright>.
- Kartenkacheln der Website (seit 13.12.2026, Leaflet 1.9.4, BSD-2-Clause): `tile.openstreetmap.org`,
  © OpenStreetMap-Mitwirkende. Die Kachel-Richtlinie verlangt Namensnennung, sichtbaren Hinweis und kein
  Vorabladen und ist nicht für starken Verkehr gedacht:
  <https://operations.osmfoundation.org/policies/tiles/>. Bei wachsender Nutzung auf einen eigenen oder
  vertraglichen Kachel-Anbieter wechseln.
- Die öffentliche Nominatim-Instanz erlaubt nur moderate, nutzerinitiierte
  Nutzung, höchstens 1 Anfrage pro Sekunde, verlangt Attribution und empfiehlt
  Caching sowie einen austauschbaren Dienst:
  <https://operations.osmfoundation.org/policies/nominatim/>.
- Die Web-App wartet deshalb 1,1 Sekunden nach der letzten PLZ-Änderung, cached
  Standortabfragen 7 Tage und erlaubt alternative Nominatim-/Overpass-Basis-URLs
  über Deployment-Variablen. Für größere oder kommerzielle Nutzung ist ein
  eigener oder vertraglich geeigneter Dienst erforderlich.

## Produkt- und Händlerbilder

### Geprüfter Pilot vom 06.09.2026

Das unverändert übernommene Frontfoto für GTIN `4061461377601` (bio
Sonnenblumenöl kaltgepresst, 500 ml) liegt unter
`web/public/products/off-4061461377601-front.jpg`. Artikel-ID, Packungsprüfung,
Original-URL, Abruf-/Prüfdatum und Lizenz stehen in `data/article_images.json`.

- Foto: Open Food Facts contributors;
  [Produkt und Quelle](https://world.openfoodfacts.org/product/4061461377601).
- [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), gemäß der
  [offiziellen Bildlizenz-Dokumentation](https://openfoodfacts.github.io/openfoodfacts-server/api/tutorials/license-be-on-the-legal-side/).
- Original: `https://images.openfoodfacts.org/images/products/406/146/137/7601/front_de.4.400.jpg`.
- SHA-256 der unveränderten Datei:
  `690da7bf481da790d5814a1fd15f4ff5a6b4000350fda06a35624d25fd48853b`.
- Quelle und Lizenz erscheinen bei Produktkarten, Angeboten und Warenkorb.
  Andere Packungsgrößen oder Artikel erhalten dieses Foto nicht automatisch.

Die Bildabrufe für Dobler-Joghurt und Stadionbratwurst wurden mit HTTP 403
abgewiesen. Dafür wurden keine Bilder freigegeben; sie verwenden gekennzeichnete
Symbolbilder. Das Cola-Foto wurde nur lokal geprüft und nicht übernommen.

### Älterer Demo-Bildbestand

Der aktuelle MVP enthält kuratierte externe Bild-URLs verschiedener Hosts.
Eine erreichbare URL ist keine Nutzungs- oder Hotlink-Erlaubnis. Vor App Store,
öffentlichem Web-Release oder Marketing müssen alle Bilder durch nachweislich
lizenzierte, selbst gehostete Assets ersetzt oder mit Quelle, Lizenz und
Attribution einzeln dokumentiert werden. Händlerlogos siehe nächster Abschnitt.

### Händlerlogos (seit 12.12.2026 nur aus der Datenbank)

Website, Android- und iPhone-App zeigen echte Händlerlogos, aber keine bringt sie mehr mit: Sie liegen als
quadratische Kacheln (256 px) in `data/chain_logos/`, im öffentlichen Bucket `logos` und in der Tabelle
`chain_logos` (Workflow `publish-chain-logos.yml`). Die Kacheln wurden früher mit `scripts/make_store_tiles.py`
erzeugt: nur zugeschnitten, skaliert und mit der Grundfarbe des Logos aufgefüllt. Quelle sind PNG-Renderings (Breite 330 px) dieser
Wikimedia-Commons-Dateien; Commons führt alle als „Public domain“ mit dem Hinweis
„trademarked“:

- `File:Lidl-Logo.svg`, `File:Aldi Süd 2017 logo.svg`, `File:Logo REWE.svg`,
  `File:Logo Edeka.svg`, `File:Kaufland 201x logo.svg`, `File:Penny-Logo.svg`,
  `File:Aldi Nord 201x logo.svg`, `File:Netto Marken-Discount 2018 logo.svg`,
  `File:Norma Logo.svg`
  (<https://commons.wikimedia.org/>).

Urheberrechtlich frei heißt nicht markenrechtlich frei: Die Logos sind Marken
der jeweiligen Händler. Sie dienen nur zur Kennzeichnung des Markts beim
Preisvergleich und dürfen keine Partnerschaft oder Empfehlung suggerieren.
Vor App-Store-Veröffentlichung rechtlich prüfen.

## Software-Abhängigkeiten

JavaScript-Abhängigkeiten sind in `web/package-lock.json`, Python-
Direktabhängigkeiten in `backend/jobs/requirements.txt` festgehalten.
Dependabot und der Web-Sicherheitsworkflow überwachen Aktualisierungen. Vor
einer Distribution der nativen App ist zusätzlich ein vollständiger
Lizenzbericht aller eingebundenen Binär- und Quellabhängigkeiten zu erzeugen.

Karte der Website (`web/`, seit 13.12.2026), mitgeliefert im Website-Bundle:

- Leaflet 1.9.4, © Volodymyr Agafonkin, CloudMade; BSD-2-Clause (https://github.com/Leaflet/Leaflet).
- Leaflet.markercluster 1.5.3, © Dave Leaver; MIT (https://github.com/Leaflet/Leaflet.markercluster).
  Fasst dichte Filialen zu einer Kachel mit Zähler zusammen.

## Entwickler-Skills (nicht Teil der App)

`.claude/skills/` enthält unveränderte Skills für Claude Code: `play-policy-insights` von
Google LLC aus [android/skills](https://github.com/android/skills) (Apache-2.0) und fünf Skills
von 650 Industries, Inc. (Expo) aus [expo/skills](https://github.com/expo/skills) (MIT). Die
Lizenztexte liegen jeweils im Skill-Ordner.
