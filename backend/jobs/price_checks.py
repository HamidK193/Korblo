"""Plausibilitätsprüfung für importierte Preisbeobachtungen (Betreiberentscheidung 09.12.2026).

Läuft in jedem Import, bevor eine Beobachtung gespeichert wird; der Preis selbst bleibt immer:

- **Grundpreis:** Weicht der gespeicherte Grundpreis um mehr als 5 % von Preis ÷ Menge ab, wird er
  aus Preis und Menge neu berechnet – aber nur, wenn die Menge verlässlich gelesen wurde. Sonst fällt
  er weg: lieber kein Grundpreis als ein falscher.
- **Normalpreis:** Ergibt der Normal- bzw. Streichpreis einen Rabatt von 50 % oder mehr, fällt er weg.

Ohne vergleichbare Menge (keine Packung oder andere Einheit) bleibt der Grundpreis unverändert, weil
sich dann nicht zeigen lässt, dass er falsch ist. Die alten Werte stehen intern in
``raw_payload.price_checks`` (für anon nicht lesbar), die Zahl der Korrekturen im Lauf-Bericht.
"""
from __future__ import annotations

from collections import Counter
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Any

UNIT_PRICE_TOLERANCE = Decimal("0.05")
# Grundpreise kommen auf Cent gerundet; ein halber Cent Abweichung ist Rundung, kein Fehler.
ROUNDING_SLACK = Decimal("0.005")
MAX_DISCOUNT = Decimal("0.50")
# Packungseinheit → Grundpreis-Einheit und Menge je Grundpreis-Einheit.
BASE_UNITS = {"g": ("kg", Decimal(1000)), "ml": ("l", Decimal(1000)), "each": ("Stück", Decimal(1))}
UNIT_NAMES = {"kg": "kg", "l": "l", "liter": "l", "stück": "Stück", "stk": "Stück", "stk.": "Stück"}

UNIT_PRICE_RECOMPUTED = "unit_price_recomputed"
UNIT_PRICE_DROPPED = "unit_price_dropped"
REGULAR_PRICE_DROPPED = "regular_price_dropped"


def _decimal(value: Any) -> Decimal | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        number = Decimal(str(value).replace(",", "."))
    except InvalidOperation:
        return None
    return number if number.is_finite() else None


def unit_price_from_package(price: Any, package: dict | None) -> tuple[Decimal, str] | None:
    """Preis je kg, l oder Stück aus Packungspreis und Packung; None ohne brauchbare Menge."""
    amount = _decimal((package or {}).get("total"))
    base = BASE_UNITS.get((package or {}).get("unit"))
    value = _decimal(price)
    if amount is None or amount <= 0 or base is None or value is None or value <= 0:
        return None
    return value / amount * base[1], base[0]


def check_unit_price(price: Any, unit_price: Any, unit: str | None, package: dict | None, *,
                     quantity_reliable: bool = True) -> tuple[str | None, str | None, str | None]:
    """Gibt (Grundpreis, Einheit, Korrektur) zurück; Korrektur ist None, wenn alles passt."""
    stored = _decimal(unit_price)
    if unit_price is None:
        return None, unit, None
    if stored is None or stored <= 0:
        return None, None, UNIT_PRICE_DROPPED
    expected = unit_price_from_package(price, package)
    if expected is None or UNIT_NAMES.get(str(unit or "").casefold()) != expected[1]:
        return unit_price, unit, None
    exact, base_unit = expected
    if abs(stored - exact) <= max(exact * UNIT_PRICE_TOLERANCE, ROUNDING_SLACK):
        return unit_price, unit, None
    if not quantity_reliable:
        return None, None, UNIT_PRICE_DROPPED
    return str(exact.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)), base_unit, UNIT_PRICE_RECOMPUTED


def check_regular_price(price: Any, regular_price: Any) -> tuple[Any, str | None]:
    """Gibt (Normalpreis, Korrektur) zurück; ab 50 % Rabatt ist der Normalpreis unplausibel."""
    regular, value = _decimal(regular_price), _decimal(price)
    if regular is None or value is None or regular <= 0 or value >= regular:
        return regular_price, None
    if (regular - value) / regular >= MAX_DISCOUNT:
        return None, REGULAR_PRICE_DROPPED
    return regular_price, None


def sanitize_observation(observation: dict[str, Any], package: dict | None, *,
                         quantity_reliable: bool = True) -> list[str]:
    """Prüft Grund- und Normalpreis einer Beobachtung, ändert sie direkt und nennt die Korrekturen."""
    corrections, before = [], {}
    unit_price, unit, correction = check_unit_price(
        observation.get("price"), observation.get("unit_price"), observation.get("unit"), package,
        quantity_reliable=quantity_reliable)
    if correction:
        before.update(unit_price=observation.get("unit_price"), unit=observation.get("unit"))
        observation["unit_price"], observation["unit"] = unit_price, unit
        corrections.append(correction)
    regular, correction = check_regular_price(observation.get("price"), observation.get("regular_price"))
    if correction:
        before["regular_price"] = observation.get("regular_price")
        observation["regular_price"] = regular
        corrections.append(correction)
    if before:
        payload = observation.get("raw_payload")
        if isinstance(payload, dict):
            payload["price_checks"] = {"corrections": corrections, "before": before}
    return corrections


def correction_counts(corrections: Counter) -> dict[str, int]:
    """Alle drei Zähler, auch wenn sie 0 sind, damit jeder Lauf-Bericht dieselben Felder hat."""
    return {name: corrections.get(name, 0)
            for name in (UNIT_PRICE_RECOMPUTED, UNIT_PRICE_DROPPED, REGULAR_PRICE_DROPPED)}
