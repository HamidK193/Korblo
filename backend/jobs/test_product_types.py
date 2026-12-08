import json
import unittest
from decimal import Decimal
from pathlib import Path

from product_types import match_type, product_types

STANDARD = Path(__file__).resolve().parents[2] / "data" / "standard_products.json"


def type_id(name, package):
    kind = match_type(name, package)
    return kind.id if kind else None


class ProductTypeTests(unittest.TestCase):
    def test_every_type_is_a_standard_product_with_a_sane_range(self) -> None:
        standard = {item["id"] for item in json.loads(STANDARD.read_text(encoding="utf-8"))}
        for kind in product_types():
            with self.subTest(kind=kind.id):
                self.assertIn(kind.id, standard)
                self.assertLessEqual(kind.min, kind.max)
                self.assertGreater(kind.reference, 0)

    def test_private_labels_and_brands_of_one_type_compare(self) -> None:
        self.assertEqual(type_id("GUT&GÜNSTIG Deutsche Markenbutter mildgesäuert", "250 g"), "butter_250")
        self.assertEqual(type_id("Kerrygold Original Irische Butter", "250 g"), "butter_250")
        self.assertEqual(type_id("Bärenmarke H-Milch 3.5%", "1 l"), "milk_35")
        self.assertEqual(type_id("Weihenstephan Haltbare Milch 1,5% Fett", "1 l"), "milk_15")
        self.assertEqual(type_id("Ein Herz für Erzeuger 10 frische Eier aus Bodenhaltung", "10 Stück"), "eggs_10")
        self.assertEqual(type_id("Pasta Rey Penne No. 79", "500 g"), "pasta_500")
        self.assertEqual(type_id("Leibniz Butterkekse", "200 g"), "cookies_200")

    def test_variants_and_lookalikes_stay_out(self) -> None:
        for name, package in [
            ("Kräuterbutter", "250 g"), ("Bio Butter", "250 g"),
            ("Laktosefreie H-Milch 3,5%", "1 l"), ("Kakao Trunk Vollmilch", "1 l"),
            ("YOUCOOK Nudelsuppe mit Rinderhackfleisch & Gemüse", "450 g"),
            ("Haribo Wilde Erdbeeren", "300 g"), ("Gegrillte Paprika", "290 g"),
            ("Vollkorn Spaghetti", "500 g"), ("Eier aus Freilandhaltung", "10 Stück"),
            ("DEMETER CAMPO VERDE Tomaten Polpa", "700 g"), ("Tomaten Passata", "500 g"),
        ]:
            with self.subTest(name=name):
                self.assertIsNone(type_id(name, package))

    def test_package_must_fit(self) -> None:
        self.assertIsNone(type_id("Deutsche Markenbutter", "500 g"))
        self.assertIsNone(type_id("Deutsche Markenbutter", None))
        self.assertIsNone(type_id("Deutsche Markenbutter", "unbekannt"))
        self.assertEqual(type_id("Deutsche Markenbutter", {"unit": "g", "total": "250"}), "butter_250")

    def test_comparable_price_scales_to_the_reference_amount(self) -> None:
        kind = match_type("Mineralwasser medium", "1 l")
        self.assertEqual(kind.id, "water_15l")
        self.assertEqual(kind.comparable_price("0.20", {"unit": "ml", "total": "1000"}), Decimal("0.30"))
        rice = match_type("Basmati Reis", "500 g")
        self.assertEqual(rice.comparable_price("1.99", {"unit": "g", "total": "500"}), Decimal("3.98"))


if __name__ == "__main__":
    unittest.main()
