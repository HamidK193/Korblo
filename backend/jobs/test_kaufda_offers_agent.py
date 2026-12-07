import unittest
from decimal import Decimal

from kaufda_offers_agent import collect, offer_records, package_from_offer, regular_price


def parsed(name, price, texts, valid_until="2026-12-19"):
    return {"product_name": name, "price": price, "brand_name": None, "brand_type": "unknown",
            "source_url": "https://www.kaufda.de/Lidl/Sortiment/Butter", "observed_at": "2026-12-08T10:00:00+00:00",
            "valid_until": valid_until, "requires_app": False, "raw_payload": {"texts": texts}}


class KaufdaOfferTests(unittest.TestCase):
    def test_package_comes_from_the_unit_price_and_snaps_to_common_sizes(self) -> None:
        package, per, unit = package_from_offer(["KERRYGOLD", "0,99 €", "UVP", "3,29 €", "1 kg = 3.96"], Decimal("0.99"))
        self.assertEqual((Decimal(package["total"]), package["unit"], per, unit), (250, "g", Decimal("3.96"), "kg"))
        package, _, unit = package_from_offer(["Coca-Cola", "0,79 €", "1 l = 0.63"], Decimal("0.79"))
        self.assertEqual((Decimal(package["total"]), package["unit"], unit), (1250, "ml", "l"))
        self.assertEqual(package_from_offer(["Butter", "1,99 €"], Decimal("1.99")), (None, None, None))

    def test_regular_price_is_the_higher_second_amount(self) -> None:
        self.assertEqual(regular_price(["0,99 €", "UVP", "3,29 €", "1 kg = 3.96"], Decimal("0.99")), Decimal("3.29"))
        self.assertIsNone(regular_price(["1,99 €"], Decimal("1.99")))

    def test_only_offers_of_a_product_type_become_public_observations(self) -> None:
        rows = [parsed("KERRYGOLD Original irische Butter", 0.99, ["KERRYGOLD", "0,99 €", "UVP", "3,29 €", "1 kg = 3.96"]),
                parsed("Milbona Kräuterbutter", 0.99, ["Milbona", "0,99 €", "1 kg = 9.90"]),
                parsed("Butter ohne Grundpreis", 1.99, ["1,99 €"])]
        records = offer_records(rows, "lidl", "Lidl")
        self.assertEqual([record["type"] for record in records], ["butter_250"])
        observation, article = records[0]["observation"], records[0]["article"]
        self.assertEqual((observation["product_id"], observation["price"], observation["regular_price"]),
                         ("butter_250", "0.99", "3.29"))
        self.assertTrue(observation["is_public"])
        self.assertEqual((observation["price_basis"], observation["country_code"], observation["offer_type"]),
                         ("pack", "DE", "sale"))
        self.assertEqual((article["review_status"], article["comparison_key"]), ("verified", "type:butter_250"))
        self.assertEqual(observation["article_id"], article["id"])

    def test_each_page_is_loaded_once_and_missing_terms_are_not_errors(self) -> None:
        calls = []

        class NotFound(Exception):
            response = type("Response", (), {"status_code": 404})()

        def fetch(slug, query):
            calls.append((slug, query))
            raise NotFound()

        _, summary = collect(fetch=fetch, sleep=lambda _: None)
        self.assertEqual(len(calls), len(set(calls)))
        self.assertEqual(summary["error_count"], 0)
        self.assertEqual(summary["not_found"], summary["requests"])


if __name__ == "__main__":
    unittest.main()
