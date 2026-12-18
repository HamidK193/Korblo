# Plan: Liste, Marktvergleich und Einkaufsmodus einfacher machen

Stand 08.12.2026. Freigegeben vom Betreiber am 08.12.2026 (Tipp ab 1,50 €, Marktwahl je Liste gespeichert). Gilt für die Android-App (`mobile/`), die iPhone-App (`ios/`) und die
Liste auf der Website (`web/`).

## Einkaufswahl im Korb (18.12.2026)

In der Ergebnis-Karte wählt man **„Ein Laden“** oder **„Günstigster Preis je Artikel“**. Die Auswahl gilt für
den aktuellen Korb. „Einkaufen“ öffnet den gewählten Plan. In der Liste stehen die zugeordneten Läden bei den
Artikeln. Im Einkaufsmodus stehen die Artikel nach Laden gruppiert, mit einem eigenen Abschnitt für Artikel
ohne Preis in der Aufteilung.

- **Ein Laden:** Der günstigste Laden mit Preisbeobachtungen für alle Artikel gewinnt. Gibt es keinen,
  zeigt Korblo den Laden mit den meisten bepreisten Artikeln. Die Karte nennt „Kein Laden mit Preisen für
  alle Artikel“ und kennzeichnet die Summe als Teilsumme.
- **Günstigster Preis je Artikel:** Pro Artikel zählt der günstigste bekannte Preis unter den ausgewählten
  Läden im Umkreis. Die Karte zeigt die beteiligten Läden und die geschätzte Summe für die gewählten Mengen.
  Gleich teure Angebote folgen der Kettenreihenfolge. Fehlende Preise bleiben offen.
- **Automatisch:** Wenn ein Laden alles abdeckt, bleibt der günstigste vollständige Einzelladen die
  Vorauswahl. Wenn die Kombination mehr Artikel mit Preis abdeckt, wird diese gezeigt.
- Die direkte Wahl je Artikel nutzt alle Läden mit passenden Beobachtungen. Die bisherigen Vorschläge
  für eine auf zwei oder drei Läden begrenzte Aufteilung liegen weiterhin im Marktvergleich.

Bei 13,99 € für Weißbier bei Kaufland, 1,89 € für Äpfel bei Rewe und 1,49 € für Schokobrötchen bei Netto zeigt
die Kombination ca. 17,37 € für drei Artikel. Bei „Ein Laden“ zeigt Netto eine Teilsumme von 1,49 € für einen
von drei Artikeln. Die gemeinsamen Rechenfälle prüfen zusätzlich Mengen, Gleichstand, Umkreis und Preis­lücken.

## Ziel in einem Satz

Du öffnest deine Liste und siehst sofort: **„Am günstigsten bei Lidl, ca. 6,74 €“**. Mit einem
Knopf gehst du einkaufen. In der Liste und im Einkaufsmodus stehen dieselben Preise und dieselbe Summe.

## Was heute schiefläuft (aus den Screenshots vom 08.12.2026)

| Problem | Folge für die Nutzerin oder den Nutzer |
| --- | --- |
| Umschalter „Ein Markt / Zwei Märkte“ ganz oben | Man muss erst verstehen, was „aufteilen“ heißt, bevor man überhaupt etwas sieht. |
| Rangliste, eine grüne Karte „Rewe + Lidl: 7,24 €, 1,20 € gespart, zwei Wege“, ein Hinweistext und zwei große Knöpfe | Vier Antworten auf dieselbe Frage. Unklar, welche gilt. |
| Die Rangliste sortiert nach „Anzahl Preise“ und erst dann nach Summe | Ein günstigerer Markt steht unten, weil ihm ein Preis fehlt. Die Reihenfolge wirkt falsch. |
| Kopf „6 Artikel · 02.10.26“, aber nur 4 Zeilen | Er zählt Packungen statt Zeilen, und das Datum wirkt wie ein Fehler. |
| Liste: Lidl 8,44 €, Butter 1,49 € (Demo). Einkaufsmodus: ca. 6,74 €, Butter 0,99 € | Zwei Summen für denselben Einkauf. Das zerstört das Vertrauen. |
| „Spaghetti“ wird zu „Barilla Maccheroni N°44“ | Der falsche Artikel steht auf der Liste. |
| „Demo“-Schild an jeder Zeile, lange graue Zeile darunter („bei Lidl: … · 2 × 0,99 €“) | Zu viel Text, wichtige Infos gehen unter. |
| Menge ändern und „Preise ansehen“ erscheinen nur bei einer aufgeklappten Zeile | Man findet es nicht. |
| „Einkaufsmodus starten · Lidl“ und „Details & Route ansehen“ untereinander | Zwei gleich laute Knöpfe, unklar, welcher der richtige ist. |
| Die Tab-Leiste verdeckt unten den Inhalt | Der Hinweistext und der letzte Knopf sind abgeschnitten. |

