# Supabase Setup fuer Korblo

Name: Korblo (seit 06.12.2026, früher „Korbwert“); das Supabase-Projekt und der Codename
heißen weiter Preisfuchs. Seit 08.12.2026 gibt es zwei Apps: die SwiftUI-App fürs iPhone
(App Store, `ios/`) und die Expo-App für Android (Google Play, `mobile/`), dazu die Website
(`web/`).

Stand 06.09.2026: Das bestehende Preisfuchs-Projekt ist wieder aktiv. Die sieben
lokalen Migrationsversionen einschließlich Initial-Baseline sind registriert;
Remote-Rollen- und API-Prüfungen bestanden. Bestandsbackup, Rollout und Pilot:
[KATALOG_IMPORT.md](KATALOG_IMPORT.md). Bestehende Instanzen über Migrationen
aktualisieren; `backend/supabase/schema.sql` ist der Snapshot für neue Instanzen.
Der [BW-Pilot](PILOT_2026-09-06.md) ergänzt drei bestätigte Artikel und sechs
öffentliche Beobachtungen. Alle 8.935 alten kaufDA-Beobachtungen bleiben intern.

## 1. Projekt erstellen

1. Oeffne https://supabase.com/dashboard/projects
2. Erstelle ein neues Projekt, z.B. `Korblo`
3. Region: am besten `Central EU` oder die naechste verfuegbare EU-Region
4. Warte, bis das Projekt bereit ist

## 2. Datenbank-Schema ausfuehren

### Schnellster Weg fuer den ersten Test

1. Oeffne im Supabase-Projekt den SQL Editor
2. Kopiere den Inhalt aus `backend/supabase/schema.sql`
3. Fuehre das SQL aus

Danach existieren Tabellen fuer:

- `products`
- `retailers`
- `stores`
- `price_observations`
- `update_runs`
- `catalog_articles`

### GitHub-Integration fuer spaeter

Die Supabase-GitHub-Integration ist sinnvoll, damit Datenbank-Migrationen aus
dem Repo nachvollziehbar laufen. Das Repo enthaelt dafuer jetzt:

```text
supabase/config.toml
supabase/migrations/202605090001_initial_schema.sql
supabase/migrations/20260810151027_app_discount_prices.sql
supabase/migrations/20260828090000_harden_public_access.sql
supabase/migrations/20260828092000_price_publication_gate.sql
supabase/migrations/20260828093000_current_price_view.sql
supabase/migrations/20260905180235_structured_catalog.sql
supabase/migrations/20260905181351_enforce_catalog_publication.sql
```

In Supabase:

1. Project Settings
2. Integrations
3. GitHub Integration autorisieren
4. Repository `HamidK193/Preisfuchs` auswaehlen
5. Working directory: `.`
6. Integration aktivieren

Fuer den allerersten Test ist der SQL Editor trotzdem oft schneller und
leichter zu kontrollieren.

## 3. Lokale `.env` anlegen

Im Projektordner `A:\Codex\Preisfuchs` eine Datei `.env` erstellen:

```text
SUPABASE_URL=https://DEIN-PROJEKT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=DEIN_SERVICE_ROLE_KEY
SUPABASE_ANON_KEY=DEIN_OEFFENTLICHER_ANON_KEY
```

Wichtig: Den `SERVICE_ROLE_KEY` nicht in Git committen. `.env` ist bereits in
`.gitignore`.

## 4. Verbindung testen

```powershell
cd A:\Codex\Preisfuchs
uv --cache-dir .uv-cache run --python 3.12 --with-requirements backend/jobs/requirements.txt python backend/jobs/test_supabase_connection.py
```

Erwartete Ausgabe:

```text
Supabase connection OK
products rows: 0
retailers rows: 5
schema: app discounts + publication gate + current-price view OK
anon security: raw payload and update runs denied
```

Der Test beendet sich absichtlich mit `Supabase schema is outdated`, wenn die
eingecheckten Rabatt-, Veröffentlichungs- oder View-Migrationen noch fehlen.

## 5. Seed- und Update-Job testen

```powershell
uv --cache-dir .uv-cache run --python 3.12 --with-requirements backend/jobs/requirements.txt python backend/jobs/price_update_job.py
```

Der Job schreibt die Standard-Produkte in `products`. Für drei exakt geprüfte
Produkte sind erste Barcodes hinterlegt. Der aktuelle Open-Prices-Dry-Run findet
4 offene Beobachtungen; sie stammen aus 2025 und werden deshalb in der App als
möglicherweise veraltet gekennzeichnet.

## 6. GitHub-Secrets setzen

Im privaten GitHub-Repo:

1. Settings
2. Secrets and variables
3. Actions
4. New repository secret

Eintragen:

```text
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
```

Danach kann `.github/workflows/daily-price-update.yml` taeglich laufen.

## 7. Sicherheitspruefung nach Migrationen

- `anon` und `authenticated` duerfen Katalog- und freigegebene Preisspalten
  lesen, aber nichts schreiben.
