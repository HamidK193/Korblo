# Alltagseinkauf in Korblo

Korblo soll einen vollständigen Einkaufskorb abdecken. Der erste Ausbau umfasst Verbrauchsartikel für Haushalt, Körperpflege und Baby. Danach folgen Haushaltswaren, bei denen sich ähnliche Bezeichnungen auf ganz unterschiedliche Produkte beziehen können.

## Befund am 29. Dezember 2026

Im öffentlichen Katalog lieferten Toilettenpapier, Klopapier, Taschentücher, Küchenrolle, Waschmittel, Handtücher, Müllbeutel und Windeln mit Preisfilter keine Treffer. Die Typen Toilettenpapier, Küchenrolle, Vollwaschmittel und Spülmaschinentabs waren hinterlegt. In der Basics-Übersicht fehlten deren Angebote. Ein Tempo-Artikel mit 30 Stück war ohne Preisfilter auffindbar.

Die GTIN 26042558 steht als „Happy End Toilettenpapier“ mit der Packungsangabe 12 × 40 g unter Pudding und Desserts. Die GTIN 26018164 steht als „Mucci Taschentücher“ mit 6 × 71 g unter Eis. Die Haushaltssuche lässt beide aus. Die widersprüchlichen Stammdaten brauchen einen Barcode- und Packungsbeleg, bevor jemand Namen, Einheit oder Kategorie ändert.

## Gemeinsame Suche

Die Migration `20261229205559_katalogsuche_alltagsartikel.sql` ordnet eindeutige ganze Suchbegriffe in Deutsch, Englisch und Türkisch denselben 15 Warengruppen zu. Sie greift auf vorhandene verifizierte Produkte zu. `catalog_page` behält Rückgabefelder, Filter und Cursor bei. Die gezielte Warensuche bleibt in der Kategorie des Artikels. Handtücher, Papierrolle, Handspülmittel und Spülmaschinentabs bleiben getrennt. Das Scannen einer GTIN bleibt exakt.

So können Web, Android und iPhone die Treffer für konkrete Suchwörter anzeigen:

1. Zuerst weiterhin nach Artikeln mit Preis suchen. Angebote und Kategorien behalten den jeweiligen Preisfilter.
2. Wenn eine gezielte Haushaltssuche ohne bepreisten Treffer endet, über `catalog_household_items(term)` feststellen, ob es einen eindeutigen Vorschlag gibt. Für belegte Katalogartikel dieser Warengruppe kann dieselbe Abfrage von `catalog_page` nachgelagert mit `only_priced = false` erfolgen. Vorhandene Kategorie- und Marktfilter bleiben verbindlich.
3. Ohne passendes Angebot den neutralen Artikelnamen getrennt als Listenvorschlag anbieten, zum Beispiel „Toilettenpapier zum Korb“. Solche Einträge im persönlichen und gemeinsamen Korb mit dem gespeicherten Namen und „Noch kein Preis“ zeigen. Sie zählen als fehlende Preisabdeckung in der Einkaufssumme. Dafür brauchen alle drei Clients und die Korb-Synchronisation die passende Darstellung und Geräteprüfung.

