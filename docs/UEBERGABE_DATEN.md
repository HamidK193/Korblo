# Übergabe Daten-Chat (Pause ab 14.12.2026, frühestens bis 18.12.)

Stand: 14.12.2026, gegen 12:55 Uhr UTC. Die täglichen Datenjobs laufen weiter, über GitHub und den Zeitgeber
korblo-ausloeser.

## Was auf main ist

- **eed98b7: Basics-Regeln.**
  - Senf ohne Sortenwort zählt als mittelscharf.
  - Sandwichtoast ist Toast.
  - `bio` gilt nur noch als Wortanfang, damit „San Fabio“ nicht als Bio zählt.
  - „Sandwichtoast/Buttertoast Weizen“ wird als Toast eingeordnet, nicht als Bier.
  - „Heimat“ (Netto/Edeka) ist eine Handelsmarke.
  - Die Migration `20261214240000_beobachtung_unbranded_vom_artikel.sql` ist live und in der DB-Prüfung bestanden.
    Ihr Trigger überträgt `unbranded` vom Artikel auf Preise ohne Marke.
  - Danach liefen recategorize (apply, 49 Produkte) und ein kaufDA-Gesamtlauf (49282715440, ab 12:08 UTC).
- **Basics vorher:** 70 Basics in `product_types`, nicht 88. Davon hatten 28 einen Preis und 15 mindestens zwei
  Ketten.
- **Basics nachher, gemessen nach dem kaufDA-Lauf (12:55 UTC, `public_basic_prices`):** 30 mit Preis und 16 mit
  mindestens zwei Ketten. Das ist dasselbe Ergebnis wie in der Simulation.
  - Neu sind Äpfel (Netto), Senf (Lidl und Penny) und Toast (Kaufland).
  - Kartoffeln verlieren Edeka, weil Raclette-Kartoffeln seit der Koordinations-Entscheidung kein Basic mehr
    sind.
  - Neu messen mit `scratchpad/basics/after.py`. Das ist eine REST-Lesung über `public_basic_prices`.

## Was nur auf dem Branch liegt (ungeprüft, nicht in Produktion)

Der Branch heißt `unbranded-nur-geprueft` und liegt in /home/hamid/projects/preisfuchs-daten, Commit 2b7bf82.

- **Code:** `store_brands.brand_type_for` setzt `unbranded` nicht mehr selbst aus der Unterkategorie. Die Signatur
  ist jetzt `(brand, current, name)`, die Aufrufer in kaufDA, Open Prices und Partner-Feed sind angepasst.
  Lokal laufen 425 Tests, alle OK.
- **Migration `20261214250000_unbranded_nur_geprueft.sql`:**
  - `unbranded` bleibt nur bei den 26 geprüften losen Artikeln der Bilder-KI.
  - Die übrigen 213 Artikel mit `unbranded` gehen auf `unknown`, ebenso ihre Preise.
  - Der Trigger übernimmt `unbranded` nur noch statt `manufacturer`/`unknown`, nie statt `private_label`.
- **Prüfdatei `supabase/tests/zz_diag_unbranded.test.sql`:** nur eine Diagnose (Quellen, Anzahl, neutrale
  Bild-Links der 213). Vor dem Merge löschen.

**Warum der Branch wichtig ist:** Meine Migration `20261214100000` (08:36) hat neben den 26 geprüften auch alle
Artikel ohne Markenfeld in Obst, Gemüse, Salat, Fleisch und Fisch auf `unbranded` gesetzt. Seitdem tun das auch die
Läufe. Getroffen ist auch verpackte Ware oder Ware mit Marke im Namen, zum Beispiel Chicken Nuggets, Back-Camembert,
Froop, Freshona, Hühnerfrikassee und Fleischsalat. Das widerspricht msg_ed7095ab4f91.

**Bis der Branch live ist, wirkt auf main noch:**

1. Neue Frischware ohne Markenfeld wird `unbranded`.
2. Der Trigger kann bei solchen Artikeln ein `private_label` aus dem Namen durch `unbranded` ersetzen.

**Vor dem Merge beachten (Koordination, msg_6ad03bba4cb1):**

- Außerhalb der 26 haben 76 Artikel mit `unbranded` ein KI-Bild, 46 davon mit Preis.
- Fast alle sind lose Ware oder Frischfleisch, denen die Bilder-KI am 14.12. bewusst ein neutrales Bild gegeben hat,
  zum Beispiel Rouladen, Rehkeule, Chicken Wings, Entenbrust, Lachsforelle, Orangen und Erdbeeren.
- Die Migration setzt in der jetzigen Fassung alles außer den 26 auf `unknown`. Lässt die Anzeige neutrale Bilder nur
  bei `unbranded` zu, verlieren genau diese Artikel ihr Bild.
- Die Ausnahmeliste in `20261214250000_unbranded_nur_geprueft.sql` muss deshalb alle Artikel enthalten, denen die
  Bilder-KI geprüft ein neutrales Bild zugewiesen hat. Die Liste vor dem Merge mit der Bilder-KI abstimmen.
- Fraglich ist nur „Hühnerfrikassee“: unbranded und mit KI-Bild, aber wohl verpackte Ware. Mit der Bilder-KI
  klären.
- Chicken Nuggets, Froop, Freshona und Back-Camembert zeigen kein KI-Bild. Der Fehler ist bei ihnen bis zum Merge
  also unsichtbar.

**Nächste Schritte:**