## Grundregeln für die neue Liste

1. **Eine Antwort.** Oben steht das Ergebnis der gewählten Einkaufsart mit Läden und Summe.
2. **Ehrlich vergleichen.** Märkte, die alle Artikel haben, stehen vorne, sortiert nach Summe.
   Märkte mit Lücken stehen in einem eigenen Abschnitt, mit dem Hinweis „3 von 4 – Butter fehlt“.
   Eine unvollständige Summe steht nie neben einer vollständigen, als wäre sie vergleichbar.
3. **Ein Rechenweg.** Liste, Vergleich, Einkaufsmodus, „Einkauf fertig“ und die Karte auf der
   Startseite lesen alle aus demselben **Einkaufsplan**. Dieselben Preise, dieselbe Summe, überall.
4. **Der richtige Artikel.** Standardartikel heißen so wie ihr Produkttyp („Nudeln Hartweizen · 500 g“),
   darunter steht das konkrete Angebot im Markt („Barilla Maccheroni N°44“). Liste und Angebot widersprechen sich nicht mehr.
5. **Weniger Text pro Zeile.** Eine Zeile zeigt: Menge × Artikel, darunter den Artikel im Markt,
   rechts den Preis und klein unten rechts das Datum (`03.12.26`, AGENTS.md). Das „Demo“-Schild
   gibt es nicht mehr pro Zeile, sondern nur noch einmal als Hinweis unter der Liste.
6. **Ein Hauptknopf.** „Einkaufen bei Lidl“ steht in der Antwort-Karte oben, also ohne Scrollen
   sichtbar und nie unter der Tab-Leiste. „Alle Märkte vergleichen“ ist ein leiser Link, die Route steht im Vergleich.

## Die neuen Seiten

### 1. Liste (Tab „Liste“)

```
Meine Liste ▾                         ♡  ⇪
4 Artikel

┌──────────────────────────────────────────┐   Butter-Karte
│ Am günstigsten                            │
│ [Lidl]  Lidl · 1,2 km          ca. 6,74 € │
│ Alle 4 Artikel · Rewe wäre 0,80 € teurer  │
│ [      Einkaufen bei Lidl      ]          │
│ Alle Märkte vergleichen ›                 │
└──────────────────────────────────────────┘
  Tipp: Rewe + Lidl sparen 1,20 € mehr ›       (nur wenn es sich lohnt)

○ [Bild] 2 × Spaghetti 500 g          1,98 €
         Lidl: Combino Spaghetti     03.12.26
○ [Bild] 1 × Butter 250 g             0,99 €
         Lidl: Milbona Butter        05.12.26
○ [Bild] 1 × Bananen 1 kg                –
         Bei Lidl kein Preis · Rewe 1,29 €
  + Artikel hinzufügen

  Einige Preise sind Beispielpreise. Preise sind Beobachtungen, im Markt kann es abweichen.

(„Einkaufen bei Lidl“ steht als roter Knopf in der Antwort-Karte.)
```

- **Kopf:** „4 Artikel“ zählt Zeilen, nicht Packungen. Kein Datum im Kopf, das Datum steht am Preis.
- **Antwort-Karte:** Markt, Entfernung, Summe. Darunter in einfachen Worten, wie sicher das ist:
  „Alle 4 Artikel“ oder „3 von 4 – für Bananen fehlt ein Preis“. Dazu ein Satz zum nächsten Markt
  („Rewe wäre 0,80 € teurer“), damit man den Abstand einschätzen kann.
