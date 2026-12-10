#!/usr/bin/env python3
"""Richtet korblo.de bei Cloudflare ein: DNS wie bei IONOS, Website über Cloudflare, Sicherheits-Header.

Ablauf und Hintergrund: docs/CLOUDFLARE.md. Ohne --apply wird nur geprüft und angezeigt, was sich
ändern würde. Der API-Token liegt in ~/.config/korblo/cloudflare-token (nie ins Repo, nie in den Chat).

  python3 scripts/cloudflare_setup.py            # prüfen
  python3 scripts/cloudflare_setup.py --apply    # einrichten
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

ZONE = "korblo.de"
TOKEN_FILE = Path.home() / ".config" / "korblo" / "cloudflare-token"
API = "https://api.cloudflare.com/client/v4"

# Stand bei IONOS am 10.12.2026 (dig). proxied=True: über Cloudflare (Website), sonst nur DNS.
RECORDS = [
    *({"type": "A", "name": ZONE, "content": ip, "proxied": True}
      for ip in ("185.199.108.153", "185.199.109.153", "185.199.110.153", "185.199.111.153")),
    *({"type": "AAAA", "name": ZONE, "content": ip, "proxied": True}
      for ip in ("2606:50c0:8000::153", "2606:50c0:8001::153", "2606:50c0:8002::153", "2606:50c0:8003::153")),
    {"type": "CNAME", "name": f"www.{ZONE}", "content": "hamidk193.github.io", "proxied": True},
    # E-Mail (IONOS-Postfach, Versand über Brevo): nie über Cloudflare leiten.
    {"type": "MX", "name": ZONE, "content": "mx00.ionos.de", "priority": 10, "proxied": False},
    {"type": "MX", "name": ZONE, "content": "mx01.ionos.de", "priority": 10, "proxied": False},
    {"type": "TXT", "name": ZONE, "content": "v=spf1 include:_spf-eu.ionos.com ~all", "proxied": False},
    {"type": "TXT", "name": ZONE, "content": "brevo-code:0d891370554166c8a38adbafc492b45a", "proxied": False},
    {"type": "TXT", "name": f"_dmarc.{ZONE}", "content": "v=DMARC1; p=none; rua=mailto:rua@dmarc.brevo.com", "proxied": False},
    {"type": "CNAME", "name": f"brevo1._domainkey.{ZONE}", "content": "b1.korblo-de.dkim.brevo.com", "proxied": False},
    {"type": "CNAME", "name": f"brevo2._domainkey.{ZONE}", "content": "b2.korblo-de.dkim.brevo.com", "proxied": False},
    {"type": "CNAME", "name": f"s1-ionos._domainkey.{ZONE}", "content": "s1.dkim.ionos.com", "proxied": False},
    {"type": "CNAME", "name": f"s2-ionos._domainkey.{ZONE}", "content": "s2.dkim.ionos.com", "proxied": False},
    {"type": "CNAME", "name": f"autodiscover.{ZONE}", "content": "adsredir.ionos.info", "proxied": False},
    # Bestätigung der Domain bei GitHub Pages.
    {"type": "TXT", "name": f"_github-pages-challenge-hamidk193.{ZONE}", "content": "47f935ccd1330eb1aa76babd6275e6", "proxied": False},
]

# GitHub Pages kann keine eigenen Header setzen; Cloudflare ergänzt sie (Funde des ZAP-Scans, security.yml).
# HSTS ohne includeSubDomains und ohne preload, damit Mail-Subdomains und ein Rückweg zu GitHub Pages offen bleiben.
HEADERS = {
    "Strict-Transport-Security": "max-age=15552000",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": "frame-ancestors 'none'",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "geolocation=(self), camera=(self), microphone=(), payment=(), usb=(), interest-cohort=()",
    "Cross-Origin-Opener-Policy": "same-origin",
}

SETTINGS = {
    "ssl": "full",  # GitHub Pages hat ein eigenes Zertifikat; "full" bleibt auch bei dessen Erneuerung stabil.
    "always_use_https": "on",
    "min_tls_version": "1.2",
    "automatic_https_rewrites": "on",
}


def call(token: str, method: str, path: str, body: dict | list | None = None) -> dict:
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(f"{API}{path}", data=data, method=method, headers={
        "Authorization": f"Bearer {token}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        detail = error.read().decode(errors="replace")[:500]
        raise SystemExit(f"Cloudflare-API {method} {path}: HTTP {error.code} {detail}") from None


def norm(value: str) -> str:
    return value.rstrip(".").strip('"').lower()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--apply", action="store_true", help="Änderungen wirklich vornehmen")
    args = parser.parse_args()
    if not TOKEN_FILE.exists():
        raise SystemExit(f"Token fehlt: {TOKEN_FILE} (siehe docs/CLOUDFLARE.md, Schritt 2)")
    token = TOKEN_FILE.read_text().strip()
    act = "ändere" if args.apply else "würde ändern"

    zones = call(token, "GET", f"/zones?name={ZONE}")["result"]
    if not zones:
        raise SystemExit(f"{ZONE} ist in diesem Cloudflare-Konto nicht angelegt (docs/CLOUDFLARE.md, Schritt 1).")
    zone = zones[0]
    zid = zone["id"]
    print(f"Zone {ZONE}: Status {zone['status']}, Nameserver {', '.join(zone.get('name_servers', []))}")

    existing = call(token, "GET", f"/zones/{zid}/dns_records?per_page=500")["result"]
    for want in RECORDS:
        matches = [r for r in existing if r["type"] == want["type"] and norm(r["name"]) == norm(want["name"])
                   and norm(r["content"]) == norm(want["content"])]
        body = {k: want[k] for k in ("type", "name", "content", "priority") if k in want}
        if want["type"] in ("A", "AAAA", "CNAME"):
            body["proxied"] = want["proxied"]
        body["ttl"] = 1
        label = f"{want['type']:5} {want['name']} → {want['content']}"
        if not matches:
            print(f"  fehlt:  {label} – {act}")
            if args.apply:
                call(token, "POST", f"/zones/{zid}/dns_records", body)
        elif "proxied" in body and matches[0].get("proxied") != body["proxied"]:
            print(f"  Proxy:  {label} – {act} auf {'Cloudflare' if body['proxied'] else 'nur DNS'}")
            if args.apply:
                call(token, "PATCH", f"/zones/{zid}/dns_records/{matches[0]['id']}", {"proxied": body["proxied"]})
        else:
            print(f"  ok:     {label}")
    known = {(r["type"], norm(r["name"]), norm(r["content"])) for r in RECORDS}
    for record in existing:
        if (record["type"], norm(record["name"]), norm(record["content"])) not in known and record["type"] != "NS":
            print(f"  extra:  {record['type']:5} {record['name']} → {record['content']} (bleibt, bitte prüfen)")

    for key, value in SETTINGS.items():
        current = call(token, "GET", f"/zones/{zid}/settings/{key}")["result"]["value"]
        if current == value:
            print(f"  ok:     Einstellung {key} = {value}")
        else:
            print(f"  Einst.: {key} {current} → {value} – {act}")
            if args.apply:
                call(token, "PATCH", f"/zones/{zid}/settings/{key}", {"value": value})

    rule = {
        "description": "Korblo Sicherheits-Header (scripts/cloudflare_setup.py)",
        "expression": "true",
        "action": "rewrite",
        "action_parameters": {"headers": {name: {"operation": "set", "value": value} for name, value in HEADERS.items()}},
        "enabled": True,
    }
    print(f"  Header: {', '.join(HEADERS)} – {act if args.apply else 'würde setzen'}")
    if args.apply:
        call(token, "PUT", f"/zones/{zid}/rulesets/phases/http_response_headers_transform/entrypoint", {"rules": [rule]})

    if not args.apply:
        print("\nNur geprüft. Mit --apply einrichten.")
    elif zone["status"] != "active":
        print("\nEingerichtet. Aktiv wird es, sobald bei IONOS die Cloudflare-Nameserver eingetragen sind.")
    else:
        print("\nEingerichtet und aktiv.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
