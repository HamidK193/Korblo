# Korblo – Marke

Stand: 07.12.2026, Farben und Begriffe 09.12.2026. Die App heißt **Korblo** (gesprochen „Korb-lo“, vom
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

Eine Palette für Web, Android und iPhone (Betreiberentscheidung 09.12.2026, Werte von Web und Android).
Jede Plattform hat dieselben Paare hell/dunkel: Web als CSS-Variablen in `web/src/shop.css`, Android in
`LightColors`/`DarkColors` (`mobile/src/constants/theme.ts`), iPhone in `ios/Preisfuchs/App/AppColors.swift`.
Wahl **Automatisch / Hell / Dunkel** im Profil. Keine kühlen System-Grautöne, kein reines Schwarz als Grund.

| Token | Hell | Dunkel | Einsatz | Web / Android |
|---|---|---|---|---|
| Seite | `#FAF7F2` | `#1A1323` | Seitengrund (Inhalt) | `--bg` / `background` |
| Leiste | `#FFF1DE` | `#241A30` | Navigation, Tab-Leiste, Kopfleisten | `--rail` / `chrome` |
| Karte | `#FFFFFF` | `#2C2139` | Karten, Blätter, Felder | `--card` / `card` |
| Rand | `#ECE4D8` | `#3F3250` | Ränder, Trennlinien | `--border` / `border` |
| Text | `#2D1B3D` | `#FFF3E6` | Text (Aubergine bzw. Creme-Weiß) | `--ink` / `text` |
| Text leise | `#5E4D6B` | `#C9B8D6` | Zweittext, Datum am Preis, Grundpreis | `--muted` / `textSecondary` |
| Akzent | `#B32E18` | `#FF8F73` | roter Text, Links, Preise, Symbole, Auswahl | `--accent-text` / `primary` |
| Aktion | `#C2341D` + Weiß | `#C2341D` + Weiß | gefüllte Knöpfe (5,5:1) | `--primary` / `action` |
| Ersparnis | `#1F6B4A` | `#A6E8C8` | „gespart“, günstigster Markt | `--green` / `green` |
| Warnung | `#8A4B00` | `#FFB86B` | alte Beobachtung, fehlender Preis | `--warning-text` / `warningText` |
| Butter | `#FFE7A3` | `#4A3C1D` | Hervorhebungen, Listen-Karte | `--butter` / `butter` |
| Butter hell | `#FFF0CC` | `#3A3020` | weiche Flächen, Chips | `--butter-soft` / `butterSoft` |
| Minze | `#E3F6EC` | `#1D3A2E` | Ersparnis-Flächen | `--green-soft` / `greenSoft` |

- **Aktion dunkel:** Die Apps behalten `#C2341D` mit weißer Schrift. Das Web darf seinen Knopf `#FF8F73`
  mit dunkler Schrift `#2D1B3D` behalten (Kontrast ≥ 4,5:1).
- **Logo, nicht für Knöpfe oder Text:** Ring der Wortmarke Tomate `#D23A22` auf hellem, `#E0492F` auf
  dunklem Grund; Aubergine `#2D1B3D` als App-Symbol-Grund.
- **Creme `#FFF8EE`** bleibt nur dort, wo sie heute steht: Buchstaben in Wortmarke (dunkel) und
  App-Symbol, E-Mail-Vorlagen (`backend/supabase/email-templates/`) und PWA-Startbild
  (`background_color` in `web/public/manifest.webmanifest`). Rechtsseiten (`web/public/legal.css`) und
  die Startbilder der Apps nutzen den Seitengrund `#FAF7F2` bzw. `#1A1323`: Android in `mobile/app.json`,
  iPhone über die Farbe `LaunchBackground` (`Assets.xcassets`, `UILaunchScreen` in `ios/project.yml`).
- Weitere Hilfstöne (Kacheln, Fehler, Hover, Farbtupfer der Kategorien) stehen nur in den drei Dateien
  oben; neue Töne dort in allen drei Plattformen gleich anlegen.

## Begriffe

Gleiche Wörter in Web, Android und iPhone (Betreiberentscheidung 09.12.2026). Anrede du, echte Umlaute.

**Seit 12.12.2026 heißt die Einkaufsliste „Korb“** (Betreiberentscheidung: „passt zu Korblo“). Das gilt für
Android, iPhone und Website gleich. Unverändert bleiben „Einkaufsmodus“, „Einkauf fertig“ und der
Umschalter „Einkauf · Favoriten“ im Korb. Abgleich der Apps: [APP_ABGLEICH.md](APP_ABGLEICH.md).

| Begriff | So heißt es | Nicht |
|---|---|---|
| Einkaufsliste | **Korb** (Tab und Überschrift „Korb“) | „Liste“, „Warenkorb“, „Einkaufsliste“, „Einkaufskorb“ |
| Hinzufügen-Knopf | **In den Korb** (Screenreader-Aktion „In den Korb legen“) | „Auf die Liste“, „In den Warenkorb“ |
| Entfernen | **Aus dem Korb nehmen** | „Von der Liste löschen“ |
| Mehrere Körbe | **Körbe** („Meine Körbe“, „Neuer Korb“) | „Listen“, „Meine Listen“ |
| Teilen | **Korb teilen**, „geteilter Korb“ | „Liste teilen“ |
| Leerer Zustand | **Dein Korb ist leer** | „Deine Liste ist leer“ |
| Zähler am Tab | Anzahl **verschiedener Artikel** im Korb (wie „4 Artikel“), nicht die Summe der Mengen | – |
| Tabs | **Start · Suche · Angebote · Korb · Profil** | „Liste“, alte Tabs „Warenkorb“, „Favoriten“ |
| Darstellung | **Automatisch / Hell / Dunkel** | „System“ |
| Standort vom Gerät | **Meinen Standort verwenden**, darunter klein „nur ungefähr, nie genau“ (Korblo fragt nur den ungefähren Standort ab; Betreiber 13.12.2026, Zeile ohne Zahl seit 13.12. früh, weil die Genauigkeit vom Gerät abhängt) | „Ungefähren Standort verwenden“, „Standort orten“, „ungefähr, auf etwa 1–3 km“ |
| Weiterempfehlen (Profil → Hilfe) | **Korblo weiterempfehlen**; geteilt wird genau „Korblo: Supermarkt-Angebote vergleichen, Korb planen, gemeinsam Preise sammeln. https://korblo.de“ (Koordination 13.12.2026) | „Korblo vergleicht Lebensmittelpreise in deiner Nähe“ |
| Einstieg, erste Seite | **Angebote vergleichen, bevor du losgehst** mit dem Text „Sieh die Angebote der großen Supermärkte und wo Butter, Milch und Co. nach den bekannten Preisen am günstigsten sind.“ (Koordination 13.12.2026) | „Preise vergleichen, bevor du losgehst“, „in deiner Nähe gerade am günstigsten“ |
| Werbende Texte (Einstieg, Teilen, Store, Website) | Kernbotschaft **„Angebote vergleichen, Korb planen, gemeinsam Preise sammeln.“** (`docs/MARKETING.md`, Abschnitt 1) | Versprechen „Preise in deiner Nähe“. Abschnitte wie „Angebote in deiner Nähe“ oder „Günstig in deiner Nähe“ bleiben: Sie erscheinen nur mit Standort und zeigen dann gefilterte Daten. |
| Neueste Preise (Startseite) | **Gerade beobachtet** | „Beobachtete Preise“ |
| Hinweise aufs Handy und Eingang in der App | **Mitteilungen** (Eingang: „Mitteilungen“, Einstellung: „Mitteilungen einstellen“) | „Benachrichtigungen“ |
| Hilfe, Support, Feedback | **support@korblo.de** | – |
| Impressum, allgemeiner Kontakt | **hallo@korblo.de** (support@ leitet dorthin weiter) | – |

„Mitteilungen“, weil die Apps das Wort schon am häufigsten zeigen (iPhone nur „Mitteilungen“, Android
Einstellungen und Preisalarm; „Benachrichtigungen“ nur beim Android-Eingang, Stand 09.12.2026). Die
Berechtigungsabfrage von Android selbst sagt weiter „Benachrichtigungen“; das ist Systemtext.
Interne Namen (Route `warenkorb`, Speicherschlüssel `korbwert.*`/`preisfuchs-*`) bleiben, damit gespeicherte
Listen erhalten bleiben; nur sichtbare Texte folgen dieser Tabelle.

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
