"""Service-only moderation CLI. Automatic decisions default to a read-only preview."""
from __future__ import annotations

import argparse
import sys
from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, date, datetime
from decimal import Decimal, InvalidOperation
from statistics import median
from uuid import UUID

from agent_common import get_supabase_client, is_dry_run, load_dotenv

PAGE_SIZE = 500
REPORT_COLUMNS = "id,gtin,store_id,price,observed_on,has_photo,created_at,user_id,status"


def pages(query):
    """Do not silently truncate at the REST row limit."""
    offset = 0
    while True:
        rows = query.range(offset, offset + PAGE_SIZE - 1).execute().data or []
        yield from rows
        if not rows:
            break
        offset += len(rows)


def queue(client, limit=None):
    query = (client.table("price_reports").select(REPORT_COLUMNS)
             .eq("status", "unverified").order("created_at").order("id"))
    if limit is not None:
        rows = []
        for row in pages(query):
            rows.append(row)
            if len(rows) >= limit:
                break
        return rows
    return list(pages(query))


def positive_price(value):
    try:
        price = Decimal(str(value))
        return price if price.is_finite() and price > 0 else None
    except InvalidOperation:
        return None


def medians_for(client, reports):
    """The current-price view has article_id, not gtin; resolve through the catalog."""
    result = {}
    for gtin in sorted({row["gtin"] for row in reports}):
        articles = list(pages(client.table("catalog_articles").select("id")
                              .eq("gtin", gtin).order("id")))
        prices = []
        for start in range(0, len(articles), 100):
            ids = [row["id"] for row in articles[start:start + 100]]
            query = (client.table("current_price_observations").select("id,price")
                     .in_("article_id", ids).order("id"))
            prices.extend(price for row in pages(query)
                          if (price := positive_price(row["price"])) is not None)
        result[gtin] = median(prices) if prices else None
    return result


def age_days(value, now=None):
    created = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return max(0, ((now or datetime.now(UTC)) - created).days)


def list_reports(client, limit):
    reports = queue(client, limit)
    medians = medians_for(client, reports)
    stores = {}
    print("id | gtin | Markt | Preis EUR | observed_on | has_photo | Alter Tage | Median EUR | Abweichung")
    for row in reports:
        store_id = row["store_id"]
        if store_id not in stores:
            data = (client.table("stores").select("id,name,city,postcode")
                    .eq("id", store_id).limit(1).execute().data or [])
            stores[store_id] = " ".join(str(data[0].get(key) or "") for key in ("name", "postcode", "city")) if data else store_id
        price = positive_price(row["price"])
        middle = medians[row["gtin"]]
        deviation = f"{(price - middle) / middle * 100:+.1f}%" if middle and price else "–"
        # Only explicit public fields are printed; never dump report dictionaries.
        market = " ".join(stores[store_id].split())
        print(f"{row['id']} | {row['gtin']} | {market} | {price:.2f} | {row['observed_on']} | "
              f"{bool(row['has_photo'])} | {age_days(row['created_at'])} | "
              f"{format(middle, '.2f') if middle else '–'} | {deviation}")


@dataclass(frozen=True)
class Decision:
    report_id: str
    decision: str
    reviewer: str
    note: str | None = None
    depends_on: str | None = None


def automatic_decisions(reports, medians):
    decisions = []
    groups = defaultdict(list)
    for row in reports:
        if row.get("status") != "unverified":
            continue
        price = positive_price(row["price"])
        if price is None:
            continue
        middle = medians.get(row["gtin"])
        if middle is not None and (price > middle * 3 or price * 3 < middle):
            decisions.append(Decision(row["id"], "rejected", "auto:ausreisser", "ausreisser"))
        elif (middle is None or abs(price - middle) * 2 <= middle) and row.get("user_id"):
            groups[(row["gtin"], row["store_id"], price)].append(row)

    for rows in groups.values():
        rows.sort(key=lambda row: (row["observed_on"], row["created_at"], row["id"]))
        while rows:
            window = []
            for index, first in enumerate(rows):
                start = date.fromisoformat(first["observed_on"])
                candidates = [row for row in rows[index:]
                              if (date.fromisoformat(row["observed_on"]) - start).days <= 3]
                if len({row["user_id"] for row in candidates}) >= 2:
                    window = sorted(candidates, key=lambda row: (row["created_at"], row["id"]))
                    break
            if not window:
                break
            oldest = window[0]["id"]
            decisions.append(Decision(oldest, "verified", "auto:konsens"))
            decisions.extend(Decision(row["id"], "rejected", "auto:konsens",
                                      f"duplikat von {oldest} (konsens)", oldest) for row in window[1:])
            used = {row["id"] for row in window}
            rows = [row for row in rows if row["id"] not in used]
    return decisions


