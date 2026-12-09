# Kassenbon-Scan (Plan, 09.12.2026)

Ziel: Normalpreise aus echten Einkäufen, vor allem bei Discountern (Lidl, Aldi), wo es sonst keine
legale Quelle gibt. Ein Bon bringt 20–40 Preise auf einmal.

## Betreiberentscheidungen (09.12.2026)

- **Texterkennung auf dem Handy**: iPhone mit Apples Vision, Android mit Google ML Kit (nur in der
  installierten App, nicht in Expo Go – dort Hinweis statt Scan), Web mit Tesseract im Browser.
  Der Bon-Text verlässt das Gerät erst, wenn der Nutzer die Positionen bestätigt.
- **Foto nur als Beleg**: Es wird nach der Prüfung gelöscht (wie Preismeldungen,
  `report_photo_cleanup.py`). Preise gehen nur in die Korblo-Datenbank, nicht an Dritte.

## Ablauf

1. Nutzer (angemeldet) fotografiert den Bon oder wählt ein Foto.
2. Texterkennung auf dem Gerät → Zeilen.
3. Server-RPC `receipt_preview(lines, retailer_id)` erkennt Markt, Datum und Positionen
   (Name, Menge, Einzelpreis; ohne Pfand, Summe, Rabattzeilen als Abzug der Vorzeile) und schlägt
   je Position bis zu drei Katalogartikel vor. Die Regeln liegen auf dem Server, damit Verbesserungen
   ohne App-Update wirken (App Store).
4. Nutzer prüft: Markt/Filiale, Datum, je Position Artikel bestätigen, ändern oder weglassen.
5. `submit_receipt(...)` speichert Bon und Positionen als „offen“ (Foto im privaten Bucket
   `receipt-photos/<user>/<uuid>.jpg`).
6. Betreiber prüft mit `review_receipts.py` (Foto, Positionen) und nimmt an oder lehnt ab.
   Angenommene Positionen werden Preisbeobachtungen (Quelle „Kassenbon“, Datum = Kaufdatum,
   Filiale = gewählte Filiale). Bestätigte Zuordnungen „Bon-Text → Artikel“ je Kette werden gemerkt
   (`receipt_aliases`), der nächste Bon mit derselben Zeile wird sofort richtig erkannt.
7. Foto wird nach der Prüfung gelöscht.

## Grenzen

- Bon-Kürzel („SASKIA STILL 1,5L“) passen oft nur ungefähr zum Katalog; deshalb immer Bestätigung
  durch den Nutzer und das Merken bestätigter Zuordnungen.
- Rabatte, Pfand und Mengenpreise werden nicht als Normalpreis übernommen, wenn sie unklar sind.
- Keine Garantie: Preise bleiben Beobachtungen mit Datum.