Die Suche nach Waschmittel findet auch „Spee Color Gel“. Der Hersteller belegt die Produktart. Der bestehende öffentliche Preisdatensatz und die Packungsangabe bleiben erhalten. [Spee-Produktbeschreibung](https://www.allyoucare-byhenkel.com/de/de/marken/wasch-und-reinigungsmittel/spee/produkte/color/color-gel.html)

Der Vorschlag enthält eine feste ID, drei Anzeigenamen und die Kategorie. Kuratierte Begriffe erfassen auch orthografische Varianten wie „Klopapier“, „toilet paper“ und „tuvalet kağıdı“. Handelsnamen und Packungsangaben bleiben im Katalog in der Originalform.

Bei einem Vorschlag mit `basic_type` können die Clients den vorhandenen Produkttyp für den Korb verwenden. Die Typen `toilet_paper_10` und `kitchen_towels_4` stehen in `products` und `product_types`. Die 10 beziehungsweise 4 Rollen sind deren Vergleichsmengen. Im Katalog gibt es zu diesen IDs derzeit keine verifizierte Artikelzeile. Die Korb-Synchronisation speichert Typen bereits als Textschlüssel. Die Website kann solche IDs über `products` nachladen. Android braucht eine Metadatenauflösung für Typ-IDs zusätzlich zur UUID- und GTIN-Auflösung. iOS braucht eine Typauflösung unabhängig von `public_basic_summary`, denn die Zusammenfassung setzt ein Angebot voraus.

Die Web-App bietet Gästen bei einer passenden leeren Preissuche „Zum Korb ohne Preis“. Die Zeile
zeigt den Typ und seine Vergleichsmenge. Sie bleibt im Browser und ist als lokal gekennzeichnet.
Beim Anmelden und beim Erstellen einer Kopie geht die lokale Zeile nicht an andere Geräte. Sobald
die App-Testversionen die Typ-Auflösung unterstützen, kann der Übergang zum gemeinsamen Korb geprüft werden.

Weitere redaktionelle Vorschläge ohne Produkttyp brauchen eine einheitliche Darstellung als freie Listeneinträge, einschließlich des Namens beim Kontoabgleich und auf allen Plattformen. Bis dahin können die Clients vorhandene Katalogartikel und passende vorhandene Typen ergänzen.

## Reihenfolge bei Sortiment und Preisen

| Etappe | Sortiment | Woran wir die Abdeckung prüfen |
| --- | --- | --- |
| 1 | Toilettenpapier, Taschentücher, Küchenrolle, Müllbeutel, Putztücher, Reiniger, Handspülmittel, Spülmaschinentabs, Waschmittel, Zahnpasta, Duschgel, Shampoo, Binden und Windeln | Pro Warengruppe mindestens ein belegter Katalogartikel und ein Suchtest auf DE, EN und TR. Fehlende Preise sichtbar halten. |
| 2 | Größen und Ausführungen ergänzen. Beispiele sind Windelgröße, Müllbeutelvolumen, Waschladungen, Blattzahl und Papierlagen. Wattepads, Seife, Deo und WC-Reiniger ergänzen. | Packungen und Preise nur bei belegter Menge und passender Ausführung vergleichen. |
| 3 | Hand- und Badetücher, Schwämme, Gefrierbeutel, Folie und Backpapier, Vorratsboxen und einfache Küchenutensilien | Papier und Textil trennen, Material und Abmessungen festhalten, Küchenbedarf nach Verwendungszweck gliedern. |

## Drogeriemärkte im echten Vergleich

dm, ROSSMANN, Müller und Budni sind im Händlerschema vorhanden. Die öffentliche Sicht enthielt am 29. Dezember 35 aktuelle Preisbeobachtungen mit der Händler-ID dm, 11 mit ROSSMANN, eine mit Müller und keine mit Budni. Die Zahlen zählen Beobachtungen und umfassen auch andere Warengruppen. In den Apps sind sie bisher außerhalb der Standardketten für den Preisvergleich eingerichtet. Der Ausbau beginnt mit dm, ROSSMANN und Müller. Für den gewählten Standort werden nur belegte Filialpreise oder eindeutig regional beziehungsweise bundesweit gültige Angebote übernommen. Ein namengleicher Onlinepreis erhält nur bei einer später ausdrücklich vorgesehenen Online-Ansicht einen eigenen Platz.

- **Daten** über Händlerfeed mit geklärten Nutzungsrechten oder geeignete öffentliche Preisbeobachtungen und belegte Bons. Offene Stammdaten liefern Produktidentität. Für den Preis brauchen wir zusätzlich Datum, Einheit, Menge, Region oder Filiale.
- **Marktfilter** mit eigener Gruppe „Drogerien“ neben Supermärkten und Discountern. Web, iPhone und Android verwenden dieselben Händler-IDs und dieselben Standortregeln.
- **Abnahme** mit zwei Standorten und einem Korb aus Lebensmitteln, Toilettenpapier und Zahnpasta. Abdeckung je Laden und erlaubte Angebote prüfen. Für eine ersichtliche Teilabdeckung wird die Teilsumme ausgewiesen. Für Rollen, Blätter oder Waschgänge brauchen Vergleiche einen belegten gemeinsamen Bezug.
- **Messung** je Warengruppe und Händler mit Anzahl geprüfter Artikel, Anzahl sichtbarer aktueller Preisbeobachtungen, Bildabdeckung und erfolgreichem Hinzufügen zum Korb. Erst nach dieser Prüfung zählen Händler in der Empfehlung mit.
