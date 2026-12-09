# Korblo – Marke

Stand: 07.12.2026. Die App heißt **Korblo** (gesprochen „Korb-lo“, vom
Einkaufskorb). Interner Codename bleibt Preisfuchs. Entwürfe aller vier
geprüften Richtungen: [Branding-Optionen](https://claude.ai/artifact/3XMWQMevXV9v1BKjBS8tUU)
(privat, nur für den Projektinhaber).

Konzeptentwürfe (07.12.2026) für iPhone, iPad und Website in drei Looks
(Markt, Klar, Nacht): [Korblo Konzepte](https://claude.ai/artifact/4LotUXGvrbkZazeUzSbzAQ)
(privat). „Markt“ ist die Grundlage der App, „Klar“ für dichte Ansichten wie
Web-App und iPad, „Nacht“ als dunkle Darstellung.

## Haltung

Freundlich, kräftig, modern. Der Schriftzug ist das Logo, der rote Ring am Ende
wirkt wie ein Preisaufkleber. Ehrlich im Ton: Preise sind Beobachtungen, das Datum steht immer am Preis, nur als Datum (`03.12.26`) klein unten rechts, alte Preise in Warnfarbe (Quellen und Lizenzen auf der Seite „Datenquellen“).
Kein Tiermotiv, keine Schnäppchen-Schreierei.

Claim-Vorschlag: „Voller Korb, kleiner Preis.“

## Logo (gewählt am 07.12.2026)

- **Wortmarke** „korbl“ in Fredoka Bold (Aubergine) mit rotem Ring als „o“ (Tomate).
  Quellen: [`korblo-wordmark.svg`](brand/korblo-wordmark.svg) für hellen Grund,
  [`korblo-wordmark-dark.svg`](brand/korblo-wordmark-dark.svg) für dunklen Grund
  (Creme mit Ring `#E0492F`).
- **App-Symbol**: „k“ in Creme mit Ring auf Aubergine, [`korblo-icon.svg`](brand/korblo-icon.svg).
- Die Buchstaben sind als Pfade gespeichert; es wird keine Schriftdatei ausgeliefert.
- Auswahlweg: Richtungen A–H, Wortmarke W2, Farbwelt P1. Verworfen: Korb-Zeichen,
  eigene Strichzeichnung W1, andere Farbwelten.

Alle App-Symbole entstehen mit `python3 scripts/render_brand_icons.py`
(braucht nur libcairo):

| Datei | Verwendung |
|---|---|
| `ios/.../AppIcon.appiconset/AppIcon.png` | iOS-App-Symbol, 1024 px, deckend |
| `web/public/brand-mark.png`, `brand-mark-192.png`, `favicon.svg` | Favicon, PWA |
| `web/public/korblo-wordmark.svg` | Wortmarke im Web-Kopf (Kopie aus `docs/brand`) |
| `ios/.../Wordmark.imageset` | Wortmarke in der iOS-Kopfleiste, hell und dunkel (Kopie aus `docs/brand`) |
| `mobile/assets/images/icon.png`, `brand-mark.png`, `favicon.png`, `splash-icon.png` | Expo |
| `mobile/assets/images/android-icon-*.png` | Android Adaptive Icon und Monochrom |

## Farben

| Name | Hex | Einsatz |
|---|---|---|
| Aubergine | `#2D1B3D` | Text, Wortmarke, App-Symbol-Grund, dunkle Flächen |
| Tomate | `#D23A22` | Ring der Wortmarke auf hellem Grund (`#E0492F` auf dunklem) |
| Tomate Aktion | `#C2341D` | Buttons mit weißer Schrift (5,5:1), Akzent im Web und in Expo |
| Tomate Text | `#B32E18` | roter Text auf hellem Grund (iOS-Akzent hell) |
| Butter | `#FFE7A3` | Hervorhebungen, Korb-Karte |
| Butter hell | `#FFF0CC` | weiche Flächen, Chips |
| Creme | `#FFF8EE` | Seitengrund, Startbild |
| Minze | `#BDEBD5` / `#E3F6EC` | Ersparnis-Flächen |
| Grün Text | `#1F6B4A` | „gespart“, günstigster Markt |
| Linie | `#EEDFCB` | Trennlinien, Ränder |

Web-App seit 09.12.2026 nach dem Konzept „WebApp“: Kopf in Aubergine `#2D1B3D` (dunkel `#241A30`) mit
weißem Suchfeld, PLZ-Knopf, Konto und Korb in Butter (am Desktop fest oben); die Bereiche stehen darunter in
einer Leiste links in Creme (Betreiberwunsch 09.12.2026, wie vor dem Umbau);
am Handy Tab-Leiste unten in Creme. Kategorien und Filter links, Korb rechts.
Website und App (seit 08.12.2026): hell mit Navigation in Creme `#FFF1DE` (Leiste links bzw. Kopf und
Tab-Leiste) und Inhalt warm-weiß `#FAF7F2` mit weißen Karten (Ränder `#ECE4D8`), keine kühlen Grautöne; dunkel mit Grund `#1A1323`, Leiste `#241A30`,
Karten `#2C2139`, Text `#FFF3E6`, Akzent `#FF8F73`, Ersparnis `#A6E8C8`. Wahl Automatisch/Hell/Dunkel
im Profil; alle Werte als CSS-Variablen in `web/src/shop.css`. Expo-App ebenso dunkel (`DarkColors` in
`mobile/src/constants/theme.ts`, Wahl unter Profil → Darstellung); Tomate dort im Dunkeln `#E0492F`.

Dunkle Darstellung (iOS): Grund `#221830`, Flächen `#33263F`, Text `#FFF3E6`,
Akzent `#FF9A80`, Ersparnis `#A6E8C8`. Werte in `ios/Preisfuchs/App/AppColors.swift`.

## Schrift

- Logo: Fredoka Bold (SIL Open Font License 1.1), nur als Pfad im Logo.
- Entwurf: Fredoka (Titel, Preise) und Nunito Sans (Text).
- iOS: SF Pro Rounded über `.fontDesign(.rounded)`; Preise mit `monospacedDigit()`.
- Web: Fredoka (SemiBold/Bold) selbst gehostet aus `web/src/assets/fonts/` für Überschriften
  und Preise, sonst Systemschrift. Keine Schriften von Google-Servern laden (Datenschutz,
  CSP `font-src 'self'`); OFL-Text unter `web/public/fonts/OFL.txt`.
- Expo: Fredoka (SemiBold/Bold, mit der App gebündelt) für Überschriften und Preise, sonst Systemschrift.

## Kennungen

- iOS-Bundle-ID: `de.korblo.app` (Tests `de.korblo.app.tests` usw. über `bundleIdPrefix`).
- Expo seit 08.12.2026 ebenso: `de.korblo.app`, Slug und URL-Scheme `korblo`.
- Interne Speicherschlüssel (`korbwert.*` in UserDefaults, `preisfuchs-*` im Web)
  bleiben, damit gespeicherte Listen und Einstellungen erhalten bleiben.

## Name prüfen

Am 06.12.2026 hatten `korblo.de` und `korblo.app` keinen DNS-Eintrag,
`korblo.com` ist belegt. Eine Websuche fand keine gleichnamige App. Vor
Domainkauf und Store-Eintrag: Markenrecherche bei DPMA/EUIPO (Klassen 9, 35, 42)
und App-Store-Suche. Ähnlich klingt die schwedische Korbmarke „Korbo“
(Drahtkörbe, andere Warenklasse).