- `raw_payload` ist fuer Browserrollen nicht lesbar.
- `update_runs` besitzt RLS und keine Client-Policy.
- Nur der serverseitige `SUPABASE_SERVICE_ROLE_KEY` darf Produkte,
  Preisbeobachtungen und Update-Laeufe schreiben.
- Der Service-Role-Key darf nie als `VITE_*`-Variable oder im iOS-Bundle
  landen.

Die Migrationen zuerst in einer Staging-/Preview-Umgebung ausrollen. Danach
Supabase Security Advisors sowie echte anon-, authenticated- und
service-role-Anfragen prüfen, bevor dieselben Migrationen produktiv laufen.

## 8. Anmeldung mit Google und Apple

Website und App nutzen dasselbe Supabase-Konto. Ein Knopf erscheint nur, wenn der Anbieter in
Supabase eingeschaltet ist (öffentliche Einstellungen `/auth/v1/settings`). Apple im Browser
(Website, Android) erscheint zusätzlich erst, wenn `APPLE_BROWSER_LOGIN_READY` in
`web/src/auth.ts` und `mobile/src/constants/app.ts` auf `true` steht.

### Google (läuft)

- Google Cloud, Projekt „Preisfuchs“: Web-Client „Preisfuchs Supabase (Web)“ mit der
  Weiterleitung `https://eanggjsdpjjskqycvknx.supabase.co/auth/v1/callback`, der iOS-Client und
  „Korblo Android (Play)“ mit `de.korblo.app` und dem SHA-1 der Play-App-Signatur.
- Supabase → Authentication → Providers → Google: Web- und iOS-Client-ID (Web zuerst), Secret vom
  Web-Client, „Skip nonce checks“ an.
- Die Zielgruppe ist seit 15.12.2026 **„In Produktion“**. Das Überprüfungscenter bestätigte am
  30.12.2026, dass für den konfigurierten Datenzugriff keine weitere Prüfung erforderlich ist.
- Android versucht im Play-Build zuerst die native Google-Anmeldung. Schlägt das Google-SDK fehl,
  öffnet Android die Anmeldung im Browser. Die Website verwendet ebenfalls den Browser.
