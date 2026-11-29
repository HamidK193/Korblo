"""Read-only freshness and Free-Tier monitoring; MB means 1,000,000 bytes."""
from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path

from agent_common import get_supabase_client

SOURCE_LIMITS = {
    "Open Prices DE": timedelta(hours=36),
    "OpenStreetMap": timedelta(days=10),
    "Open Food Facts": timedelta(days=10),
}
MB = 1_000_000


@dataclass(frozen=True)
class Check:
    name: str
    status: str
    detail: str


def timestamp(value) -> datetime | None:
    if not isinstance(value, str):
        return None
    try:
        result = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return result.astimezone(UTC) if result.tzinfo else None
    except ValueError:
        return None


def nonnegative_integer(value) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def collect_checks(client, now: datetime | None = None) -> list[Check]:
    now = now or datetime.now(UTC)
    checks = []
    try:
        rows = client.table("data_status").select(
            "source,last_success_at,newest_data_at,item_count"
        ).execute().data
        sources = {row["source"]: row for row in rows}
        for source, limit in SOURCE_LIMITS.items():
            row = sources.get(source, {})
            last = timestamp(row.get("last_success_at"))
            if last is None or last > now:
                checks.append(Check(source, "Warnung", "Erfolgreicher Import fehlt oder Zeit ist ungültig."))
                continue
            status = "Warnung" if now - last > limit else "OK"
            newest = timestamp(row.get("newest_data_at"))
            newest_text = newest.isoformat() if newest else "unbekannt"
            count = row.get("item_count")
            count_text = str(count) if nonnegative_integer(count) else "unbekannt"
            checks.append(Check(source, status,
                                f"Letzter Erfolg: {last.isoformat()}; neueste Daten: {newest_text}; "
                                f"Einträge: {count_text}."))
    except Exception:
        checks.append(Check("Datenstand", "Fehler", "data_status konnte nicht gelesen werden."))

    try:
        rows = client.table("db_usage").select(
            "db_bytes,price_observations,price_reports_unverified,oldest_unverified_at"
        ).execute().data
        if not isinstance(rows, list) or len(rows) != 1:
            raise ValueError("invalid aggregate")
        row = rows[0]
        size = row.get("db_bytes")
        observations = row.get("price_observations")
        unverified = row.get("price_reports_unverified")
        if not all(nonnegative_integer(value) for value in (size, observations, unverified)):
            raise ValueError("invalid counts")
        status = "Fehler" if size >= 450 * MB else "Warnung" if size >= 350 * MB else "OK"
        checks.append(Check("Datenbank", status,
                            f"{size / MB:.2f} MB von 500 MB; Preisbeobachtungen: {observations}."))
        oldest = timestamp(row.get("oldest_unverified_at"))
        if unverified and (oldest is None or oldest > now):
            status, detail = "Warnung", "Alter offener Meldungen ist unbekannt oder ungültig."
        else:
            status = "Warnung" if unverified and now - oldest > timedelta(days=7) else "OK"
            detail = f"Offene Meldungen: {unverified}."
            if unverified:
                detail += f" Älteste: {oldest.isoformat()}."
        checks.append(Check("Moderation", status, detail))
    except Exception as error:
        # Only a missing relation is an expected transitional state. Auth and other
        # database failures must remain visible, without printing server details.
        if str(getattr(error, "code", "")) in {"42P01", "PGRST205"}:
            checks.append(Check("Datenbank", "Hinweis", "db_usage fehlt; Migration noch nicht angewendet."))
        else:
            checks.append(Check("Datenbank", "Fehler", "db_usage konnte nicht gelesen oder ausgewertet werden."))
    return checks


def markdown(checks: list[Check]) -> str:
    rows = ["## Korbwert-Wartung: Monitoring", "", "MB = 1.000.000 Bytes.", "",
            "| Prüfung | Status | Details |", "| --- | --- | --- |"]
    rows.extend(f"| {check.name} | {check.status} | {check.detail} |" for check in checks)
    return "\n".join(rows) + "\n"


def run(client, *, now: datetime | None = None, summary_path: str | None = None) -> int:
    checks = collect_checks(client, now) if client is not None else [
        Check("Verbindung", "Fehler", "Supabase-Konfiguration oder Client fehlt.")]
    report = markdown(checks)
    print(report, end="")
    if summary_path:
        try:
            with Path(summary_path).open("a", encoding="utf-8") as summary:
                summary.write(report)
        except OSError:
            print("Monitoring: Fehler beim Schreiben der Workflow-Zusammenfassung.")
            return 2
    return 2 if any(check.status in {"Warnung", "Fehler"} for check in checks) else 0


def main() -> int:
    try:
        client = get_supabase_client()
    except Exception:
        client = None
    return run(client, summary_path=os.getenv("GITHUB_STEP_SUMMARY"))


if __name__ == "__main__":
    raise SystemExit(main())
