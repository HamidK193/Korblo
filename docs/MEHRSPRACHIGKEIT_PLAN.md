# Mehrsprachigkeit für Korblo

Planstand 21.12.2026. Die erste Welle umfasst Deutsch, Englisch und Türkisch. Italienisch, Spanisch und
Russisch folgen auf derselben Grundlage. Die Oberflächensprache bestimmt die Beschriftung. Die Suche versteht
die unterstützten Suchbegriffe unabhängig davon, welche Sprache ausgewählt ist.

## Stand im Repository

| Bereich | Vorhanden |
|---|---|
| iPhone | Deutsch ist die einzige deklarierte Sprache. Ein Teil der Texte steht zentral in [`Wording.swift`](../ios/Preisfuchs/App/Wording.swift), weitere Texte stehen direkt in den Views. [`project.yml`](../ios/project.yml) enthält auch deutsche Systemdialogtexte für Kamera und Standort. Ein String Catalog ist in der [SwiftUI-Planung](swiftui-plan/02-screens-ux.md#47-lokalisierung) vorgesehen. |
| Android | Beschriftungen stehen überwiegend direkt in den Komponenten, etwa in [Tab-Navigation](../mobile/src/app/(tabs)/_layout.tsx) und [Profil](../mobile/src/app/(tabs)/profil.tsx). [`app-state.tsx`](../mobile/src/state/app-state.tsx) bietet bereits lokale Speicherung. |
| Web | [Landingpage](../web/index.html) und [Web-App](../web/app/index.html) verwenden `lang="de"`. Seitentexte stehen in den HTML-Dateien und App-Texte in Komponenten wie [`ProfilePage.tsx`](../web/src/ProfilePage.tsx). |
| Suche | Alle drei Plattformen verwenden `catalog_page`. Die [aktuelle SQL-Fassung](../supabase/migrations/20261218184732_katalogsuche_kategorien.sql) klassifiziert bisher vor allem deutsche Begriffe. `search_kind` und die IDs aus [`categories.json`](../data/categories.json) bieten stabile Ziele für Suchbegriffe. [`data/synonyms/`](../data/synonyms/) liefert deutsche Begriffsgruppen zum Sichten. Diese Dateien sind im gemeinsamen Suchpfad noch nicht eingebunden. [Suchvertrag](SUCHE.md) |
| Schrift | In den geprüften Fredoka-Dateien auf iOS, Android und Web fehlen `ĞğİŞş` und `Яя`. Für türkische Überschriften muss die verwendete Schrift oder ihre Ersatzschrift diese Zeichen abdecken. Für Russisch ist die kyrillische Abdeckung separat zu prüfen. |

## Oberfläche in der ersten Welle

- **Profil → Sprache** bietet **System**, **Deutsch**, **English** und **Türkçe**. „System“ übernimmt die erste
  unterstützte Sprache der Geräteeinstellung bzw. des Browsers. Deutsch ist die Rückfallsprache. Korblo speichert
  die Wahl pro Installation oder Browser. Die Auswahl ist vor der Anmeldung erreichbar und bleibt bei An- und
  Abmeldung erhalten. Beim Wechsel bleiben geöffneter Korb, Suchbegriff, Filter und Formularinhalt erhalten.
- Sprachwahl als benannte Einzelauswahl mit vorgelesenem Auswahlzustand. VoiceOver und TalkBack melden die
  gewählte Option. Im Web aktualisiert sich `html[lang]`. Tastaturfokus bleibt an der Sprachwahl oder kehrt
  dorthin zurück. Die Sprachnamen erscheinen in ihrer jeweiligen Sprache.
- Eine gemeinsame Begriffsliste und stabile Textschlüssel für Navigation, Einführung, Suche, Angebote, Korb,
  Gruppen und Einladungen sowie Profil und Hilfe. Dazu gehören leere Zustände, Fehler, Barrierefreiheitslabels,
  Systemdialoge und Pluralformen. iPhone verwendet String Catalogs. Android und Web verwenden sprachbezogene
  Textkataloge mit denselben fachlichen Schlüsseln. Die Web-Einladungsroute und der Einstieg auf der Website
  verwenden die passende Sprache vor der Anmeldung.
- Sprache und Warenkatalog bleiben getrennt. Kategorien, Produktarten und Einheiten erhalten übersetzte Labels.
  Namen von Produkten, Marken, Händlern und selbst benannten Körben kommen aus den vorhandenen Daten.
  Währung EUR, deutsche PLZ und der Beobachtungstag in `Europe/Berlin` gelten in allen Sprachen. Das Datum steht
  am Preis als `TT.MM.JJ`. Die offiziellen Rechtstexte bleiben in der deutschen Originalfassung erreichbar.

## Gemeinsame Suche in der ersten Welle

Korblo verwaltet Aliase zentral und löst sie in `catalog_page` auf vorhandene Produktarten und Kategorie-IDs auf.
Der Katalog prüft die Aliase aller unterstützten Sprachen gemeinsam. Gleichwertige Eingaben führen zu denselben
Artikeln und Preisen. Suchvorschläge verwenden die Art-ID und eine Beschriftung in der gewählten Oberflächensprache.

| Deutsch | Englisch | Türkisch | Ziel |
|---|---|---|---|
| Wasser | water | su | Wasserarten aus dem heutigen Katalog |
| Stilles Wasser | still water | gazsız su | `water_still` |
| Katzenfutter | cat food | kedi maması | Katzenfutter und seine Unterarten |
| Schokolade | chocolate | çikolata | Schokolade und ihre Unterarten |
| Milch | milk | süt | Milch mit überprüfter Abgrenzung zu Haferdrink und Milchschokolade |

- Der erste Abgleich sucht vollständige Phrasen, dann bei Mischanfragen die längste eindeutige Phrase an
  Wortgrenzen. `Milka çikolata` verbindet Marke und Produktart. `1 l süt` verbindet Packungsgröße und Produktart.
  Dafür die vorhandenen Marken- und Mengenangaben prüfen und den Rest der Eingabe bei der Suche beibehalten.
  Mehrdeutige Wörter bleiben in der bisherigen Wortsuche. Eine exakte GTIN, Artikel-ID oder Produkt-ID hält
  ihren eigenen Trefferpfad.
- Für den Aliasabgleich Unicode und Leerzeichen vereinheitlichen. Türkische Groß- und Kleinschreibung für
  `İ/i` und `I/ı` prüfen. Tastaturvarianten wie `cikolata`, `gazsiz su` und `sut` gezielt als Aliase akzeptieren,
  sofern sie eindeutig sind. Deutsche Umlautumschriften und `ß` weiter unterstützen. Originaleingabe, Marken,
  Ziffern und Packungsmerkmale erhalten. Aliasgleichheit darf sich nur auf die Suche auswirken.
- Die bestehende Sortierung, Preisfilterung, Auswahl der Märkte und Seitennavigation fortführen. Die Geräte
  verwenden bei fehlendem Netz vorhandene lokale Daten und weisen auf die begrenzte Abdeckung hin. Ein
  gebündelter Auszug derselben Aliasliste kann eindeutige lokale Treffer unterstützen. Unbekannte Begriffe
  laufen durch die vorhandene Textsuche. Für die Aliasauflösung genügt ein gemeinsamer Katalogaufruf.

## Abnahme vor Freigabe

| Prüfung | Erwartung |
|---|---|
| Sprachwahl als Gast und mit Konto auf iPhone, Android und Web | Alle drei Sprachen erreichbar, Systemwahl und deutscher Rückfall nachvollziehbar. Wahl bleibt nach Neustart erhalten. Korb, Formulare und Suche behalten ihren Zustand. |
| Barrierefreiheit und Schrift | VoiceOver, TalkBack, Tastatur und Web-Screenreader vermitteln Auswahl und Fokus. Große Schrift, kleine Displays und lange Übersetzungen lassen die Aktionen bedienbar. `ĞğİıŞş` erscheinen auch in Überschriften korrekt. |
| Einkauf und Einladungen | Einführung, Preisvergleich, Korb, Teilen und Einladungsbeitritt sind durchgängig verständlich. Datum, EUR, PLZ, Preisbedingungen und Quellenhinweise behalten ihre Bedeutung. |
| Alias-Gleichheit | Jede Zeile der Suchtabelle in allen drei Oberflächensprachen prüfen. Der Server liefert für gleiche Filter und dieselbe Sortierung gleiche Artikel-IDs und Rangfolge. Die zweite Seite enthält weder Lücken noch Dubletten. |
| Sonderfälle | `ÇİKOLATA` und `cikolata`, `gazsız su` und `gazsiz su`, Umlaute und `ß` vergleichen. `Milka çikolata`, `1 l süt`, einen mehrdeutigen Begriff und eine exakte GTIN prüfen. Bei Mischanfragen liefern die ersten Treffer die eingegebene Marke, Sorte oder Packungsgröße. |
| Ohne Netz | Vorhandene lokale Daten und ihren begrenzten Umfang erkennen. Nach Wiederverbindung Suchbegriff und Filter für denselben Katalogabruf wiederverwenden. |

Als Ausgangspunkt dienen [`catalog_search_produktarten.test.sql`](../supabase/tests/catalog_search_produktarten.test.sql),
[`catalog_search_kategorien.test.sql`](../supabase/tests/catalog_search_kategorien.test.sql) und die gemeinsamen
[`search-cases.json`](../data/fixtures/search-cases.json). Für die Vorschläge sind
[`ProductCards.swift`](../ios/Preisfuchs/App/ProductCards.swift), [`search-kinds.ts`](../mobile/src/lib/search-kinds.ts)
und [`searchKinds.ts`](../web/src/searchKinds.ts) die vorhandenen Einstiegspunkte.

## Umsetzungspakete und Abhängigkeiten

| Paket | Umfang und Zuständigkeit | Voraussetzung |
|---|---|---|
| 1. Gemeinsame Begriffe | Zentrale legt Textschlüssel, Aliasziele und gemeinsame Beispiele vor. DE/EN/TR-Wortlaut fachlich gegenlesen. | Planfreigabe für die Umsetzung |
| 2. Sprache auswählen | iOS, Android und Web setzen lokale Auswahl, Textkataloge, Sprachwechsel und Schriftabdeckung um. | Gemeinsame Begriffe, unabhängig vom Suchpaket |
| 3. Katalog und Aliase | Zentrale ergänzt Aliasauflösung für eindeutige Phrasen und prüft die Rangfolge. | Gemeinsame Aliasziele, unabhängig von der Sprachwahl |
| 4. Mischanfragen | Zentrale verbindet aufgelöste Art mit bekannten Marken- und Mengenangaben. | Aliasauflösung aus Paket 3 |
| 5. Vorschläge und Abnahme | Plattform-Teams verbinden Art-IDs mit übersetzten Vorschlägen. Zentrale gleicht die Abläufe über alle drei Plattformen ab. | Pakete 2 bis 4 |
| 6. Zweite Welle | Italienisch, Spanisch und Russisch ergänzen. Akzente, kyrillische Eingaben einschließlich `ё/е`, Schriften und russische Pluralformen eigens prüfen. | Abnahme von DE/EN/TR |
