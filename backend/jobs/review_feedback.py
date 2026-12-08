"""Betreiber-CLI für Korrekturen und Vorschläge von Nutzern (Tabelle product_feedback).

    python review_feedback.py list [--limit 50]
    python review_feedback.py photo <id>                 # Link zum Belegfoto, 10 Minuten gültig
    python review_feedback.py accept <id> [--note "..."]
    python review_feedback.py reject <id> --note "..."
    python review_feedback.py summary                    # Markdown-Zeile für den Wochenbericht

„accept“ bei „Angebot ist vorbei“ oder „Angebot gilt bis“ setzt das Enddatum der Preisbeobachtung
sofort. Alle anderen Arten (Name, Bild, Packung, Kategorie, Preis, Sonstiges) korrigiert der
Betreiber von Hand im Katalog und nimmt die Meldung danach an. Nutzer-IDs werden nie ausgegeben.
Braucht SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY (Umgebung oder .env); PRICEFUCHS_DRY_RUN=1
verhindert Schreibzugriffe.
"""
from __future__ import annotations

import argparse
import sys
from datetime import UTC, datetime
from uuid import UUID

from agent_common import get_supabase_client, is_dry_run, load_dotenv

BUCKET = "feedback-photos"
COLUMNS = ("id,kind,product_ref,product_name,retailer_name,gtin,observation_id,message,suggested_text,"
           "suggested_price,suggested_date,has_photo,created_at")
KIND_LABELS = {
    "price": "Preis stimmt nicht", "offer_ended": "Angebot ist vorbei", "offer_end_date": "Angebot gilt bis",
    "name": "Name/Marke falsch", "package": "Packungsgröße falsch", "image": "Bild passt nicht",
    "category": "Falsche Kategorie", "other": "Vorschlag/Sonstiges",
}


def open_feedback(client, limit: int | None = None) -> list[dict]:
    query = client.table("product_feedback").select(COLUMNS).eq("status", "open").order("created_at").order("id")
    if limit is not None:
        query = query.limit(limit)
    return query.execute().data or []


def age_days(created_at: str, now: datetime) -> int:
    return max(0, (now - datetime.fromisoformat(created_at.replace("Z", "+00:00"))).days)


def describe(row: dict, now: datetime) -> str:
    parts = [KIND_LABELS.get(row["kind"], row["kind"]), row["product_name"]]
    if row.get("retailer_name"):
        parts.append(row["retailer_name"])
    suggestion = [str(value) for value in (row.get("suggested_text"), row.get("suggested_price"),
                                           row.get("suggested_date")) if value not in (None, "")]
    if suggestion:
        parts.append("Vorschlag: " + " / ".join(suggestion))
    if row.get("message"):
        parts.append(f"„{row['message'][:200]}“")
    parts.append("mit Foto" if row.get("has_photo") else "ohne Foto")
    parts.append(f"{age_days(row['created_at'], now)} T")
    return f"{row['id']}  " + " | ".join(parts)


def summary_line(rows: list[dict], now: datetime) -> str:
    if not rows:
        return "- Korrekturen/Vorschläge: keine offen"
    oldest = max(age_days(row["created_at"], now) for row in rows)
    with_photo = sum(1 for row in rows if row.get("has_photo"))
    return f"- Korrekturen/Vorschläge: {len(rows)} offen ({with_photo} mit Foto), älteste {oldest} Tage"


def photo_link(client, feedback_id: str) -> str | None:
    rows = client.table("product_feedback").select("photo_path").eq("id", feedback_id).limit(1).execute().data
    path = rows[0]["photo_path"] if rows else None
    if not path:
        return None
    signed = client.storage.from_(BUCKET).create_signed_url(path, 600)
    return signed.get("signedURL") or signed.get("signedUrl")


def review(client, feedback_id: str, decision: str, note: str | None) -> str:
    response = client.rpc("review_product_feedback", {
        "p_id": feedback_id, "p_decision": decision, "p_reviewer": "manual", "p_note": note,
    }).execute()
    return str(response.data)


def valid_id(value: str) -> str:
    try:
        return str(UUID(value))
    except ValueError as error:
        raise argparse.ArgumentTypeError("keine gültige ID") from error


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    commands = parser.add_subparsers(dest="command", required=True)
    listing = commands.add_parser("list")
    listing.add_argument("--limit", type=int, default=50)
    photo = commands.add_parser("photo")
    photo.add_argument("id", type=valid_id)
    accept = commands.add_parser("accept")
    accept.add_argument("id", type=valid_id)
    accept.add_argument("--note")
    reject = commands.add_parser("reject")
    reject.add_argument("id", type=valid_id)
    reject.add_argument("--note", required=True)
    commands.add_parser("summary")
    args = parser.parse_args(argv)

    load_dotenv()
    client = get_supabase_client()
    if client is None:
        print("SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY fehlen.", file=sys.stderr)
        return 1
    now = datetime.now(UTC)
    if args.command == "list":
        for row in open_feedback(client, args.limit):
            print(describe(row, now))
        return 0
    if args.command == "summary":
        print(summary_line(open_feedback(client), now))
        return 0
    if args.command == "photo":
        link = photo_link(client, args.id)
        print(link or "Kein Foto.")
        return 0
    if is_dry_run():
        print(f"Probelauf: {args.command} {args.id} nicht gespeichert.")
        return 0
    decision = "accepted" if args.command == "accept" else "rejected"
    print(review(client, args.id, decision, args.note))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
