# Recherche: Repositories, Skills, Memory und Security

Stand: 2026-08-28. Geprüft wurden GitHub, skills.sh, Reddit und X. Sterne und
Installationszahlen sind nur Aktivitätssignale, keine Sicherheitsgarantie.

## Direkt übernommen

- Die bereits lokal vorhandenen Skills `frontend-design`,
  `web-design-guidelines`, `verification-before-completion` und der offizielle
  Supabase-Skill decken Gestaltung, Accessibility, Verifikation und Datenbank-
  Regeln ab. Es wurden keine ungeprüften Skill-Pakete massenhaft installiert.
- [Vitest](https://github.com/vitest-dev/vitest) testet die ausgelagerte
  Preis-, Rabatt- und Warenkorblogik. Nach Installation wurde ein npm-Audit
  ausgeführt und alle gemeldeten Schwachstellen durch kompatible Updates
  behoben.
- [uv](https://github.com/astral-sh/uv) stellt lokal reproduzierbar Python 3.12
  bereit, ohne die kaputte Windows-Python-Verknüpfung zu verwenden.
- Die Sicherheitsbasis folgt
  [OWASP Secure Agent Playbook](https://github.com/OWASP/secure-agent-playbook),
  [OWASP MASVS](https://github.com/OWASP/masvs), den offiziellen
  [Supabase-RLS-Regeln](https://supabase.com/docs/guides/database/postgres/row-level-security)
  und GitHubs Hinweisen zu minimalen Workflow-Rechten und SHA-Pinning.
- Dependabot überwacht npm, pip und GitHub Actions. Repository-Secrets werden
  nicht in Clients verwendet; `raw_payload` und `update_runs` sind nicht für
  Browserrollen freigegeben.

## Daten- und Produktreferenzen

- [Open Prices](https://github.com/openfoodfacts/open-prices) bleibt die erste
  offene Preisquelle. Sein Modell aus Preis, Produkt, Ort und Nachweis passt zu
  Preisfuchs. Die Daten stehen unter ODbL; nicht frei weitergebbare Daten dürfen
  nicht in denselben offenen Datenbestand gemischt werden.
- [KorbKlar](https://github.com/lesecuritae/KorbKlar) ist eine nützliche kleine
  Architektur-Referenz für deutsche Angebote, Grundpreise, Loyalty-Preise,
  Caching und Tests. Wegen geringer Projektreife wird kein Code ungeprüft
  übernommen.
- [Deazl](https://github.com/Clement-Muth/deazl) zeigt kollaborative Listen und
  Barcode-Flows, ist aber archiviert und daher nur eine UX-Referenz.
- Inoffizielle Lidl-/EDEKA-Login-APIs und Browser-Automationen werden nicht
  integriert. Offizielle Bedingungen zeigen, dass Coupons Aktivierung,
  Kundenkonto, Lieblingsmarkt oder Personalisierung voraussetzen können:
  [Lidl Plus](https://www.lidl.de/c/lidl-plus-teilnahmebedingungen/s10005289),
  [EDEKA App](https://www.edeka.de/services/edeka-app/).

## Token- und Memory-Entscheidungen

- Projektwissen bleibt kuratiert in `AGENTS.md`, `memory.md`, Plan- und
  Entscheidungsdokumenten. Gezielte `rg`-/Symbolsuche ist für dieses noch kleine
  Repository günstiger als ein dauerhaft laufender Memory-Dienst.
- [Repomix](https://github.com/yamadashy/repomix) ist MIT-lizenziert und kann
  mit Secret-Scan, Kompression und Token-Budget für einen externen Modell-
  Handoff sinnvoll sein. Für den normalen agentischen Projektzugriff bringt es
  aktuell wenig zusätzlichen Nutzen; diese gemischte Erfahrung findet sich
  auch in der [Reddit-Diskussion](https://www.reddit.com/r/ChatGPTCoding/comments/1lzmicv/is_repomix_useful/).
- [Serena](https://github.com/oraios/serena) bietet symbolgenaue LSP-Suche und
  kann bei einer deutlich größeren Codebasis Credits sparen. Reddit-Berichte
  sind gemischt: [guter Fokus bei großen Codebasen](https://www.reddit.com/r/ClaudeAI/comments/1l42cn6/claude_and_serena_mcp_a_dream_team_for_coding/),
  aber auch [zusätzliche Latenz und Tool-Overhead](https://www.reddit.com/r/ClaudeAI/comments/1lrfasa/am_i_the_only_who_is_not_finding_any_value_in/).
  Deshalb noch nicht integrieren.
- [claude-mem](https://github.com/thedotmack/claude-mem) ist funktionsreich,
  wird auf diesem Windows-Arbeitsplatz aber nicht aktiviert. Aktuelle offene
  Issues berichten über [hängende Prozesse/Ports](https://github.com/thedotmack/claude-mem/issues/2926),
  [Speicherverbrauch](https://github.com/thedotmack/claude-mem/issues/3073) und
  [weitere Windows-Prozesslecks](https://github.com/thedotmack/claude-mem/issues/3248).
  Eine kritische [X-Erfahrung](https://x.com/b_azarkhalili/status/2009319370884059231)
  war allein nicht maßgeblich, wurde aber durch die aktuellen GitHub-Issues
  technisch plausibel.
- Allgemeine Reddit-Erfahrungen sprechen für kuratierte, menschenlesbare
  Langzeit-Memory statt unbegrenztem Log-Sammeln:
  [Diskussion zu persistentem Memory](https://www.reddit.com/r/ClaudeAI/comments/1s985ug/i_built_a_persistent_memory_layer_for_claude_and/).

## Store-Richtlinien und Sicherheit (Recherche 10.12.2026)

Anlass: erster Google-Play-Test (Android) und spätere App-Store-Prüfung. Geprüft auf GitHub
(Sterne, Lizenz, letzte Aktivität am 10.12.2026), skills.sh und X. Zu den Store-Skills gibt es
kaum belastbare Erfahrungsberichte; ihre Regel-Stände können veralten. Ergebnisse sind eine
Vorprüfung, keine Zusage von Apple oder Google.

**Store-Richtlinien (erste Wahl: offizielle Quellen)**

| Projekt | Lizenz | Zweck | Bewertung |
|---|---|---|---|
| [android/skills](https://github.com/android/skills) → `play/play-policy-insights` | Apache-2.0, offiziell Google | Data safety, Demo-Login für Prüfer, eingeschränkte Berechtigungen | in `.claude/skills/` |
| [expo/skills](https://github.com/expo/skills) | MIT, offiziell Expo | Expo-Bau, Upgrades, Router, native UI | in `.claude/skills/` |
| [devsemih/appstore-review-skill](https://github.com/devsemih/appstore-review-skill) | MIT, klein | `/playstore-review`, `/appstore-review`, prüft `.aab`/`.ipa` | einmalig vor Einreichung, Funde gegen offizielle Seiten prüfen |
| [RevylAI/greenlight](https://github.com/RevylAI/greenlight) | MIT | Go-Scanner für App-Store-Regeln (iOS) | später für `ios/` |
| [mjmirza/app-store-compliance](https://github.com/mjmirza/app-store-compliance) | eigene Lizenz (nicht OSI) | große Ablehnungs-Sammlung | nur lesen, nicht einbinden |

**Sicherheit** – umgesetzt in `.github/workflows/security.yml` (montags und manuell)

| Projekt | Lizenz | Zweck | Bewertung |
|---|---|---|---|
| [Semgrep CE](https://github.com/semgrep/semgrep) | LGPL-2.1 | Code-Analyse für `web/`, `mobile/`, `backend/`; CodeQL braucht bei privaten Repos ein Bezahlabo (seit 08.12.2026 abgeschaltet) | eingebaut |
| [gitleaks](https://github.com/gitleaks/gitleaks) | MIT | Schlüssel in der Git-Historie finden | eingebaut |
| [osv-scanner](https://github.com/google/osv-scanner) | Apache-2.0 | bekannte Lücken in npm/pip-Paketen, auch `mobile/` | eingebaut |
| [zizmor](https://github.com/zizmorcore/zizmor) | MIT | Fehlkonfigurationen in GitHub-Workflows | eingebaut |
| [zaproxy/action-baseline](https://github.com/zaproxy/action-baseline) | Apache-2.0 | passiver Scan von korblo.de (Header, CSP, Cookies) | eingebaut |
| Supabase `db advisors` / [splinter](https://github.com/supabase/splinter) | PostgreSQL | Security Advisor: RLS, offene Funktionen | eingebaut (Management-API) |
| [MobSF](https://github.com/MobSF/Mobile-Security-Framework-MobSF) | GPL-3.0 (nur als Werkzeug) | statische Prüfung von `.aab`/`.ipa` | vor jedem Store-Release per Docker |
| [trailofbits/skills](https://github.com/trailofbits/skills) | CC-BY-SA-4.0 | Audit-Skills für Claude Code | einzelne Skills nach Durchsicht, nicht ganzes Paket |

## Später erneut prüfen

- [Gitleaks](https://github.com/gitleaks/gitleaks) als gepinnte CLI für lokale
  Secret-Scans. Die separate Action-Lizenz muss vor Einsatz im Organisations-
  Repository geprüft werden.
- [OSV-Scanner](https://github.com/google/osv-scanner) für Python-/npm-
  Abhängigkeiten und [zizmor](https://github.com/zizmorcore/zizmor) für
  GitHub-Actions-Fehlkonfigurationen.
- [Playwright](https://github.com/microsoft/playwright) als feste E2E-
  Abhängigkeit, sobald mehr als der aktuelle Smoke-Test benötigt wird.
- Serena erst dann, wenn Symbolsuche in der gewachsenen Swift-/TypeScript-
  Codebasis messbar Zeit oder Tokens spart.

## Ausschlusskriterien

Nicht übernommen werden Pakete ohne klare Lizenz, ungewartete Mini-Repositories,
Tools mit globalen Konfigurationsänderungen ohne klaren Mehrwert, Skills mit
erzwungener Mehragenten-Ausführung sowie Scraper oder Reverse-Engineering-
Adapter für geschützte Händlerkonten.

## iPhone-App: Sicherheit und App-Store-Prüfung (11.12.2026)

Gratis, auf Linux lauffähig (Mac-Minuten zählen im privaten Repo zehnfach, CodeQL braucht ein Bezahlabo).

| Werkzeug | Lizenz, Version | Entscheidung |
|---|---|---|
| [mobsfscan](https://github.com/MobSF/mobsfscan) | LGPL-3.0, 1.2.0 (14.11.2026) | **eingebaut** (`security.yml`, Job `ios`): Swift-Regeln, Info.plist/ATS |
| [osv-scanner](https://github.com/google/osv-scanner) Swift-Plugin | Apache-2.0, 2.7.1 | **eingebaut**: Package.resolved wird im Swift-Container erzeugt (liegt nicht im Repo) |
| Eigenes Skript `ios/scripts/check_privacy_manifest.py` | – | **eingebaut**: Mac-Werkzeuge (stelabouras/privacy-manifest, crasowas/app_privacy_manifest_fixer) laufen nicht auf Linux bzw. sind seit 2024/2025 still |
| [safaiyeh/app-store-review-skill](https://github.com/safaiyeh/app-store-review-skill) | MIT, 1.5.0 (17.10.2026) | **übernommen** nach `.claude/skills/app-store-review`; Alternativen CharlesWiltgen/Axiom (MIT) und dpearson2699/swift-ios-skills (PolyForm, nicht frei) |
| [fastlane precheck](https://docs.fastlane.tools/actions/precheck/) | MIT, 2.242.0 | später: prüft Store-Texte (Wörter wie „Android“, Platzhalter, Links); In-App-Käufe nicht mit API-Schlüssel |
| [MobSF](https://github.com/MobSF/Mobile-Security-Framework-MobSF) Docker auf der `.ipa` | GPL-3.0, 4.7.1 | später: braucht die exportierte `.ipa` als Artefakt; viel Rauschen, vor Releases von Hand |
| SwiftLint 0.65.1, Semgrep `p/swift` | MIT / – | ausgelassen: Codestil statt Sicherheit bzw. nur 2 Regeln (mobsfscan deckt mehr ab) |
