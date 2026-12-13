import re
import unittest
from decimal import Decimal

from product_types import product_types
from recategorize_products import type_rows

# Mengenangabe im Basic-Namen: „· 1 l“, „(je 250 ml)“, „(je kg)“, „(je 2,5 kg)“, „(je 10 Rollen)“.
NAME_AMOUNT = re.compile(r"(?:·|\(je)\s*(\d+(?:,\d+)?)?\s*(kg|g|ml|l|Stück|Rollen|Waschgänge)\b")
BASE = {"kg": ("g", 1000), "g": ("g", 1), "l": ("ml", 1000), "ml": ("ml", 1),
        "Stück": ("Stück", 1), "Rollen": ("Rollen", 1), "Waschgänge": ("Waschgänge", 1)}


class TypeUnitTests(unittest.TestCase):
    def test_name_amount_matches_reference(self) -> None:
        """Name, Bezugsmenge und Einheit der Basics passen zusammen (Fund Senf „je 250 ml“ mit Einheit g)."""
        kinds = {kind.id: kind for kind in product_types()}
        checked = 0
        for row in type_rows():
            match = NAME_AMOUNT.search(row["name"])
            if not match:
                continue
            unit, factor = BASE[match[2]]
            amount = Decimal((match[1] or "1").replace(",", ".")) * factor
            stored = "ml" if row["reference_unit"] == "ml" else row["reference_unit"]
            with self.subTest(row["id"]):
                self.assertEqual(stored, unit)
                self.assertEqual(Decimal(row["reference_amount"]), amount)
                self.assertTrue(kinds[row["id"]].min <= amount <= kinds[row["id"]].max)
            checked += 1
        self.assertGreater(checked, 60)

    def test_mustard_is_ml(self) -> None:
        rows = {row["id"]: row for row in type_rows()}
        self.assertEqual(rows["mustard_250"]["reference_unit"], "ml")
        self.assertEqual(rows["ketchup_500"]["reference_unit"], "ml")
        self.assertEqual(rows["cream_200"]["reference_unit"], "g")


if __name__ == "__main__":
    unittest.main()
