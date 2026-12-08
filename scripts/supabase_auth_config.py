"""Supabase-Auth-Einstellungen (Site URL, Redirect-URLs, SMTP, Mail-Vorlagen, Anbieter) per Management API setzen.

Läuft im Workflow `.github/workflows/supabase-auth-config.yml`.

Umgebung:
  SUPABASE_ACCESS_TOKEN  persönlicher Supabase-Token (Pflicht)
  PROJECT_REF            Projekt-Kennung (Pflicht)
  MODE                   plan (nur anzeigen) oder apply (ändern)
  PARTS                  urls, smtp, templates, providers oder all
  SMTP_USER, SMTP_PASS   nur für smtp; fehlen sie, wird SMTP übersprungen
  CONFIG                 Pfad zur Soll-Datei (Standard: supabase/auth-config.json)

Redirect-URLs werden nur ergänzt bzw. gezielt entfernt, nie komplett ersetzt,
damit bestehende App-Redirects (z. B. Expo, Google-Login) erhalten bleiben.
Das SMTP-Passwort wird nie ausgegeben.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request

API = "https://api.supabase.com/v1/projects/{ref}/config/auth"
# Zugangsdaten nie in Action-Logs ausgeben.
SECRET_KEYS = {"smtp_pass", "smtp_user"}


def call(method: str, url: str, token: str, body: dict | None = None) -> dict:
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", f"Bearer {token}")
    req.add_header("Content-Type", "application/json")
    req.add_header("User-Agent", "korblo-ops")
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read() or b"{}")
    except urllib.error.HTTPError as err:
        detail = err.read().decode(errors="replace")[:500]
        sys.exit(f"::error::Supabase API {method} antwortet {err.code}: {detail}")


def split_urls(value: str | None) -> list[str]:
    return [u.strip() for u in (value or "").split(",") if u.strip()]


def show(value: object, key: str) -> str:
    if key in SECRET_KEYS or key.endswith("_secret"):
        return "(gesetzt)" if value else "(leer)"
    if key.endswith("_content"):
        return f"({len(value or '')} Zeichen HTML)"
    return json.dumps(value, ensure_ascii=False)


def desired_changes(current: dict, cfg: dict, parts: str) -> tuple[dict, list[str]]:
    changes: dict = {}
    notes: list[str] = []

    if parts in ("urls", "all"):
        if current.get("site_url") != cfg["site_url"]:
            changes["site_url"] = cfg["site_url"]
        urls = split_urls(current.get("uri_allow_list"))
        new = [u for u in urls if u not in cfg.get("redirect_urls_remove", [])]
        new += [u for u in cfg.get("redirect_urls_add", []) if u not in new]
        if new != urls:
            changes["uri_allow_list"] = ",".join(new)

    if parts in ("smtp", "all"):
        user = os.environ.get("SMTP_USER", "").strip()
        password = os.environ.get("SMTP_PASS", "")
        if not user or not password:
            notes.append("SMTP übersprungen: Secrets SMTP_USER und/oder SMTP_PASS fehlen.")
        else:
            smtp = cfg["smtp"]
            want = {
                "smtp_host": smtp["host"],
                "smtp_port": str(smtp["port"]),
                "smtp_user": user,
                "smtp_admin_email": smtp["sender_email"],
                "smtp_sender_name": smtp["sender_name"],
            }
            for key, value in want.items():
                if str(current.get(key) or "") != value:
                    changes[key] = value
            limit = smtp.get("rate_limit_per_hour")
            if limit and current.get("rate_limit_email_sent") != limit:
                # Mails pro Stunde; mit eigenem SMTP frei wählbar.
                changes["rate_limit_email_sent"] = limit
            # Das Passwort ist über die API nicht lesbar; immer mitschicken.
            changes["smtp_pass"] = password
    if parts in ("templates", "all"):
        for kind, tpl in cfg.get("templates", {}).items():
            with open(tpl["file"], encoding="utf-8") as fh:
                content = fh.read()
            subject_key = f"mailer_subjects_{kind}"
            content_key = f"mailer_templates_{kind}_content"
            if current.get(subject_key) != tpl["subject"]:
                changes[subject_key] = tpl["subject"]
            if current.get(content_key) != content:
                changes[content_key] = content
    if parts in ("providers", "all"):
        for name, provider in cfg.get("providers", {}).items():
            if name.startswith("_"):
                continue
            enabled_key = f"external_{name}_enabled"
            if bool(current.get(enabled_key)) != bool(provider["enabled"]):
                changes[enabled_key] = bool(provider["enabled"])
            # Mehrere Client IDs kommagetrennt; bei Apple steht eine Services-ID (Browser-Weg) vorn.
            ids = ",".join(provider.get("client_ids", []))
            if ids and (current.get(f"external_{name}_client_id") or "") != ids:
                changes[f"external_{name}_client_id"] = ids
    return changes, notes


def provider_lines(current: dict) -> list[str]:
    # Aktuelle Anbieter-Einstellungen ohne Geheimnisse, damit der Plan zeigt, was schon da ist.
    lines = ["- Anbieter jetzt:"]
    for name in ("google", "apple"):
        keys = sorted(k for k in current if k.startswith(f"external_{name}_"))
        shown = [f"`{k.removeprefix('external_')}` = {show(current.get(k), k)}" for k in keys]
        lines.append(f"  - {name}: " + ("; ".join(shown) if shown else "(keine Felder)"))
    return lines


def main() -> None:
    token = os.environ.get("SUPABASE_ACCESS_TOKEN", "")
    ref = os.environ.get("PROJECT_REF", "")
    mode = os.environ.get("MODE", "plan")
    parts = os.environ.get("PARTS", "all")
    if not token or not ref:
        sys.exit("::error::SUPABASE_ACCESS_TOKEN oder PROJECT_REF fehlt.")
    if mode not in ("plan", "apply") or parts not in ("urls", "smtp", "templates", "providers", "all"):
        sys.exit("::error::MODE muss plan/apply, PARTS urls/smtp/templates/providers/all sein.")

    with open(os.environ.get("CONFIG", "supabase/auth-config.json"), encoding="utf-8") as fh:
        cfg = json.load(fh)

    url = API.format(ref=ref)
    current = call("GET", url, token)
    changes, notes = desired_changes(current, cfg, parts)

    project = call("GET", f"https://api.supabase.com/v1/projects/{ref}", token)
    lines = [f"## Supabase Auth ({mode}, {parts})", ""]
    lines.append(f"- Projekt-Region: `{project.get('region')}`")
    lines.append(f"- Site URL jetzt: `{current.get('site_url')}`")
    lines.append("- Redirect-URLs jetzt:")
    lines += [f"  - `{u}`" for u in split_urls(current.get("uri_allow_list"))] or ["  - (keine)"]
    lines.append(f"- SMTP jetzt: Host `{current.get('smtp_host') or '-'}`, "
                 f"Absender `{current.get('smtp_admin_email') or '-'}`, "
                 f"max. {current.get('rate_limit_email_sent')} Mails/Stunde")
    if parts in ("providers", "all"):
        lines += provider_lines(current)
    lines.append("")
    if changes:
        lines.append("| Feld | jetzt | neu |")
        lines.append("| --- | --- | --- |")
        for key, value in changes.items():
            lines.append(f"| `{key}` | {show(current.get(key), key)} | {show(value, key)} |")
    else:
        lines.append("Keine Änderung nötig.")
    lines += [f"> {n}" for n in notes]

    if changes and mode == "apply":
        call("PATCH", url, token, changes)
        lines += ["", "**Angewendet.**"]
    elif changes:
        lines += ["", "Nur Plan. Zum Anwenden den Workflow mit `apply` starten."]

    text = "\n".join(lines)
    print(text)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as fh:
            fh.write(text + "\n")


if __name__ == "__main__":
    main()
