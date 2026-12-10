# Cloudflare vor korblo.de

Stand: 10.12.2026, **eingerichtet und aktiv seit 10.12.2026** (Nameserver `algin.ns.cloudflare.com`,
`maya.ns.cloudflare.com`). Warum: GitHub Pages kann keine eigenen HTTP-Header setzen. Der ZAP-Scan
(`.github/workflows/security.yml`) meldet deshalb fehlende Sicherheits-Header (HSTS, Schutz vor
Einbetten in fremde Seiten, `nosniff`, Permissions-Policy). Cloudflare (kostenlos) sitzt davor
und ergänzt sie. Die Website selbst bleibt bei GitHub Pages, E-Mail bleibt bei IONOS und Brevo.

Kosten: keine (Free-Plan). Die Domain bleibt bei IONOS registriert; nur die Nameserver wechseln.

## Schritte für den Betreiber

1. **Konto und Domain:** dash.cloudflare.com/sign-up → anmelden → „Add a domain“ → `korblo.de` →
   Plan **Free**. Cloudflare liest die DNS-Einträge ein; „Continue“. Am Ende zeigt Cloudflare
   **zwei Nameserver** (z. B. `xxx.ns.cloudflare.com`). Noch nicht bei IONOS eintragen.
2. **API-Token:** Profil (rechts oben) → API Tokens → Create Token → „Create Custom Token“:
   - Name: `Korblo Setup`
   - Berechtigungen: Zone → **Zone** → Read; Zone → **DNS** → Edit; Zone → **Zone Settings** → Edit;
     Zone → **Transform Rules** → Edit
   - Zone Resources: Include → Specific zone → `korblo.de`
   - „Continue to summary“ → „Create Token“. Den Token **nicht** in den Chat kopieren, sondern auf dem
     Linux-Rechner speichern:

     ```bash
     mkdir -p ~/.config/korblo && nano ~/.config/korblo/cloudflare-token   # einfügen, speichern
     chmod 600 ~/.config/korblo/cloudflare-token
     ```

3. **Einrichten lassen:** `python3 scripts/cloudflare_setup.py` (prüft) und danach mit `--apply`
   (legt fehlende DNS-Einträge an, Website über Cloudflare, E-Mail-Einträge nur DNS, SSL „Full“,
   HTTPS erzwingen, Sicherheits-Header). Das kann Claude übernehmen, sobald der Token liegt.
4. **Nameserver bei IONOS:** ionos.de → Domains & SSL → `korblo.de` → Nameserver → „Andere
   Nameserver verwenden“ → die zwei Cloudflare-Nameserver aus Schritt 1 eintragen, die IONOS-
   Nameserver entfernen → speichern. Wirksam meist nach Minuten, spätestens nach 24 Stunden;
   Cloudflare schickt eine E-Mail, wenn die Domain aktiv ist.
5. **Prüfen:** `python3 scripts/cloudflare_setup.py` meldet „Status active“; Website, Login und
   E-Mail (an support@korblo.de schreiben, eine Supabase-Code-Mail anfordern) testen; danach
   Actions → Security → Run workflow: der ZAP-Scan sollte die Header nicht mehr melden.

## Erfahrung beim Umzug (10.12.2026)

- DENIC übernahm die Nameserver nach 2 Minuten, Cloudflare war nach 4 Minuten aktiv.
- Direkt nach der Aktivierung hatte Cloudflare noch **kein Zertifikat** für korblo.de; HTTPS über den
  Proxy brach mit „handshake failure“ ab. Abhilfe: Website-Einträge kurz auf „nur DNS“ stellen (dann
  liefert GitHub direkt), auf das Zertifikat warten (hier 4 Minuten), danach `--apply` erneut
  ausführen. Bei einem künftigen Umzug die Einträge erst nach dem Zertifikat auf Proxy stellen.
- Der API-Token „Korblo Setup“ läuft am 17.12.2026 ab. Für spätere Änderungen einen neuen anlegen.

## DNS-Bestand (IONOS, 10.12.2026)

| Name | Typ | Ziel | Cloudflare |
|---|---|---|---|
| `korblo.de` | A ×4 / AAAA ×4 | GitHub Pages (185.199.108–111.153, 2606:50c0:8000–8003::153) | Proxy |
| `www` | CNAME | `hamidk193.github.io` | Proxy |
| `korblo.de` | MX | `mx00.ionos.de`, `mx01.ionos.de` (10) | nur DNS |
| `korblo.de` | TXT | SPF `v=spf1 include:_spf-eu.ionos.com ~all`, `brevo-code:…` | nur DNS |
| `_dmarc` | TXT | `v=DMARC1; p=none; rua=mailto:rua@dmarc.brevo.com` | nur DNS |
| `brevo1/brevo2._domainkey` | CNAME | `b1/b2.korblo-de.dkim.brevo.com` | nur DNS |
| `s1-ionos/s2-ionos._domainkey` | CNAME | `s1/s2.dkim.ionos.com` | nur DNS |
| `autodiscover` | CNAME | `adsredir.ionos.info` | nur DNS |
| `_github-pages-challenge-hamidk193` | TXT | Bestätigung der Domain bei GitHub | nur DNS |

`_domainconnect` (IONOS-Komfortfunktion) wird nicht übernommen. Später `auth.korblo.de` für
Supabase (nach Supabase Pro) als CNAME **nur DNS** anlegen.

## Rückweg

Bei Problemen bei IONOS wieder „IONOS-Nameserver verwenden“ wählen; die Einträge dort bleiben
erhalten. HSTS ist ohne `includeSubDomains`/`preload` gesetzt, GitHub Pages liefert ebenfalls HTTPS.
