"""Betreiber-CLI für eingereichte Kassenbons (Tabellen receipts und receipt_items).

    python review_receipts.py list [--limit 50]
    python review_receipts.py show <id>                  # Positionen mit gewähltem Artikel und Vorschlägen
    python review_receipts.py photo <id>                 # Link zum Bonfoto, 10 Minuten gültig
    python review_receipts.py accept <id> [--note "..."]
    python review_receipts.py reject <id> --note "..."
    python review_receipts.py summary                    # Markdown-Zeile für den Wochenbericht

„accept“ macht jede offene Position mit geprüftem Artikel zu einer Preisbeobachtung (Quelle
„Kassenbon“, Datum = Kaufdatum, Filiale des Bons) und merkt sich die Zuordnung Bon-Text → Artikel
je Kette. Positionen ohne Artikel werden abgelehnt. Vorher Foto und Positionen vergleichen
(Preis, Menge, Rabatt, richtiger Artikel). Nutzer-IDs werden nie ausgegeben.
Braucht SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY (Umgebung oder .env); PRICEFUCHS_DRY_RUN=1
verhindert Schreibzugriffe.
"""
from __future__ import annotations

import argparse
import sys
from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID

from agent_common import get_supabase_client, is_dry_run, load_dotenv

BUCKET = "receipt-photos"
# Nie user_id oder photo_path auswählen: die Ausgabe landet in Terminals und Wochenberichten.
COLUMNS = "id,retailer_id,store_id,purchased_on,has_photo,created_at,receipt_items(count)"


def open_receipts(client, limit: int | None = None) -> list[dict]:
    query = client.table("receipts").select(COLUMNS).eq("status", "open").order("created_at").order("id")
    if limit is not None:
        query = query.limit(limit)
    return query.execute().data or []


def age_days(created_at: str, now: datetime) -> int:
    return max(0, (now - datetime.fromisoformat(created_at.replace("Z", "+00:00"))).days)


def item_count(row: dict) -> int:
    counts = row.get("receipt_items") or [{}]
    return int(counts[0].get("count") or 0)


def describe(row: dict, now: datetime) -> str:
    parts = [row.get("retailer_id") or "Kette unbekannt", f"Kauf {row['purchased_on']}",
             f"{item_count(row)} Positionen", "mit Foto" if row.get("has_photo") else "ohne Foto",
             "mit Filiale" if row.get("store_id") else "ohne Filiale", f"{age_days(row['created_at'], now)} T"]
    return f"{row['id']}  " + " | ".join(parts)


def summary_line(rows: list[dict], now: datetime) -> str:
    if not rows:
        return "- Kassenbons: keine offen"
    oldest = max(age_days(row["created_at"], now) for row in rows)
    items = sum(item_count(row) for row in rows)
    return f"- Kassenbons: {len(rows)} offen ({items} Positionen), älteste {oldest} Tage"


def money(value) -> str:
    return f"{Decimal(str(value)):.2f}".replace(".", ",")


def describe_item(item: dict) -> list[str]:
    """Eine Position mit Menge, Preis, Rabatt, gewähltem Artikel und Vorschlägen (mehrzeilig)."""
    quantity = Decimal(str(item["quantity"]))
    amount = f"{quantity.normalize():f} kg" if item.get("is_weighed") else f"{quantity.normalize():f} x"
    total = (quantity * Decimal(str(item["unit_price"]))).quantize(Decimal("0.01"), ROUND_HALF_UP) - Decimal(str(item.get("discount") or 0))
    line = f"{item['position']:>3}. {item['name']}  {amount} {money(item['unit_price'])} = {money(total)}"
    if Decimal(str(item.get("discount") or 0)):
        line += f" (Rabatt {money(item['discount'])}"
        line += f": {item['discount_text']})" if item.get("discount_text") else ")"
    if item.get("status") != "open":
        line += f" [{item['status']}]"
    lines = [line, f"       Bon: {item['line_text']}"]
    if item.get("article_id"):
        label = " ".join(str(value) for value in (item.get("article_brand"), item.get("article_name"),
                                                  item.get("article_package")) if value)
        warning = "" if item.get("article_verified") else "  NICHT GEPRÜFT – wird abgelehnt"
        lines.append(f"       Artikel: {label or item['article_id']}{warning}")
    else:
        lines.append("       Artikel: keiner – wird abgelehnt")
    for candidate in item.get("candidates") or []:
        label = " ".join(str(value) for value in (candidate.get("brand_name"), candidate.get("name"),
                                                  candidate.get("package_size")) if value)
        mark = "=" if candidate.get("article_id") == item.get("article_id") else " "
        lines.append(f"     {mark} Vorschlag {candidate.get('score')} ({candidate.get('source')}): {label}")
    return lines


def show(client, receipt_id: str) -> list[str]:
    rows = client.table("receipts").select(COLUMNS + ",status,review_note").eq("id", receipt_id).limit(1).execute().data
    if not rows:
        return ["Bon nicht gefunden."]
    row = rows[0]
    lines = [describe(row, datetime.now(UTC)) + f" | {row['status']}"]
    if row.get("review_note"):
        lines.append(f"Notiz: {row['review_note']}")
    items = client.rpc("receipt_review_items", {"p_receipt": receipt_id}).execute().data or []
    for item in items:
        lines.extend(describe_item(item))
    return lines


def photo_link(client, receipt_id: str) -> str | None:
    rows = client.table("receipts").select("photo_path").eq("id", receipt_id).limit(1).execute().data
    path = rows[0]["photo_path"] if rows else None
    if not path:
        return None
    signed = client.storage.from_(BUCKET).create_signed_url(path, 600)
    return signed.get("signedURL") or signed.get("signedUrl")


def review(client, receipt_id: str, decision: str, note: str | None):
    response = client.rpc("review_receipt", {
        "p_receipt": receipt_id, "p_decision": decision, "p_note": note, "p_reviewer": "manual",
    }).execute()
    return response.data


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
    for name in ("show", "photo"):
        commands.add_parser(name).add_argument("id", type=valid_id)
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
        for row in open_receipts(client, args.limit):
            print(describe(row, now))
        return 0
    if args.command == "summary":
        print(summary_line(open_receipts(client), now))
        return 0
    if args.command == "show":
        print("\n".join(show(client, args.id)))
        return 0
    if args.command == "photo":
        print(photo_link(client, args.id) or "Kein Foto.")
        return 0
    if is_dry_run():
        print(f"Probelauf: {args.command} {args.id} nicht gespeichert.")
        return 0
    decision = "accepted" if args.command == "accept" else "rejected"
    print(review(client, args.id, decision, args.note))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
