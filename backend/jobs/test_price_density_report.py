import unittest
from datetime import datetime, timezone

from price_density_report import build_report, render, store_areas


class PriceDensityReportTest(unittest.TestCase):
    STORES = [
        {"id": "a", "postcode": "70173", "latitude": 48.78, "longitude": 9.18},
        {"id": "b", "postcode": "10115", "latitude": 52.53, "longitude": 13.38},
        {"id": "c", "postcode": None, "latitude": 48.79, "longitude": 9.19},   # ~1,3 km neben a
        {"id": "d", "postcode": None, "latitude": 50.0, "longitude": 8.0},     # weit weg
    ]

    def test_store_without_postcode_takes_the_nearest_within_5_km(self):
        areas = store_areas(self.STORES)
        self.assertEqual(areas, {"a": "70", "b": "10", "c": "70"})

    def test_counts_prices_chains_and_basics_per_area(self):
        observations = [
            {"store_id": "a", "retailer_id": "lidl", "product_id": "p1"},
            {"store_id": "c", "retailer_id": "aldi_sued", "product_id": "p2"},
            {"store_id": "a", "retailer_id": "lidl", "product_id": "x"},
            {"store_id": None, "retailer_id": "rewe", "product_id": "p1"},
            {"store_id": "d", "retailer_id": "edeka", "product_id": "p1"},
        ]
        report = build_report(observations, self.STORES, {"p1": "butter_250", "p2": "milk_35"})
        area = report["areas"]["70"]
        self.assertEqual((area.prices, area.chains, area.basics, area.stores),
                         (3, {"lidl", "aldi_sued"}, {"butter_250", "milk_35"}, 2))
        self.assertEqual(report["areas"]["10"].prices, 0)
        self.assertEqual(report["national"].prices, 1)
        self.assertEqual(report["unknown"].prices, 1)

        text = render(report, days=14, total_basics=70, generated=datetime(2026, 12, 13, tzinfo=timezone.utc))
        self.assertIn("1. **70xxx**: 3 Preise, 2 Ketten, 2 von 70 Basics", text)
        self.assertIn("| 10xxx | 0 | 0 | 0 | 1 |", text)
        self.assertIn("davon 1 ganz ohne Preis", text)


if __name__ == "__main__":
    unittest.main()