- **Tipp „Zwei Märkte“:** eine leise Zeile, nur wenn zwei Märkte mindestens **1,50 €** sparen.
  Mit **Korblo Plus** nennt der Tipp drei Märkte
  („Tipp: Lidl + Rewe + Edeka sparen 3,60 € mehr“), wenn sich drei lohnen (Regel 6a), sonst zwei wie bisher.
  Für die Vorschläge gelten die Regeln im Marktvergleich.
- **Zeilen:** Kreis zum Abhaken, Bild, „2 × Spaghetti 500 g“, darunter „Lidl: Combino Spaghetti“,
  rechts die Summe der Zeile. Fehlt ein Preis: „Bei Lidl kein Preis · Rewe 1,29 €“ in Warnfarbe.
- **Tippen auf eine Zeile** öffnet für jede Zeile dasselbe kleine Blatt von unten: Menge − / +,
  „Preise in allen Märkten“, „Entfernen“.
- **Liste leeren, Liste teilen, Favoriten** wandern ins „⋯“-Menü oben rechts (Teilen bleibt als Symbol).
- Unten genug Abstand, damit die Tab-Leiste nichts verdeckt.

### 2. Märkte vergleichen (Blatt von unten, über „Alle Märkte vergleichen ›“)

```
Wo ist deine Liste am günstigsten?

Alle Artikel da
 ● [Lidl]   Lidl · 1,2 km        6,74 €  ✓ gewählt
 ○ [Rewe]   Rewe · 0,8 km        7,54 €
 ○ [Edeka]  Edeka · 2,0 km       8,10 €

Nicht alles da
 ○ [Aldi]   Aldi · 1,5 km   ohne Butter: 5,20 €
            3 von 4 Artikeln

Auf zwei Märkte aufteilen
 ○ Lidl + Rewe                   5,54 €
   1,20 € günstiger, dafür zwei Wege

Auf drei Märkte aufteilen                      (nur mit Plus)
 ○ Lidl + Rewe + Edeka           3,94 €
   1,60 € günstiger als zwei Märkte, dafür drei Wege

Mit Plus: auf drei Märkte aufteilen, 1,60 € günstiger ›   (ohne Plus, statt des Abschnitts darüber)

[ Route zu Lidl ]
```

- Wer einen Markt antippt, **wählt** ihn. Die Liste zeigt danach dessen Preise, der Knopf heißt
  „Einkaufen bei Rewe“. Die Wahl gilt für diese Liste und wird gespeichert.
- „Automatisch (günstigster)“ ist der Standard. Wer selbst wählt, sieht in der Liste klein
  „Von dir gewählt · zurück zu günstigster“.
- „Auf zwei Märkte aufteilen“ erscheint nur, wenn es eine Aufteilung gibt, die alles abdeckt.
  Gewählt, zeigt die Liste neben jedem Artikel den Markt, und der Knopf heißt „Einkaufen in 2 Märkten“.
- **„Auf drei Märkte aufteilen“ (nur mit Plus,** `docs/MONETARISIERUNG.md`: kostenlos zwei Märkte, Plus drei)
  erscheint nur, wenn sich drei Märkte nach Regel 6a lohnen, und lässt sich wählen wie zwei Märkte. Gewählt,
  heißt die Überschrift „Auf drei Märkte aufgeteilt“, die Liste zeigt neben jedem Artikel den Markt, und der
  Knopf heißt „Einkaufen in 3 Märkten“. Endet Plus oder lohnen sich drei Märkte nicht mehr, rechnet der Plan
  wieder automatisch (die Wahl bleibt gespeichert und gilt wieder, sobald beides zutrifft).
- **Ohne Plus** steht statt des Abschnitts eine leise Zeile: „Mit Plus: auf drei Märkte aufteilen, 1,60 € günstiger“
  (Ersparnis gegenüber der besten Lösung mit weniger Märkten; hat erst die Dreier-Aufteilung alle Artikel:
  „…, dann hat jeder Artikel einen Preis“). Sie führt zur Plus-Seite. Sonst ändert sich ohne Plus nichts.
- Das Blatt ersetzt `app/marktvergleich.tsx` und den Umschalter in der Liste.

### 3. Einkaufsmodus

