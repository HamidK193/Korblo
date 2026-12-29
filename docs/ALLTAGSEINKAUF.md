# Alltagseinkauf in Korblo

Korblo soll einen vollständigen Einkaufskorb abdecken. Der erste Ausbau umfasst Verbrauchsartikel für Haushalt, Körperpflege und Baby. Danach folgen Haushaltswaren, bei denen sich ähnliche Bezeichnungen auf ganz unterschiedliche Produkte beziehen können.

## Befund am 29. Dezember 2026

Bei der ersten öffentlichen Stichprobe führten 35 von 58 gängigen Begriffen zu keinem
Katalogartikel. Toilettenpapier und Küchenrollen waren nur als allgemeine Produkttypen für
Listen vorhanden. Tempo-Taschentücher waren als Artikel erfasst und fielen durch den Preisfilter.
Nach dem offenen Packungsextrakt fand dieselbe Stichprobe zu 56 von 58 Begriffen mindestens
einen Katalogtreffer. Geschirrtücher und Hundekotbeutel wurden anschließend mit einzeln belegten
Packungen von Profissimo und Dein Bestes ergänzt. Bei der abschließenden öffentlichen Prüfung
hatten alle 58 Begriffe einen Katalogtreffer. Für 45 Begriffe gab es noch keine gültige Preisbeobachtung.

Die GTIN 26042558 steht als „Happy End Toilettenpapier“ mit der Packungsangabe 12 × 40 g unter Pudding und Desserts. Die GTIN 26018164 steht als „Mucci Taschentücher“ mit 6 × 71 g unter Eis. Die Haushaltssuche lässt beide aus. Die widersprüchlichen Stammdaten brauchen einen Barcode- und Packungsbeleg, bevor jemand Namen, Einheit oder Kategorie ändert.

## Stammdaten und Suche

- [Kuratierter offener Packungsextrakt](../data/alltag_katalog_seed.json) mit 98 deutschen GTIN in
  55 Warengruppen. Enthalten sind etwa Papierwaren, Haushalt, Küche, Pflege, Baby, Haustiere und
  Lutscher. Pro Artikel stehen Quelle und Original-Mengenangabe bei den Daten. Die Daten stammen aus
  Open Products Facts, Open Beauty Facts, Open Pet Food Facts und Open Food Facts unter ODbL 1.0.
- [Redaktionelle Einzelartikel](../data/redaktionelle_katalogartikel.json) mit genau belegtem Barcode
  und Packung. Der deutsche Pokémon-Booster KP01 hat eine Edition, eine Sprachangabe und
  zehn Sammelkarten. Die Produktbelege in den Daten dienen der Zuordnung der Artikelidentität.
- `catalog_page` erkennt ganze Warengruppenbegriffe auf Deutsch, Englisch und Türkisch. Klopapier
  funktioniert beispielsweise auch als `toilet paper` oder `tuvalet kağıdı`. Die gemeinsame Suche
  unterscheidet Papierrollen, textile Handtücher und Geschirrtücher. Ein Barcode findet genau seine
  Packung. Artikel mit einer gültigen Beobachtung stehen bei einer Wortsuche oben.
- Die Web-Suche und der Artikelkatalog zeigen auch verifizierte Produkte ohne Preis. Hinzufügen
  speichert dieselbe Artikel-ID in persönlichen und gemeinsamen Körben. Die Zeile trägt den fehlenden
  Preis, und die Teilsumme zählt nur bepreiste Artikel. Gewählte Markt- und Angebotsfilter
  setzen Preisbeobachtungen voraus. Für passende leere Suchen bleibt die allgemeine, browserlokale
  Liste mit bekannten Basics verfügbar.
- Der App-Kandidat lädt passende Katalogartikel nach, wenn die erste Preissuche leer bleibt.
  Bei Preistreffern öffnet eine sichtbare Aktion den gesamten Katalog. Kauf und Preisalarm bleiben
  vom Zustand der jeweiligen App und den verfügbaren Preisdaten abhängig.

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
