# Arbeitsplan Korbwert (Stand 02.12.2026)

Offene Arbeit aus `docs/UX_V2.md`, `docs/SWIFTUI_PLAN.md`, `docs/APP_SCREENS_PLAN.md`,
`docs/MVP_PLAN.md` und `docs/MONETARISIERUNG.md`. Wer: **Agent** (Claude, Codex, lokale KI)
oder **Nutzer** (Konto, Geld, Zugangsdaten, Gerätetest, Rechtsangaben).

## Erledigt (große Blöcke)

- Name „Korbwert“ in iOS, Expo, Web und Backend; Codename Preisfuchs bleibt intern.
- Katalog: 24.494 Open-Food-Facts-Produkte, 23.250 mit Bild; 26.318 aktive Filialen (OSM).
- Preise: Open-Prices-Import für ganz Deutschland (11.218 Beobachtungen), 90-Tage-Ablauf, täglicher Job.
- Supabase: Haushalte, `data_status`, Katalogspalten, RLS und Smoke-Tests; BW-Seed-Job aus.
- iOS UX v2 S1–S12 (Tabs, Bilder, Suche, Filter, PLZ/Radius, Liste, Profil, Anzeige-Slot), CI grün.
- iOS „Preis melden“ mit E-Mail-Code-Login und Barcode-Scan (VisionKit).
- Expo UX v2 E1–E10 und Upgrade auf SDK 58; Jest-Tests und Typprüfung.
- Suchsynonyme für alle 12 Kategorien; Web-App mit aktuellen Abhängigkeiten (Audit 0).
- CI: iOS-UI-Tests als nicht blockierender Job; Dependabot gebündelt und monatlich.

## Offen – App (iOS)

- [x] UI-Tests in der CI stabilisiert: Lauf nach 492cf3f grün, weiter beobachten – Agent
- [x] Preisverlauf (90 Tage) und lokaler Preisalarm im Produkt-Sheet – Agent (4e1ba91, CI grün)
- [x] „Woher kommt dieser Preis?“ (APP_SCREENS_PLAN D) – Agent (cc181d0, CI grün)
- [x] Suche fragt zusätzlich die Server-RPC `search_articles` (eef7da7) – Agent
- [x] Warenkorb-Marktvergleich mit Mengen und Abdeckung, Einkaufsmodus mit Abhaken (3a61e37, 01c522c) – Agent
- [ ] Widgets und Live Activity für den Einkaufsmodus (SWIFTUI_PLAN Phase 2) – Agent
- [ ] TestFlight-Upload – Agent, braucht Apple Developer Program (Nutzer)

### TestFlight-Voraussetzungen (Prüfung 02.12.)

- [ ] Konto in der App löschen (Apple-Richtlinie 5.1.1(v), Pflicht bei Konto-Anlage);
  RPC `delete_my_account` existiert, im Profil fehlt der Knopf – Agent
- [ ] Datenschutz-Manifest `PrivacyInfo.xcprivacy` (App nutzt `UserDefaults`) – Agent
- [ ] App-Symbol: `AppIcon.appiconset` enthält keine Grafik – Agent (Entwurf), Nutzer (Freigabe)
- [ ] swift-format-Check (beratend) schlägt in jedem iOS-Lauf fehl – Agent

### Fehlende MVP-Funktionen laut `docs/swiftui-plan/02-screens-ux.md`

- [ ] Onboarding beim ersten Start (Standort, Lieblingsmärkte) – Agent
- [ ] Mehrere Listen, Liste teilen, Deep Link `preisfuchs://liste` – Agent
- [ ] Familie & Gruppen mit gemeinsamen Listen (Backend `households` fertig und getestet) – Agent
- [ ] Benachrichtigungs-Inbox, Markt-Detail und Märkte-Karte (MapKit) – Agent
- [ ] Google-Login (iOS hat nur E-Mail-Code); vorher klären, ob dann Sign in with Apple
  Pflicht ist (Richtlinie 4.8) – Agent

## Offen – App (Expo)

- [x] „Preis melden“ auf neuen API-Vertrag (Login, Foto per Pfad) – Agent (fece596)
- [ ] Bezeichner auf Korbwert umstellen (slug, scheme, Bundle-ID) vor der ersten Veröffentlichung – Agent
- [ ] Danach an den Stand der SwiftUI-App angleichen (SWIFTUI_PLAN, Entscheidungen) – Agent
- [ ] Gerätetest auf dem iPhone über Expo Go – Nutzer

## Offen – Daten & Backend

