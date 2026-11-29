# Arbeitsplan Korbwert (Stand 29.11.2026)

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

- [ ] UI-Tests in der CI beobachten und wackelnde Tests stabilisieren – Agent
- [x] Preisverlauf (90 Tage) und lokaler Preisalarm im Produkt-Sheet – Agent (4e1ba91, CI grün)
- [ ] „Woher kommt dieser Preis?“ (APP_SCREENS_PLAN D; Expo hat es in `produkt/[id].tsx`) – Agent
- [ ] Warenkorb-Marktvergleich und Einkaufsmodus (APP_SCREENS_PLAN E/E2) prüfen und ergänzen – Agent
- [ ] Widgets und Live Activity für den Einkaufsmodus (SWIFTUI_PLAN Phase 2) – Agent
- [ ] App-Symbol, TestFlight-Upload – Agent, braucht Apple Developer Program (Nutzer)

## Offen – App (Expo)

- [x] „Preis melden“ auf neuen API-Vertrag (Login, Foto per Pfad) – Agent (fece596)
- [ ] Bezeichner auf Korbwert umstellen (slug, scheme, Bundle-ID) vor der ersten Veröffentlichung – Agent
- [ ] Danach an den Stand der SwiftUI-App angleichen (SWIFTUI_PLAN, Entscheidungen) – Agent
- [ ] Gerätetest auf dem iPhone über Expo Go – Nutzer

## Offen – Daten & Backend

- [x] Migration und Edge Function „Preis melden“ angewendet und deployt (29.11.) – Agent
- [ ] Moderationsablauf für Nutzermeldungen (wer prüft, wie oft) festlegen – Agent + Nutzer
- [ ] Fotos gelöschter Konten aus `price-report-photos` entfernen (Aufräum-Job) – Agent
- [ ] Bildprüfung für die 200 häufigsten Artikel, Kategorien schärfen, Drogerie/Bio-Ketten in OSM – Agent
- [ ] Serverseitige Volltextsuche (SWIFTUI_PLAN Phase 2) – Agent
- [ ] Push-Tabellen, Push-Function, serverseitiger Preisalarm (Phase 3) – Agent
- [ ] Monitoring der Datenquellen und der Datenbankgröße im Free-Tier (Phase 4) – Agent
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

1. Expo „Preis melden“ fertigstellen und testen.
2. Supabase-Migration und Edge Function nach Probelauf anwenden, Advisors vergleichen.
3. Moderationsablauf und Aufräum-Job für Fotos.
4. UI-Test-Ergebnisse der CI auswerten.
5. Expo-Bezeichner auf Korbwert.
6. Preisverlauf, Preisalarm und Herkunft des Preises in iOS.
7. Bildprüfung und Kategorien.
8. Nutzer: Domain, Markenanmeldung, Impressum, SMTP, Partnerkonto, Apple-Konto.