- In Google Auth Platform → Branding sind **Korblo**, das Logo und **`hallo@korblo.de`** als
  Nutzersupport-Adresse hinterlegt. Laut Überprüfungscenter ist das Branding noch unveröffentlicht.
  Für die Anzeige von Name und Logo braucht es die Markenprüfung und die anschließende Veröffentlichung.
  Vor der Prüfung die freigegebene URL der Nutzungsbedingungen ergänzen und den Nachweis der
  autorisierten Domains prüfen. [Google-Branding](https://support.google.com/cloud/answer/15549049)

#### Vorbereitung der Google-Markenprüfung (30.12.2026)

- Die Nutzungsbedingungen und der Datenschutzhinweis zur von Google übermittelten Profilbild-URL
  liegen als lokale Web-Entwürfe bis zur Betreiberfreigabe vor. Nach Veröffentlichung
  `https://korblo.de/agb/` und `https://korblo.de/datenschutz/` ohne Anmeldung aufrufen und die
  Links auf der Startseite prüfen. Danach die gültige URL der Nutzungsbedingungen im Branding
  hinterlegen. `/agb/` lieferte bei der Vorbereitung HTTP 404.
- Die Inhaberschaft der Domain-Property `korblo.de` ist im Entwicklerkonto noch offen. Der manuelle
  TXT-Dialog in der Google Search Console ist vorbereitet. Zum Eintragen des TXT-Nachweises ist
  die Anmeldung in Cloudflare nötig. Anschließend die Inhaberschaft im Entwicklerkonto bestätigen.
- Den Domainnachweis für die aktuelle Supabase-Weiterleitung vor der Markenprüfung klären. Der
  Besitz der Supabase-Projektdomain ist im Entwicklerkonto noch nicht bestätigt.
  [Google-Anleitung zur Domainprüfung](https://support.google.com/cloud/answer/13804266)

### Apple auf dem iPhone (nativ, auch in Expo Go)

Gilt für die Expo-App, wenn sie auf dem iPhone läuft (Expo Go zum Testen), und seit 13.12.2026 auch für die
SwiftUI-App im App Store (`ios/`, ab Build 1.0.1 (3)): Sie meldet mit Apple (nativ, `signInWithIdToken` mit Nonce),
Google (Anmeldefenster des Systems, `signInWithOAuth`, Rücksprung `korblo://auth/callback`) oder E-Mail-Code an.
Beide Apps haben dieselbe Bundle-ID `de.korblo.app`. Die Fähigkeit „Sign in with Apple“ an der App-ID schaltet der
Workflow „iOS App-ID capabilities“ ein (am 13.12.2026 geschehen).

Braucht kein eigenes Apple-Developer-Konto und kein Secret, nur die Bundle-IDs als Client IDs:

1. In `supabase/auth-config.json` stehen unter `providers.apple` die Client IDs
   `host.exp.Exponent` (Expo Go, nur zum Testen) und `de.korblo.app`.
2. Actions → „Supabase auth config“ → `plan` mit `providers`, prüfen, dann `apply`.
3. Vor dem Start: `host.exp.Exponent` entfernen.

Im eigenen Build setzt `app.json` (`usesAppleSignIn`, Plugin `expo-apple-authentication`) die
Berechtigung; in App Store Connect muss die App-ID „Sign in with Apple“ haben.

### Apple im Browser (Website, Android): erst mit Apple-Developer-Konto

1. Apple Developer → Identifiers → **Services ID** anlegen (z. B. `de.korblo.web`), „Sign in with
   Apple“ an, Domain `eanggjsdpjjskqycvknx.supabase.co`, Return URL
   `https://eanggjsdpjjskqycvknx.supabase.co/auth/v1/callback`.
2. Keys → neuen Schlüssel mit „Sign in with Apple“, `.p8` laden (in den Passwortmanager).
3. Aus Team-ID, Key-ID, Services-ID und `.p8` das Client-Secret (JWT) erzeugen und in Supabase
   → Providers → Apple → „Secret Key (for OAuth)“ eintragen. **Das Secret läuft nach höchstens
   6 Monaten ab** und muss dann neu erzeugt werden (Termin eintragen).
4. Services-ID in `supabase/auth-config.json` als **erste** Client ID eintragen, Workflow
   `plan`/`apply`.
5. `APPLE_BROWSER_LOGIN_READY` in Website und App auf `true` setzen.

### Hinweise

- Preismeldungen: Die Android-App zeigt dort nur das E-Mail-Feld. Die iPhone-App bietet seit 13.12.2026 auch
  Apple und Google an; der Server verlangt nur ein nicht anonymes Konto, und die Adressen von Apple und Google
  gelten als bestätigt.
- Apple-Pflicht: Bietet die iPhone-App Google-Login an, muss sie auch „Mit Apple anmelden“
  anbieten (App-Store-Richtlinie 4.8). Das ist mit dem nativen Apple-Feld erfüllt.
- Erlaubte Rücksprünge (`supabase/auth-config.json`): `https://korblo.de/**` und `korblo://**`.
  Die iPhone-App springt immer über `korblo://auth/callback` zurück, auch in Expo Go.
- **Keine Rechner-IP in Rücksprüngen:** Cloudflare vor Supabase blockiert Anfragen, deren
  `redirect_to` eine Tailscale-IP enthält (`exp://100.x.x.x:8081/…` → „Sorry, you have been
  blocked“, getestet 08.12.2026). Android in Expo Go bräuchte `exp://**` auf der Liste und eine
  LAN-IP; bewusst noch nicht freigegeben.

## 9. Eigene Anmelde-Adresse `auth.korblo.de` (nach Supabase Pro)

Entschieden am 08.12.2026, sobald Supabase Pro gebucht ist. Am 30.12.2026 führt der Browser-Login
weiter über `eanggjsdpjjskqycvknx.supabase.co`. Das Add-on „Custom Domain“ kostet 10 USD pro Monat
zusätzlich zum kostenpflichtigen Supabase-Tarif. Nach Freigabe der Kosten in dieser Reihenfolge
einrichten. [Supabase-Preise](https://supabase.com/docs/guides/platform/manage-your-usage/custom-domains)

1. In Supabase unter Project Settings → Custom Domains `auth.korblo.de` vorbereiten.
2. In [Cloudflare](CLOUDFLARE.md) `auth` als **CNAME** auf `eanggjsdpjjskqycvknx.supabase.co` setzen
   und die von Supabase angezeigten **TXT**-Einträge ergänzen. Für den CNAME „Nur DNS“ wählen.
   Warten, bis Supabase das Zertifikat meldet.
3. Vor der Aktivierung in Google Cloud → Clients beim Web-Client die Weiterleitung
   `https://auth.korblo.de/auth/v1/callback` zusätzlich eintragen. Bei weiteren aktiven Browser-Anbietern
   ebenfalls die neue Weiterleitung hinzufügen. Die bisherigen Weiterleitungen für den Rückweg behalten.
4. Domain in Supabase aktivieren. Supabase startet neue OAuth-Anmeldungen sofort mit der neuen
   Weiterleitung. Die bisherige Supabase-Projektadresse bedient vorhandene Clients weiter.
5. Den Google-Login mit einem bestehenden Testkonto auf Website, iPhone und dem Play-Build prüfen.
   Für den Play-Build auch den Browser-Rückfall prüfen, soweit er auftritt. Ist ein weiterer
   Browser-Anbieter aktiv, seinen Einstieg und Rücksprung mitprüfen. Die App-Builds können ihre
   vorhandene Projektadresse für diese Abnahme verwenden.

[Supabase-Anleitung zur Domain-Aktivierung](https://supabase.com/docs/guides/platform/custom-domains)
