"""Preisalarme prüfen und neue Treffer melden (docs/PREISALARME.md).

Läuft täglich nach den Preis-Updates (Workflow „Price alerts“). Die Prüfung selbst macht die
Datenbank (public.refresh_price_alerts): Sie setzt Treffer an den Alarmen, die Apps zeigen sie unter
„Alarme“. Dieser Job gibt die neuen Treffer zusätzlich als Push-Nachricht weiter, sobald
KORBLO_PUSH_ENABLED=1 gesetzt ist (vorbereitet; Versand erst mit den Store-Konten).

Push-Wege:
- expo: Android-App (Expo) über den Expo-Push-Dienst. Braucht in EAS hinterlegte FCM-Zugangsdaten.
- apns, fcm: angelegt für die iPhone-App bzw. direkten FCM-Versand, noch nicht verschickt (gezählt
  als `push_skipped`).
"""
from __future__ import annotations

import json
import os
from collections import defaultdict
from decimal import Decimal
from typing import Any, Callable

import requests

from agent_common import load_dotenv, require_client

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"
EXPO_BATCH = 100  # höchstens 100 Nachrichten je Anfrage


def push_enabled() -> bool:
    return os.getenv("KORBLO_PUSH_ENABLED", "").strip() == "1"


def euro(value: Any) -> str:
    """1.5 → „1,50 €“."""
    return f"{Decimal(str(value)).quantize(Decimal('0.01'))}".replace(".", ",") + " €"


def push_messages(hits: list[dict], tokens: dict[str, list[dict]]) -> tuple[list[dict], int]:
    """Expo-Nachrichten je Treffer und Gerät; Geräte anderer Plattformen werden gezählt, nicht bedient."""
    messages, skipped = [], 0
    for hit in hits:
        for device in tokens.get(hit["user_id"], []):
            if device["platform"] != "expo":
                skipped += 1
                continue
            retailer = f" bei {hit['retailer']}" if hit.get("retailer") else ""
            messages.append({
                "to": device["token"],
                "title": f"Preisalarm: {hit['item_name']}"[:100],
                "body": f"Jetzt ab {euro(hit['price'])}{retailer}. Preise sind Beobachtungen, keine Garantie.",
                "data": {"screen": "alarme", "alert_id": hit["alert_id"]},
                "sound": "default",
            })
    return messages, skipped


def device_tokens(client, user_ids: list[str]) -> dict[str, list[dict]]:
    found: dict[str, list[dict]] = defaultdict(list)
    for offset in range(0, len(user_ids), 100):
        rows = (client.table("push_tokens").select("token,user_id,platform")
                .in_("user_id", user_ids[offset:offset + 100]).execute().data) or []
        for row in rows:
            found[row["user_id"]].append(row)
    return found


def send_expo(client, messages: list[dict], post: Callable = requests.post) -> dict[str, int]:
    """Verschickt in Blöcken von 100; abgemeldete Geräte (DeviceNotRegistered) werden gelöscht."""
    sent = failed = removed = 0
    for offset in range(0, len(messages), EXPO_BATCH):
        batch = messages[offset:offset + EXPO_BATCH]
        try:
            response = post(EXPO_PUSH_URL, json=batch, timeout=30,
                            headers={"Accept": "application/json", "Content-Type": "application/json"})
            response.raise_for_status()
            tickets = response.json().get("data") or []
        except (requests.RequestException, ValueError):
            failed += len(batch)
            continue
        for message, ticket in zip(batch, tickets):
            if ticket.get("status") == "ok":
                sent += 1
                continue
            failed += 1
            if (ticket.get("details") or {}).get("error") == "DeviceNotRegistered":
                client.table("push_tokens").delete().eq("token", message["to"]).execute()
                removed += 1
        failed += max(0, len(batch) - len(tickets))
    return {"push_sent": sent, "push_failed": failed, "push_tokens_removed": removed}


def run(client, *, push: bool, post: Callable = requests.post) -> dict[str, Any]:
    hits = client.rpc("refresh_price_alerts", {}).execute().data or []
    report: dict[str, Any] = {"status": "succeeded", "new_matches": len(hits), "push": "an" if push else "aus"}
    if not push or not hits:
        return report
    tokens = device_tokens(client, sorted({hit["user_id"] for hit in hits}))
    messages, skipped = push_messages(hits, tokens)
    report.update(send_expo(client, messages, post) if messages else {"push_sent": 0})
    report["push_skipped"] = skipped
    return report


def main() -> None:
    load_dotenv()
    report = run(require_client(), push=push_enabled())
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