1. Prüfen, dass kein Datenjob läuft. Dann `db-sql-check` auf `--ref unbranded-nur-geprueft` mit
   `migrations="supabase/migrations/20261214250000_unbranded_nur_geprueft.sql"` und einmal mit
   `tests="supabase/tests/zz_diag_unbranded.test.sql"` starten.
2. Klären, ob vor dem 14.12. 08:36 schon Artikel absichtlich `unbranded` waren: im Ergebnis auf `VOR_0836` achten.
3. Klären, ob Artikel aus `NEUTRAL_NAMEN` neutrale Bilder bekommen haben. Wenn ja, an die Bilder-KI melden.
4. Prüfdatei löschen, mit `git checkout -B unbranded-live origin/main` und
   `git checkout unbranded-nur-geprueft -- <Dateien>` übernehmen, `git push origin HEAD:main`.
5. Vorher einen Eintrag in CHANGELOG.md schreiben.

## Ergebnis der Basics-Prüfung (Auftrag msg_d43d6ea3d2c2)

Geprüft wurden 55 Basics mit weniger als zwei Ketten. Dabei kamen 197 Angebote anderer Ketten aus den letzten 30
Tagen heraus, deren Name das Basic-Wort enthält.

Gründe nach Häufigkeit:

| Grund | Angebote | Bewertung |
| --- | --- | --- |
| Name | 152 | Fast alles andere Produkte, die Ablehnung ist richtig (Milch-Schnitte, Kondensmilch, Erdbeerjoghurt). 21 davon sind Bio, das bleibt nach der bisherigen Regel ausgeschlossen. |
| Herstellermarke | 26 | So gewollt (Barilla, Gerolsteiner, Nivea …). Dazu kam die fehlende Handelsmarke „Heimat“; die ist behoben. |
| Packung | 17 | Meist Aufschnitt-Packungen oder Markenware. |
| Kategorie | 1 | Sandwichtoast war als Bier eingeordnet; behoben. |
| Grundpreis | 0 | – |

**Regel zu streng:** Senf ohne Sortenwort und Sandwichtoast. Beide sind behoben.

**Hauptursache:** Auch nach den Korrekturen gibt es für 40 der 70 Basics in 30 Tagen kein einziges Angebot mit Handelsmarke oder ohne Marke.
Mehl, Zucker, Nudeln, Öl und Wasser kommen in den kaufDA-Prospekten kaum vor. Mehr Ketten bringen hier nur
zusätzliche Quellen wie Kassenbons, Partnerfeeds oder Open Prices.

**Entscheidung zu Bio (Koordination, msg_d03a7f36fc82):** Bio wird kein Standard-Basic. Ein Basic ist die
günstigste vergleichbare Standardware, und Bio-Milch neben normaler Milch würde den Vergleich verzerren. Die
Simulation mit Bio hätte 33 Basics mit Preis und 19 mit mindestens zwei Ketten ergeben. Gibt es später genug
Bio-Preise, können eigene Bio-Basics entstehen, zum Beispiel `milk_bio_1l`. Das ist ein Punkt für nach der Pause.

## Offene Aufträge in Reihenfolge

1. **Basics mit mindestens zwei Ketten.**
   - Den Branch oben fertig prüfen und einspielen.
   - Nach dem kaufDA-Lauf die echten Zahlen messen.
   - Antwort an msg_d43d6ea3d2c2 und msg_ed7095ab4f91 mit Vorher/Nachher und dem Stand der 26 Artikel. Von den 26
     haben um 12:55 UTC 23 einen aktuellen Preis, alle 23 sind `unbranded`. Wild-Bratwurst ist dank des Triggers wieder
     richtig.
2. **Combi (msg_ab9629da3ee1, chains.json ist auf main seit 39ee651).**
   - Logo als `data/chain_logos/combi.png` (256 × 256 wie die anderen) anlegen. Der Workflow „Publish chain logos“
     lädt es beim Push hoch.
   - OSM: in `backend/jobs/osm_stores_agent.py` RETAILERS um `"combi": ("Combi", "combi", {"combi"})` ergänzen.
   - Kassenbon: in `backend/jobs/receipt_lines.py` RETAILERS um `("combi", re.compile(r"\bcombi\b"))` ergänzen.
     Dazu gehört derselbe Zweig im SQL-Zwilling, einer neuen Migration nach dem Muster der `when p_folded ~ '\mpenny\M'`
     in `20261209190000_receipts.sql`. Den Paritätstest laufen lassen.
3. **PLZ-Mitten und `p_postcode` für start_page (msg_d97b5314e186).**
   - Eine Tabelle mit PLZ-Mitten aus einer offenen Quelle anlegen, zum Beispiel aus OSM-Postleitzahlgebieten
     (ODbL).
   - Herkunft und Lizenz in `docs/DATENQUELLEN_UND_HAENDLER.md` und auf der Seite „Datenquellen“ nennen.
   - `start_page(p_postcode ...)`: Ist die PLZ gesetzt, kommt die Mitte aus der Tabelle; p_lat und p_lon bleiben
     als Alternative. Eine unbekannte PLZ ergibt eine leere Antwort, keinen Fehler.
   - Laufzeit melden, sobald es live ist. Noch nicht begonnen.

## Branches

`suchtabelle`, `dubletten`, `pgtap`, `start-page`, `produce`, `diag/search-compare-1214` und `unbranded-trigger` sind
schon auf main bzw. erledigt und können gelöscht werden. Offen ist nur `unbranded-nur-geprueft`.
