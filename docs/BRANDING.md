# Korblo – Marke

Stand: 06.12.2026. Die App heißt **Korblo** (gesprochen „Korb-lo“, vom
Einkaufskorb). Interner Codename bleibt Preisfuchs. Entwürfe aller vier
geprüften Richtungen: [Branding-Optionen](https://claude.ai/artifact/3XMWQMevXV9v1BKjBS8tUU)
(privat, nur für den Projektinhaber).

Konzeptentwürfe (07.12.2026) für iPhone, iPad und Website in drei Looks
(Markt, Klar, Nacht): [Korblo Konzepte](https://claude.ai/artifact/4LotUXGvrbkZazeUzSbzAQ)
(privat). „Markt“ ist die Grundlage der App, „Klar“ für dichte Ansichten wie
Web-App und iPad, „Nacht“ als dunkle Darstellung.

## Haltung

Fröhlich, rund, nach Wochenmarkt. Der Korb lächelt, wenn er günstig voll wird.
Ehrlich im Ton: Preise sind Beobachtungen, Quelle und Datum stehen immer am Preis.
Kein Tiermotiv, keine Schnäppchen-Schreierei.

Claim-Vorschlag: „Voller Korb, kleiner Preis.“

## Zeichen

Lächelnder Einkaufskorb: Henkel in Aubergine, Korb in Tomate, Lächeln in Creme.
Quelle: [`docs/brand/korblo-mark.svg`](brand/korblo-mark.svg).

Alle App-Symbole entstehen mit `python3 scripts/render_brand_icons.py`
(braucht nur libcairo):

| Datei | Verwendung |
|---|---|
| `ios/.../AppIcon.appiconset/AppIcon.png` | iOS-App-Symbol, 1024 px, deckend |
| `web/public/brand-mark.png`, `brand-mark-192.png` | Web-Kopf, Favicon, PWA |
| `mobile/assets/images/icon.png`, `brand-mark.png`, `favicon.png`, `splash-icon.png` | Expo |
| `mobile/assets/images/android-icon-*.png` | Android Adaptive Icon und Monochrom |

## Farben

| Name | Hex | Einsatz |
|---|---|---|
| Aubergine | `#2D1B3D` | Text, Henkel, dunkle Flächen |
| Tomate | `#D23A22` | Zeichen und große Flächen |
| Tomate Aktion | `#C2341D` | Buttons mit weißer Schrift (5,5:1), Akzent im Web und in Expo |
| Tomate Text | `#B32E18` | roter Text auf hellem Grund (iOS-Akzent hell) |
| Butter | `#FFE7A3` | App-Symbol-Grund, Hervorhebungen |
| Butter hell | `#FFF0CC` | weiche Flächen, Chips |
| Creme | `#FFF8EE` | Seitengrund, Startbild |
| Minze | `#BDEBD5` / `#E3F6EC` | Ersparnis-Flächen |
| Grün Text | `#1F6B4A` | „gespart“, günstigster Markt |
| Linie | `#EEDFCB` | Trennlinien, Ränder |

Dunkle Darstellung (iOS): Grund `#221830`, Flächen `#33263F`, Text `#FFF3E6`,
Akzent `#FF9A80`, Ersparnis `#A6E8C8`. Werte in `ios/Preisfuchs/App/AppColors.swift`.

## Schrift

- Entwurf: Fredoka (Titel, Preise) und Nunito Sans (Text).
- iOS: SF Pro Rounded über `.fontDesign(.rounded)`; Preise mit `monospacedDigit()`.
- Web: `ui-rounded` mit Nunito/Segoe UI als Rückfall für Überschriften.
  Keine Schriften von Google-Servern laden (Datenschutz, CSP `font-src 'self'`);
  falls Fredoka nötig wird, selbst hosten und in `THIRD_PARTY_NOTICES.md` (OFL) eintragen.
- Expo: Systemschrift.

## Kennungen

- iOS-Bundle-ID: `de.korblo.app` (Tests `de.korblo.app.tests` usw. über `bundleIdPrefix`).
- Expo behält `de.preisfuchs.app`, Slug und URL-Scheme `preisfuchs` bis zur Angleichung.
- Interne Speicherschlüssel (`korbwert.*` in UserDefaults, `preisfuchs-*` im Web)
  bleiben, damit gespeicherte Listen und Einstellungen erhalten bleiben.

## Name prüfen

Am 06.12.2026 hatten `korblo.de` und `korblo.app` keinen DNS-Eintrag,
`korblo.com` ist belegt. Eine Websuche fand keine gleichnamige App. Vor
Domainkauf und Store-Eintrag: Markenrecherche bei DPMA/EUIPO (Klassen 9, 35, 42)
und App-Store-Suche. Ähnlich klingt die schwedische Korbmarke „Korbo“
(Drahtkörbe, andere Warenklasse).