```
Einkaufen bei Lidl                    ✕
0 von 4 · ca. 6,74 €
▓▓▓▓░░░░░░░░░░░░░░

KÜHLREGAL
○ 1 × Butter 250 g                0,99 €
  Milbona Butter
VORRAT
○ 2 × Spaghetti 500 g             1,98 €
  Combino Spaghetti
…
[       Einkauf abschließen · 2 erledigt       ]
```

- Er zeigt **denselben Plan** wie die Liste, also dieselbe Summe (6,74 € hier wie dort).
- Große Zeilen, ein Tipp hakt ab, nach Kategorie gruppiert, der Bildschirm bleibt an.
- Ist der Plan aufgeteilt, stehen die Artikel nach Laden getrennt: „Zuerst Lidl · 3 Artikel · ca. 4,76 €“,
  darunter nach Gang, dann „Dann Rewe“. Der Laden mit mehr Artikeln kommt zuerst. Bei drei Märkten (Plus)
  heißt der letzte Laden „Zuletzt Edeka“.
- Kein „Demo“-Schild pro Zeile. Einen Hinweis gibt es nur einmal unten.

### 4. Einkauf fertig

Bleibt, wie es ist, rechnet aber mit dem Plan: Summe und Ersparnis stimmen mit dem Einkaufsmodus überein.

## Was wegfällt

- der Umschalter „Ein Markt / Zwei Märkte“
- die grüne Karte „Rewe + Lidl … zwei Wege“ als eigene Karte (wird zur Tipp-Zeile)
- die Rangliste in der Liste (sie steht jetzt im Blatt „Märkte vergleichen“)
- der Knopf „Details & Route ansehen“ und die eigene Seite `marktvergleich.tsx`
- das Datum im Kopf und die „Demo“-Schilder an jeder Zeile
- doppelte Hinweistexte (es gibt nur noch einen, unter der Liste)

## Daten: warum die Summen auseinanderliefen und was wir ändern

1. **Ein Einkaufsplan statt mehrerer Rechnungen.** Eine neue Funktion
   `planForList(lines, products, stores, wahl)` liefert für jeden Artikel den Markt, den Preis
   und die Zeilensumme, dazu die Gesamtsumme, was fehlt und ob alles da ist. Liste, Vergleich,
   Einkaufsmodus, „Einkauf fertig“ und die Startseite nutzen nur noch diesen Plan
   (`mobile/src/lib/list-plan.ts`, in Swift `ListPlan` in `PreisfuchsDomain`). Der Einkaufsmodus
   bekommt keinen Markt mehr über die Adresse, sondern liest die gespeicherte Wahl der Liste.
2. **Erst rechnen, wenn die echten Preise da sind.** Ursache der zwei Summen: Der React Compiler
   merkte sich die Preise der Liste und sah die nachgeladenen echten Preise nicht (der Zwischenspeicher
   war eine veränderliche Modul-Variable). Die Liste blieb auf Demo-Preisen (Butter 1,49 €), der später
   geöffnete Einkaufsmodus zeigte echte (0,99 €). Der Zwischenspeicher ist jetzt unveränderlich. Neu: Solange die echten Preise
   laden, zeigt die Antwort-Karte „Preise werden geladen …“ statt einer Summe. Schlägt das Laden
   fehl, wird es beim nächsten Öffnen erneut versucht. Heute bleibt ein Fehler als leere Liste im
   Speicher (`ensure` in `basket-prices.ts`).
3. **Name des Produkttyps.** Ein Standardartikel mit echten Preisen heißt wie sein Typ
   („Nudeln Hartweizen“ statt „Barilla Spaghetti N.5“), darunter steht das konkrete Angebot je Markt.
   Wer eine bestimmte Sorte will, kann später Sorten-Typen bekommen (z. B. eigener Typ „Spaghetti“).
4. **Ehrliche Reihenfolge.** Vollständige Märkte werden nach Summe sortiert. Unvollständige stehen
   getrennt und zeigen „ohne Butter: 5,20 €“. Hat kein Markt alle Artikel, gewinnt der Markt mit den
   meisten Artikeln, und die Karte sagt klar, was fehlt.
