import unittest
from datetime import datetime, timezone

from price_density_report import build_report, render, store_areas


class PriceDensityReportTest(unittest.TestCase):
    STORES = [
        {"id": "a", "retailer_id": "lidl", "postcode": "70173", "latitude": 48.78, "longitude": 9.18},
        {"id": "b", "retailer_id": "rewe", "postcode": "10115", "latitude": 52.53, "longitude": 13.38},
        {"id": "c", "retailer_id": "aldi_sued", "postcode": None, "latitude": 48.79, "longitude": 9.19},  # ~1,3 km neben a
        {"id": "d", "retailer_id": "edeka", "postcode": None, "latitude": 50.0, "longitude": 8.0},        # weit weg
        {"id": "e", "retailer_id": "penny", "postcode": "99084", "latitude": 50.98, "longitude": 11.03},
    ]
    OBSERVATIONS = [
        {"store_id": "a", "retailer_id": "lidl", "product_id": "p1"},
        {"store_id": "c", "retailer_id": "aldi_sued", "product_id": "p2"},
        {"store_id": "a", "retailer_id": "lidl", "product_id": "x"},
        {"store_id": None, "retailer_id": "rewe", "product_id": "p3"},       # kettenweit Rewe
        {"store_id": None, "retailer_id": "lidl", "product_id": "p3"},       # kettenweit Lidl
        {"store_id": None, "retailer_id": "lidl", "product_id": "p4"},
        {"store_id": None, "retailer_id": "lidl", "product_id": "p1", "location_source_ref": "way/1"},  # Ort ohne Filiale
        {"store_id": "d", "retailer_id": "edeka", "product_id": "p1"},
        {"store_id": None, "retailer_id": None, "product_id": "p1"},          # Laden ohne Kette
    ]
    TYPES = {"p1": "butter_250", "p2": "milk_35", "p3": "eggs_10", "p4": "sugar_1kg"}

    def test_store_without_postcode_takes_the_nearest_within_5_km(self):
        self.assertEqual(store_areas(self.STORES), {"a": "70", "b": "10", "c": "70", "e": "99"})

    def test_chain_wide_prices_count_where_the_chain_has_stores(self):
        report = build_report(self.OBSERVATIONS, self.STORES, self.TYPES)
        stuttgart = report["areas"]["70"]
        self.assertEqual((stuttgart.prices, stuttgart.chain_prices, stuttgart.stores), (3, 2, 2))
        self.assertEqual(stuttgart.chains, {"lidl", "aldi_sued"})
        self.assertEqual(stuttgart.basics, {"butter_250", "milk_35"})
        self.assertEqual(stuttgart.total_basics, {"butter_250", "milk_35", "eggs_10", "sugar_1kg"})
        berlin = report["areas"]["10"]
        self.assertEqual((berlin.prices, berlin.chain_prices, berlin.total_basics), (0, 1, {"eggs_10"}))
        erfurt = report["areas"]["99"]
        self.assertEqual((erfurt.prices, erfurt.chain_prices), (0, 0))
        self.assertEqual(report["national"].prices, 3)
        self.assertEqual(report["unknown"].prices, 3)

        text = render(report, days=14, total_basics=70, generated=datetime(2026, 12, 13, tzinfo=timezone.utc),
                      basic_names={"butter_250": "Butter", "milk_35": "Vollmilch", "eggs_10": "Eier",
                                   "sugar_1kg": "Zucker", "flour_1kg": "Mehl"})
        self.assertIn("1. **70xxx**: 4 von 70 Basics, 3 Preise mit Filiale + 2 kettenweit, 2 Ketten", text)
        self.assertIn("| 10xxx | 0 | 1 | 1 | 0 | 1 | 1 |", text)
        self.assertIn("davon 1 ganz ohne Preis", text)
        self.assertIn("Basics ohne frischen Preis (1): Mehl.", text)


if __name__ == "__main__":
    unittest.main()
