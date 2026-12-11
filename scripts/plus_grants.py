"""Korblo-Plus-Freigaben ohne Abo pflegen (Tabelle public.plus_grants) über die Supabase Management API.

Läuft im Workflow `.github/workflows/plus-grants.yml`.

Umgebung:
  SUPABASE_ACCESS_TOKEN  persönlicher Supabase-Token (Pflicht)
  PROJECT_REF            Projekt-Kennung (Pflicht)
  MODE                   list, add, remove, testphase-an oder testphase-aus
  EMAIL                  für add/remove: E-Mail-Adresse des Kontos
  NOTE                   für add: kurze Notiz (z. B. „Betreiber“, „Tester“)
  VALID_UNTIL            für add und testphase-an: leer = unbefristet, sonst JJJJ-MM-TT
                         (gilt bis Tagesende, Berlin)

Testphase (public.plus_open_phase): solange sie an ist, hat jedes angemeldete Konto Plus.

Adressen erscheinen im Log nur gekürzt (ma***@gmail.com).
"""

from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.request

API = "https://api.supabase.com/v1/projects/{ref}/database/query"
EMAIL_RE = re.compile(r"^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
NOTE_RE = re.compile(r"^[\w .,:()/+\-äöüÄÖÜß]{0,80}$")


def mask(email: str) -> str:
    local, _, domain = email.partition("@")
    return f"{local[:2]}***@{domain}"


def literal(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def query(sql: str) -> list[dict]:
    token = os.environ.get("SUPABASE_ACCESS_TOKEN", "")
    ref = os.environ.get("PROJECT_REF", "")
    if not token or not ref:
        sys.exit("::error::SUPABASE_ACCESS_TOKEN oder PROJECT_REF fehlt.")
    req = urllib.request.Request(API.format(ref=ref), data=json.dumps({"query": sql}).encode(), method="POST")
    req.add_header("Authorization", f"Bearer {token}")
    req.add_header("Content-Type", "application/json")
    req.add_header("User-Agent", "korblo-ops")
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read() or b"[]")
    except urllib.error.HTTPError as err:
        detail = err.read().decode(errors="replace")[:500]
        sys.exit(f"::error::Supabase API antwortet {err.code}: {detail}")


def email_arg() -> str:
    email = os.environ.get("EMAIL", "").strip().lower()
    if not EMAIL_RE.match(email):
        sys.exit("::error::Bitte eine gültige E-Mail-Adresse angeben.")
    return email


def until_sql() -> tuple[str, str]:
    until = os.environ.get("VALID_UNTIL", "").strip()
    if until and not DATE_RE.match(until):
        sys.exit("::error::Gültig bis: leer lassen oder JJJJ-MM-TT.")
    sql = f"(({literal(until)}::date + 1)::timestamp at time zone 'Europe/Berlin')" if until else "null"
    return until, sql


def show_phase() -> None:
    rows = query("select enabled, open_until, (select count(*) from public.plus_open_phase_until()) > 0 as active"
                 " from public.plus_open_phase")
    if not rows or not rows[0].get("active"):
        print("Testphase: aus (Plus nur mit Freigabe oder Abo).")
        return
    until = rows[0].get("open_until") or "bis auf Weiteres"
    print(f"Testphase: an, alle angemeldeten Konten haben Plus ({until}).")


def set_phase(enabled: bool) -> None:
    until, sql = until_sql() if enabled else ("", "null")
    query("insert into public.plus_open_phase (id, enabled, open_until, updated_at)"
          f" values (true, {'true' if enabled else 'false'}, {sql}, now())"
          " on conflict (id) do update set enabled = excluded.enabled, open_until = excluded.open_until,"
          " updated_at = now()")
    show_phase()


def list_grants() -> None:
    show_phase()
    rows = query(
        "select g.email, g.note, g.valid_until, g.created_at,"
        " exists (select 1 from auth.users u where lower(u.email) = g.email and u.email_confirmed_at is not null) as has_account"
        " from public.plus_grants g order by g.created_at"
    )
    if not rows:
        print("Keine Plus-Freigaben.")
        return
    print(f"{len(rows)} Plus-Freigabe(n):")
    for row in rows:
        until = row.get("valid_until") or "unbefristet"
        account = "Konto vorhanden" if row.get("has_account") else "noch kein Konto"
        print(f"- {mask(row['email'])} · {row.get('note') or '–'} · bis {until} · {account}")


def add_grant() -> None:
    email = email_arg()
    note = os.environ.get("NOTE", "").strip()
    if not NOTE_RE.match(note):
        sys.exit("::error::Notiz: höchstens 80 Zeichen, nur Buchstaben, Ziffern und einfache Satzzeichen.")
    until, until_value = until_sql()
    query(
        "insert into public.plus_grants (email, note, valid_until)"
        f" values ({literal(email)}, {literal(note)}, {until_value})"
        " on conflict (email) do update set note = excluded.note, valid_until = excluded.valid_until"
    )
    print(f"Plus freigegeben für {mask(email)} ({'bis ' + until if until else 'unbefristet'}).")
    list_grants()


def remove_grant() -> None:
    email = email_arg()
    rows = query(f"delete from public.plus_grants where email = {literal(email)} returning email")
    print(f"Freigabe für {mask(email)} {'entfernt' if rows else 'war nicht eingetragen'}.")
    list_grants()


def main() -> None:
    mode = os.environ.get("MODE", "list")
    actions = {
        "list": list_grants,
        "add": add_grant,
        "remove": remove_grant,
        "testphase-an": lambda: set_phase(True),
        "testphase-aus": lambda: set_phase(False),
    }
    if mode not in actions:
        sys.exit(f"::error::Unbekannter Modus {mode!r} ({', '.join(actions)}).")
    actions[mode]()


if __name__ == "__main__":
    main()
