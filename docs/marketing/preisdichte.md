# Preisdichte je Postleitzahl-Gebiet

Stand: 13.12.2026 07:54 UTC. Öffentliche Preisbeobachtungen der letzten 14 Tage, je
zweistelligem PLZ-Gebiet. Erzeugt mit `backend/jobs/price_density_report.py` (Workflow
„Price density report“); nur Summen, keine personenbezogenen Daten. Preise sind Beobachtungen, keine
garantierten Marktpreise.

„Mit Filiale“: Preis an einer bestimmten Filiale im Gebiet. „Kettenweit“: Preis ohne Filiale (vor allem
Prospektangebote), der in den Apps an jeder Filiale der Kette gilt; er zählt in jedem Gebiet, in dem die
Kette Filialen hat (Filialen aus unserer Datenbank). „Basics gesamt“ ist die Zahl, die Nutzer im Gebiet sehen.

## Zusammenfassung

- 170 Preise mit Filiale in 12 von 95 Gebieten; dazu 629 kettenweite Preise von 6 Ketten mit 24 von 70 Basics; 7 Preise ohne zuordenbares Gebiet (Orte ohne Postleitzahl, Läden ohne Kette).
- Basics mit frischem Preis irgendwo in Deutschland: 30 von 70.
- Fast leer (weniger als 10 Basics gesamt): 0 von 95 Gebieten, davon 0 ganz ohne Preis.
- Die zehn besten Gebiete (nach Basics gesamt, dann Preisen):

  1. **33xxx**: 25 von 70 Basics, 78 Preise mit Filiale + 629 kettenweit, 8 Ketten
  2. **15xxx**: 25 von 70 Basics, 61 Preise mit Filiale + 629 kettenweit, 7 Ketten
  3. **45xxx**: 25 von 70 Basics, 3 Preise mit Filiale + 629 kettenweit, 6 Ketten
  4. **10xxx**: 24 von 70 Basics, 2 Preise mit Filiale + 629 kettenweit, 6 Ketten
  5. **23xxx**: 24 von 70 Basics, 2 Preise mit Filiale + 629 kettenweit, 6 Ketten
  6. **13xxx**: 24 von 70 Basics, 1 Preis mit Filiale + 629 kettenweit, 7 Ketten
  7. **01xxx**: 24 von 70 Basics, 0 Preise mit Filiale + 629 kettenweit, 6 Ketten
  8. **02xxx**: 24 von 70 Basics, 0 Preise mit Filiale + 629 kettenweit, 6 Ketten
  9. **03xxx**: 24 von 70 Basics, 0 Preise mit Filiale + 629 kettenweit, 6 Ketten
  10. **04xxx**: 24 von 70 Basics, 0 Preise mit Filiale + 629 kettenweit, 6 Ketten

Basics ohne frischen Preis (40): Blütenhonig (je 500 g), Brokkoli (je 500 g), Cornflakes (je 500 g), Erdbeerkonfitüre (je 450 g), Feuchttücher (je 80 Stück), Fischstäbchen (je 450 g), Frischkäse natur (je 200 g), Früchtemüsli (je 500 g), Gehackte Tomaten · 400 g, Gouda in Scheiben (je 400 g), Haferflocken · 500 g, Handspülmittel (je 500 ml), Hunde-Trockenfutter (je kg), Hähnchenbrustfilet (je 400 g), Katzenstreu (je 10 l), Kopfsalat · Stück, Küchenrollen (je 4 Rollen), Linsen (trocken) · 500 g, Margarine · 500 g, Mayonnaise (je 500 ml), Milch 1,5 % · 1 l, Mineralwasser mit Kohlensäure · 1,5 l, Mineralwasser still · 1,5 l, Möhren (je kg), Orangensaft · 1 l, Paprika (je 500 g), Pommes frites (je 750 g), Salatgurke · Stück, Schlagsahne · 200 g, Sonnenblumenöl · 1 l, Spülmaschinentabs (je 40 Stück), Studentenfutter (je 200 g), Tiefkühlpizza Salami, Toilettenpapier (je 10 Rollen), Vollkornbrot (je 500 g), Vollwaschmittel (je 20 Waschgänge), Weizenmehl Type 405 · 1 kg, Wiener Würstchen (je 400 g), Zahnpasta (je 75 ml), Äpfel (je kg).