def unverified(client, report_id):
    rows = (client.table("price_reports").select("status").eq("id", report_id)
            .limit(1).execute().data or [])
    return bool(rows and rows[0]["status"] == "unverified")


def log_error(report_id, error):
    # API errors can contain row data, SQL details or credentials. Never print raw exceptions.
    reason = "Datenbank-/Clientfehler"
    if "no verified catalog article" in str(getattr(error, "message", "")):
        reason = "kein verifizierter Katalogartikel"
    print(f"Fehler bei Meldung {report_id}: {reason}; Status bei Bedarf erneut prüfen.", file=sys.stderr)


def decide(client, decision, *, apply=False):
    try:
        if not unverified(client, decision.report_id):
            print(f"Übersprungen {decision.report_id}: nicht mehr ungeprüft oder nicht vorhanden.")
            return False
        preview = not apply or is_dry_run()
        print(f"{'Probelauf' if preview else 'Entscheidung'} {decision.report_id}: "
              f"{decision.decision} ({decision.reviewer})")
        if not preview:
            response = client.rpc("moderate_price_report", {
                "p_report": decision.report_id, "p_decision": decision.decision,
                "p_reviewer": decision.reviewer, "p_note": decision.note,
            }).execute()
            if decision.decision == "verified" and not response.data:
                raise ValueError("verification returned no observation")
        return True
    except Exception as error:
        log_error(decision.report_id, error)
        return False


def auto(client, *, apply=False):
    reports = queue(client)
    medians = medians_for(client, reports)
    # Refresh supporting evidence as well as each individual decision's status.
    fresh = []
    for row in reports:
        try:
            if unverified(client, row["id"]):
                fresh.append(row)
        except Exception as error:
            log_error(row["id"], error)
    succeeded = set()
    for decision in automatic_decisions(fresh, medians):
        if decision.depends_on and decision.depends_on not in succeeded:
            continue
        if decide(client, decision, apply=apply):
            succeeded.add(decision.report_id)


def summary(client):
    row = client.table("db_usage").select("price_reports_unverified,oldest_unverified_at").execute().data[0]
    age = age_days(row["oldest_unverified_at"]) if row["oldest_unverified_at"] else 0
    print(f"| Preismeldungen offen: {row['price_reports_unverified']} | Älteste: {age} Tage |")


def report_id(value):
    try:
        return str(UUID(value))
    except ValueError as error:
        raise argparse.ArgumentTypeError("Meldungs-ID muss eine UUID sein.") from error


def nonempty(value):
    if not value.strip():
        raise argparse.ArgumentTypeError("Bitte einen Grund angeben.")
    return value.strip()


def positive_int(value):
    try:
        number = int(value)
        if number > 0:
            return number
    except ValueError:
        pass
    raise argparse.ArgumentTypeError("Limit muss eine positive Ganzzahl sein.")


def main(argv=None):
    parser = argparse.ArgumentParser(description="Korbwert: Preismeldungen moderieren (nur Betreiber).")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("list").add_argument("--limit", type=positive_int, default=50)
    for command in ("verify", "reject"):
        sub = commands.add_parser(command)
        sub.add_argument("id", type=report_id)
        sub.add_argument("--note", type=nonempty, required=command == "reject")
    commands.add_parser("auto").add_argument("--apply", action="store_true")
    commands.add_parser("summary")
    args = parser.parse_args(argv)
    load_dotenv()
    try:
        client = get_supabase_client()
        if client is None:
            print("SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY sowie Supabase-Client erforderlich.", file=sys.stderr)
            return 1
        if args.command == "list":
            list_reports(client, args.limit)
        elif args.command == "summary":
            summary(client)
        elif args.command == "auto":
            auto(client, apply=args.apply)
        else:
            decision = Decision(args.id, "verified" if args.command == "verify" else "rejected", "manual", args.note)
            return 0 if decide(client, decision, apply=True) else 1
    except Exception:
        print("Moderation abgebrochen: Datenbank-/Clientfehler. Zugang und Migration prüfen.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