5. **Tests**, die genau die Fehler aus den Screenshots festhalten: dieselbe Summe in Liste und
   Einkaufsmodus; Spaghetti werden nie Maccheroni; ein unvollständiger Markt steht nie vor einem
   vollständigen; „4 Artikel“ zählt Zeilen.

## Eine Rechnung auf allen Geräten (Stand 09.12.2026)

Web (`web/src/listPlan.ts`), Android (`mobile/src/lib/list-plan.ts`) und iPhone (`ListPlan` in
`PreisfuchsDomain`) rechnen nach denselben Regeln. Dieselbe Liste zeigt so auf jedem Gerät denselben Markt
und dieselbe Summe.

1. **Märkte** sind die Standardketten aus `data/chains.json` (docs/KETTEN.md). Andere Händler (Drogerien,
   Globus, „Aldi“ ohne Zusatz …) zählen nicht. Netto (Stavenhagen) und „Netto“ ohne Zusatz gehören zu Netto
   (seit 09.12.2026). Mit Standort nur Ketten mit Filiale im Umkreis (Web: PLZ und Umkreis; Android: aktive
   Märkte in der Nähe; iPhone: PLZ und Umkreis), ohne Standort alle.
   **Umkreis je Händler** (docs/KETTEN.md, „Umkreis je Händler“): Bei Netto zählt ein Preis von Netto
   (Stavenhagen) nur mit einer Filiale von Netto (Stavenhagen) im Umkreis, einer von Netto Marken-Discount nur
   mit einer Filiale von Netto Marken-Discount; „Netto“ ohne Zusatz mit irgendeiner Netto-Filiale.
2. **Ein Preis je Artikel und Kette**; hat eine Kette mehrere (bei Netto auch von beiden Händlern), zählt der
   günstigste im Umkreis. Zeile, Artikelname und Datum stammen aus genau dieser Beobachtung.
3. **Cent:** Jeder Preis wird auf ganze Cent gerundet, Zeile = Cent × Menge, alle Summen in Cent.
   Keine Rundungsreste (3 × 0,10 € + 0,20 € ist genau 0,50 €).
4. **Reihenfolge:** vollständige Märkte nach Summe; Märkte mit Lücken nach Anzahl Artikel, dann Summe.
   Bei Gleichstand entscheidet die Reihenfolge der Ketten in `data/chains.json`.
5. **Automatisch** gilt der erste vollständige Markt. Wenn kein Laden vollständig ist, vergleicht Korblo
   die Zahl der bepreisten Artikel mit dem Plan „Günstigster Preis je Artikel“. Deckt die Kombination mehr ab,
   wird sie gezeigt. Bei gleicher Abdeckung gilt der beste einzelne Laden gemäß Regel 4.
6. **Zwei Märkte:** alle Paare in Ketten-Reihenfolge; je Artikel der günstigere Preis (gleich: Kette weiter
   vorn); das günstigste Paar gewinnt (gleich: das erste). Nur wenn es alles abdeckt und günstiger ist als der
   beste vollständige Markt (oder es keinen gibt). Der Markt mit mehr Artikeln kommt zuerst (gleich: Kette
   weiter vorn). Der Tipp erscheint ab 1,50 € Ersparnis.

   **6a. Drei Märkte (nur mit Plus):** alle Dreier in Ketten-Reihenfolge; je Artikel der günstigste der drei Preise
   (gleich: Kette weiter vorn); der günstigste Dreier gewinnt (gleich: der erste). Angeboten nur, wenn er alles
   abdeckt **und** mindestens 1,50 € (`SPLIT_TIP_MIN`) günstiger ist als die beste Lösung mit weniger Märkten
   (das beste Paar, das alles abdeckt, sonst der beste vollständige Markt); deckt keine solche alles ab, reicht das
   Abdecken. Der Markt mit den meisten Artikeln kommt zuerst (gleich: Kette weiter vorn). Cent wie Regel 3.
   Der Drei-Märkte-Vorschlag erfordert Plus (eine gespeicherte Wahl rechnet automatisch); der Vergleich nennt sonst
   die Ersparnis gegenüber der besten Lösung mit weniger Märkten. Mit Plus nennt der Tipp drei statt zwei Märkte,
   wenn sie sich lohnen; seine Ersparnis gilt wie bei zwei Märkten gegenüber dem günstigsten vollständigen Markt
   (bei „Automatisch“ der Markt im Plan) und er erscheint nur, wenn es einen solchen Markt gibt.