## Alle Gebiete

Sortiert nach Basics gesamt. „Basics“: wie viele der 70 Basics-Typen dort einen Preis aus den
letzten 14 Tagen haben. „Filialen“: Filialen der Standardketten im Gebiet (aus OpenStreetMap).

| PLZ-Gebiet | Preise mit Filiale | Preise kettenweit | Ketten mit Preis | Basics mit Filiale | Basics gesamt | Filialen |
|---|---:|---:|---:|---:|---:|---:|
| 33xxx | 78 | 629 | 8 | 2 | 25 | 315 |
| 15xxx | 61 | 629 | 7 | 2 | 25 | 292 |
| 45xxx | 3 | 629 | 6 | 1 | 25 | 522 |
| 10xxx | 2 | 629 | 6 | 0 | 24 | 454 |
| 23xxx | 2 | 629 | 6 | 0 | 24 | 355 |
| 13xxx | 1 | 629 | 7 | 0 | 24 | 351 |
| 01xxx | 0 | 629 | 6 | 0 | 24 | 508 |
| 02xxx | 0 | 629 | 6 | 0 | 24 | 164 |
| 03xxx | 0 | 629 | 6 | 0 | 24 | 124 |
| 04xxx | 0 | 629 | 6 | 0 | 24 | 480 |
| 06xxx | 0 | 629 | 6 | 0 | 24 | 555 |
| 07xxx | 0 | 629 | 6 | 0 | 24 | 209 |
| 08xxx | 0 | 629 | 6 | 0 | 24 | 247 |
| 09xxx | 0 | 629 | 6 | 0 | 24 | 332 |
| 12xxx | 0 | 629 | 6 | 0 | 24 | 470 |
| 14xxx | 0 | 629 | 6 | 0 | 24 | 403 |
| 16xxx | 0 | 629 | 6 | 0 | 24 | 284 |
| 17xxx | 0 | 629 | 6 | 0 | 24 | 304 |
| 18xxx | 0 | 629 | 6 | 0 | 24 | 332 |
| 19xxx | 0 | 629 | 6 | 0 | 24 | 199 |
| 20xxx | 0 | 629 | 6 | 0 | 24 | 129 |
| 21xxx | 0 | 629 | 6 | 0 | 24 | 478 |
| 22xxx | 0 | 629 | 6 | 0 | 24 | 574 |
| 24xxx | 0 | 629 | 6 | 0 | 24 | 481 |
| 25xxx | 0 | 629 | 6 | 0 | 24 | 340 |
| 26xxx | 0 | 629 | 6 | 0 | 24 | 447 |
| 27xxx | 0 | 629 | 6 | 0 | 24 | 333 |
| 28xxx | 0 | 629 | 6 | 0 | 24 | 267 |
| 29xxx | 0 | 629 | 6 | 0 | 24 | 239 |
| 30xxx | 0 | 629 | 6 | 0 | 24 | 365 |
| 31xxx | 0 | 629 | 6 | 0 | 24 | 424 |
| 32xxx | 0 | 629 | 6 | 0 | 24 | 285 |
| 34xxx | 0 | 629 | 6 | 0 | 24 | 329 |
| 35xxx | 0 | 629 | 6 | 0 | 24 | 358 |
| 36xxx | 0 | 629 | 6 | 0 | 24 | 236 |
| 37xxx | 0 | 629 | 6 | 0 | 24 | 308 |
| 38xxx | 0 | 629 | 6 | 0 | 24 | 491 |
| 39xxx | 0 | 629 | 6 | 0 | 24 | 363 |
| 40xxx | 0 | 629 | 6 | 0 | 24 | 331 |
| 42xxx | 0 | 629 | 6 | 0 | 24 | 273 |
| 44xxx | 0 | 629 | 6 | 0 | 24 | 428 |
| 46xxx | 0 | 629 | 6 | 0 | 24 | 312 |
| 48xxx | 0 | 629 | 6 | 0 | 24 | 396 |
| 49xxx | 0 | 629 | 6 | 0 | 24 | 444 |
| 51xxx | 0 | 629 | 6 | 0 | 24 | 333 |
| 57xxx | 0 | 629 | 6 | 0 | 24 | 215 |
| 58xxx | 0 | 629 | 6 | 0 | 24 | 316 |
| 59xxx | 0 | 629 | 6 | 0 | 24 | 398 |
| 98xxx | 0 | 629 | 6 | 0 | 24 | 132 |
| 99xxx | 0 | 629 | 6 | 0 | 24 | 400 |
| 81xxx | 9 | 539 | 6 | 2 | 23 | 289 |
| 64xxx | 3 | 539 | 5 | 1 | 23 | 300 |
| 72xxx | 1 | 539 | 5 | 1 | 23 | 375 |
| 78xxx | 5 | 539 | 5 | 0 | 22 | 309 |
| 80xxx | 3 | 539 | 6 | 0 | 22 | 265 |
| 73xxx | 2 | 539 | 5 | 0 | 22 | 355 |
| 41xxx | 0 | 539 | 5 | 0 | 22 | 338 |
| 47xxx | 0 | 539 | 5 | 0 | 22 | 452 |
| 50xxx | 0 | 539 | 5 | 0 | 22 | 402 |
| 52xxx | 0 | 539 | 5 | 0 | 22 | 364 |
| 53xxx | 0 | 539 | 5 | 0 | 22 | 477 |
| 54xxx | 0 | 539 | 5 | 0 | 22 | 173 |
| 55xxx | 0 | 539 | 5 | 0 | 22 | 308 |
| 56xxx | 0 | 539 | 5 | 0 | 22 | 330 |
| 60xxx | 0 | 539 | 5 | 0 | 22 | 238 |
| 61xxx | 0 | 539 | 5 | 0 | 22 | 173 |
| 63xxx | 0 | 539 | 5 | 0 | 22 | 499 |
| 65xxx | 0 | 539 | 5 | 0 | 22 | 409 |
| 66xxx | 0 | 539 | 5 | 0 | 22 | 446 |
| 67xxx | 0 | 539 | 5 | 0 | 22 | 349 |
| 68xxx | 0 | 539 | 5 | 0 | 22 | 226 |
| 69xxx | 0 | 539 | 5 | 0 | 22 | 182 |
| 70xxx | 0 | 539 | 5 | 0 | 22 | 247 |
| 71xxx | 0 | 539 | 5 | 0 | 22 | 313 |
| 74xxx | 0 | 539 | 5 | 0 | 22 | 381 |
| 75xxx | 0 | 539 | 5 | 0 | 22 | 173 |
| 76xxx | 0 | 539 | 5 | 0 | 22 | 418 |
| 77xxx | 0 | 539 | 5 | 0 | 22 | 201 |
| 79xxx | 0 | 539 | 5 | 0 | 22 | 426 |
| 82xxx | 0 | 539 | 5 | 0 | 22 | 301 |
| 83xxx | 0 | 539 | 5 | 0 | 22 | 351 |
| 84xxx | 0 | 539 | 5 | 0 | 22 | 323 |
| 85xxx | 0 | 539 | 5 | 0 | 22 | 483 |
| 86xxx | 0 | 539 | 5 | 0 | 22 | 490 |
| 87xxx | 0 | 539 | 5 | 0 | 22 | 183 |
| 88xxx | 0 | 539 | 5 | 0 | 22 | 321 |
| 89xxx | 0 | 539 | 5 | 0 | 22 | 309 |
| 90xxx | 0 | 539 | 5 | 0 | 22 | 347 |
| 91xxx | 0 | 539 | 5 | 0 | 22 | 409 |
| 92xxx | 0 | 539 | 5 | 0 | 22 | 239 |
| 93xxx | 0 | 539 | 5 | 0 | 22 | 272 |
| 94xxx | 0 | 539 | 5 | 0 | 22 | 350 |
| 95xxx | 0 | 539 | 5 | 0 | 22 | 222 |
| 96xxx | 0 | 539 | 5 | 0 | 22 | 256 |
| 97xxx | 0 | 539 | 5 | 0 | 22 | 446 |

## Kettenweite Preise je Kette

| Kette | Preise | Basics |
|---|---:|---:|
| lidl | 191 | 12 |
| rewe | 158 | 8 |
| edeka | 96 | 10 |
| aldi_nord | 90 | 5 |
| kaufland | 87 | 12 |
| netto_md | 7 | 2 |