- [x] Migration und Edge Function „Preis melden“ angewendet und deployt (29.11.) – Agent
- [x] Moderation: CLI `moderate_reports.py`, Automatik (Konsens/Ausreißer), RPC und `db_usage`
  angewendet (47c00b4, `docs/MODERATION.md`) – Agent
- [ ] Wer moderiert und wie oft (Empfehlung: Betreiber, wöchentlich `list`) – Nutzer
- [x] Wöchentlicher Wartungs-Job: Fotos gelöschter Konten, abgebrochene Uploads, Fotos 30 Tage
  nach Prüfung; Monitoring Datenquellen und DB-Größe (ab511ab, `docs/WARTUNG.md`) – Agent
- [x] Bildprüfung: 105 von 107 Bildern der 200 häufigsten Artikel freigegeben (93 ohne OFF-Bild) – Agent
- [x] Kategorien: „Sonstiges“ von 11 % auf 4 % (ea1cf39, 2041 Produkte umgestellt) – Agent
- [x] Drogerie- und Bio-Ketten im OSM-Import (75aa234) und im Web (cf33f21); 32.371 Märkte – Agent
- [x] Serverseitige Volltextsuche `search_articles` (6aaf3ec, `docs/SUCHE.md`) – Agent
- [x] Wöchentlicher Datenimport repariert: Overpass-Wiederholungen, Zeitbudgets (0301012, Lauf grün) – Agent
- [ ] Filial-Import robust machen – Agent (in Arbeit). Befund: Der geplante Lauf am 30.11. scheiterte
  (Overpass 502 „at capacity“, Ausweichserver kumi.systems antwortet nicht; NW, ST, SH, TH fehlen).
  Am 29.11. kam MV mit 0 Treffern zurück, der Lauf galt als erfolgreich und deaktivierte 874 Filialen
  (am 30.11. wieder aktiv). Plan: Plausibilitätsprüfung, Deaktivierung je Bundesland, tägliches
  Nachholen veralteter Länder, funktionierender Ausweichserver.
- [ ] Bilder für die 93 der 200 häufigsten Artikel ohne Open-Food-Facts-Bild – Agent
- [ ] Push-Tabellen, Push-Function, serverseitiger Preisalarm (Phase 3) – Agent, Push braucht Apple-Konto
- [ ] Online-Preise über Partner-Feeds (Rossmann/Webgains, Awin), gekennzeichnet als „Online-Preis“ – Agent, braucht Partnerkonto (Nutzer)

## Offen – Recht & Geschäft

- [x] Markenprüfung „Korbwert“ (29.11.): DPMAregister (national, Unions-, internationale Marken;
  `*korbwert*`, `korb*wert*`) und TMview ohne Treffer; Websuche und DNS frei – Agent.
  Nur Identitätsprüfung, keine Ähnlichkeitsrecherche.
- [ ] Marke selbst anmelden (DPMA online ca. 290 € für bis zu 3 Klassen, z. B. 9, 35, 42) – Nutzer (Kosten)
- [ ] Domain sichern (korbwert.de/.app sind nicht vergeben) – Nutzer (Kosten)
- [ ] Anbieterangaben für Impressum und Datenschutz – Nutzer
- [ ] Eigener SMTP-Versand für Login-Mails (Scaleway TEM oder Mailjet, braucht Domain) – Nutzer + Agent
- [ ] Apple Developer Program (99 USD/Jahr) für TestFlight und Push – Nutzer

## Bewusst akzeptiert

- `mobile/` `npm audit`: verbleibende Funde nur in Entwicklungs-/Build-Werkzeugen (eslint, jest,
  `@expo/fingerprint`), nicht in der App; Fix nur über Downgrade. Bei jedem Expo-Upgrade neu prüfen.
- Leaked-Password-Schutz (Supabase-Advisor): die App nutzt keine Passwörter (E-Mail-Code, Google);
  Funktion gibt es erst im Pro-Tarif.

## Reihenfolge (nächste Schritte)

1. Filial-Import robust machen (vor dem nächsten Wochenlauf am 07.12.).
2. TestFlight-Voraussetzungen: Konto löschen, Datenschutz-Manifest, App-Symbol, swift-format.
3. Fehlende iOS-MVP-Funktionen: Onboarding, mehrere Listen und Teilen, Familie & Gruppen,
   Inbox und Märkte, Google-Login.
4. Bilder für die 93 Top-Artikel ohne OFF-Bild; Widgets/Live Activity für den Einkaufsmodus.
5. Expo-Bezeichner auf Korbwert (braucht neue Google-OAuth-Client-IDs).
6. Nutzer: zuerst Apple Developer Program und Impressum-Angaben (blockieren TestFlight), dann
   Domain, Markenanmeldung, SMTP, Moderationsrhythmus, Partnerkonto.