7. **Gewählter Markt** zählt nur, wenn er für die Liste Preise hat und in der Auswahl liegt; sonst automatisch.
   Ältere iPhone-Wahl („aldi sued“) führt zur selben Kette.
8. **„Anderswo“:** Fehlt im Plan-Markt ein Preis, steht der günstigste Preis eines anderen Markts der Auswahl
   daneben (gleich: Kette weiter vorn); außerhalb des Umkreises nie.
9. **Überschrift und Teilsumme (X4):** „Auf zwei Märkte aufgeteilt“ bzw. „Auf drei Märkte aufgeteilt“, „Dein gewählter Markt“, „Am günstigsten“
   (nur wenn jeder Artikel im Plan einen Preis hat), sonst „Die meisten Artikel bei“. Bei Lücken steht an der
   Summe „Teilsumme (2 von 3 Artikeln)“ (Web: „Teilsumme ca.“).
10. **Abstand zum nächsten Markt** („Rewe wäre 0,80 € teurer“) nur, wenn der Plan-Markt alle Artikel hat.

Geprüft mit denselben Fällen auf allen drei Plattformen: [`data/fixtures/list-plan-cases.json`](../data/fixtures/list-plan-cases.json)
in `web/src/listPlan.test.ts`, `mobile/__tests__/list-plan.test.ts` und `ListPlanCasesTests.swift`. Der Umkreis
steht dort als Händlernamen der Filialen (`nearbyStores`); jede Plattform leitet daraus ihre Märkte im Umkreis ab.
`plus` sagt, ob Korblo Plus aktiv ist (fehlt = nein); das iPhone rechnet drei Märkte schon mit
(`allowThreeMarkets`), zeigt sie aber erst, wenn es dort Plus gibt.
Wer eine Regel ändert, ändert zuerst die Fälle und dann alle drei Pläne.

## Reihenfolge der Umsetzung

| Schritt | Was | Wo |
| --- | --- | --- |
| 1 | Einkaufsplan, Laden mit Wiederholung, Sorten-Abgleich und Tests | `mobile/src/lib`, `data/`, Basics-Abfrage |
| 2 | Neue Liste: Antwort-Karte, Tipp-Zeile, schlanke Zeilen, Blatt für Menge, Knopf unten | `mobile/src/app/(tabs)/warenkorb.tsx` |
| 3 | Blatt „Märkte vergleichen“ mit Marktwahl, `marktvergleich.tsx` entfernen | `mobile/src/app` |
| 4 | Einkaufsmodus aus dem Plan, nach Laden getrennt, Bildschirm an | `mobile/src/app/einkaufsmodus.tsx`, `einkauf-fertig.tsx` |
| 5 | Startseiten-Karte „Deine Liste“ liest den Plan | `mobile/src/app/(tabs)/index.tsx` |
| 6 | Dasselbe in der iPhone-App | `ios/Preisfuchs/App/ShoppingScreen.swift`, `ShoppingModeScreen.swift`, `PreisfuchsDomain` |
| 7 | Website-Liste angleichen (Antwort-Karte, gleiche Regeln) | `web/src/BasketList.tsx`, `CheckoutPage.tsx` |
| 8 | Prüfen: Tests, Screenshots in der Vorschau, Expo Go, TestFlight; CHANGELOG, `memory.md` | alle |

Nach jedem Schritt: committen und pushen (AGENTS.md).

## Entscheidungen

- Tipp „Zwei Märkte“ ab 1,50 € Ersparnis (`SPLIT_TIP_MIN`).
- Die eigene Marktwahl wird je Liste gespeichert (`planChoices`).
- Im Einkaufsmodus mit zwei Märkten stehen die Artikel nach Laden getrennt („Zuerst Lidl“, „Dann Rewe“).
- Drei Märkte nur mit Korblo Plus (Regel 6a, Entscheidung 09.12.2026): mindestens 1,50 € günstiger als die beste
  Lösung mit weniger Märkten; ohne Plus nur ein leiser Hinweis im Vergleich, nie ein Tipp in der Liste.
