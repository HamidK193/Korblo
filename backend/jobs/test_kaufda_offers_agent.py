import json
import unittest
from datetime import date
from decimal import Decimal

from kaufda_offers_agent import (
    clean_name, collect, display_size, offer_records, package_from_offer, regular_price, retire_missing,
)
from price_update_job import ProductSeed, parse_item_valid_until, parse_kaufda_offers


def kaufda_page(offers, cards, banner="Gültig bis 19.12.2026"):
    """Kleine kaufDA-Seite: sichtbare Karten plus Seitendaten (__NEXT_DATA__) wie im Original."""
    data = {"props": {"pageProps": {"pageInformation": {"offers": {"main": {"items": offers}}}}}}
    items = "".join(f'<div role="listitem">{"".join(f"<span>{text}</span>" for text in card)}</div>' for card in cards)
    return (f"<html><body><p>{banner}</p>{items}"
            f'<script id="__NEXT_DATA__" type="application/json">{json.dumps(data)}</script></body></html>')


def page_offer(title, price, valid_from, valid_until, publisher="ALDI SÜD"):
    return {"type": "OFFER", "title": title, "publisherName": publisher, "validFrom": valid_from,
            "validUntil": valid_until, "prices": {"mainPrice": price}}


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
        self.assertEqual(package["original"], "1,25 l")
        self.assertEqual(package_from_offer(["Butter", "1,99 €"], Decimal("1.99")), (None, None, None))

    def test_display_size_is_readable(self) -> None:
        self.assertEqual(display_size(Decimal("1250"), "ml"), "1,25 l")
        self.assertEqual(display_size(Decimal("1000"), "g"), "1 kg")
        self.assertEqual(display_size(Decimal("250"), "g"), "250 g")
        self.assertEqual(display_size(Decimal("10"), "each"), "10 Stück")

    def test_repeated_brand_and_title_are_merged(self) -> None:
        self.assertEqual(clean_name("Coca-Cola Coca-Cola"), "Coca-Cola")
        self.assertEqual(clean_name("Milka Alpenmilch Milka Alpenmilch"), "Milka Alpenmilch")
        self.assertEqual(clean_name("Kerrygold  Original Butter"), "Kerrygold Original Butter")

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
        # 0,99 € statt 3,29 € wären −70 %: unplausibel, der Normalpreis fällt weg (price_checks.py).
        self.assertEqual((observation["product_id"], observation["price"], observation["regular_price"]),
                         ("butter_250", "0.99", None))
        self.assertTrue(observation["is_public"])
        self.assertEqual((observation["price_basis"], observation["country_code"], observation["offer_type"]),
                         ("pack", "DE", "sale"))
        self.assertEqual((article["review_status"], article["comparison_key"]), ("verified", "type:butter_250"))
        self.assertEqual(observation["article_id"], article["id"])

    def test_sizes_and_weeks_of_one_name_get_their_own_source_refs(self) -> None:
        rows = [parsed("Coca-Cola", 0.79, ["Coca-Cola", "0,79 €", "1 l = 0.63"]),
                parsed("Coca-Cola", 1.49, ["Coca-Cola", "1,49 €", "1 l = 0.99"]),
                parsed("Coca-Cola", 0.75, ["Coca-Cola", "0,75 €", "1 l = 0.60"], valid_until="2026-12-26")]
        records = offer_records(rows, "lidl", "Lidl")
        self.assertEqual(len(records), 3)
        for key, field in (("article", "source_product_ref"), ("observation", "source_ref"), ("observation", "id")):
            values = [record[key][field] for record in records]
            with self.subTest(field=field):
                self.assertEqual(len(values), len(set(values)) if key == "observation" else len(values))
        refs = [record["article"]["source_product_ref"] for record in records]
        self.assertEqual(refs[0], refs[2])  # gleiche Flasche, neue Woche: derselbe Artikel
        self.assertNotEqual(refs[0], refs[1])  # andere Größe: eigener Artikel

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


class KaufdaValidityTests(unittest.TestCase):
    SEED = ProductSeed(id="butter", name="Butter", category="", package_size="", search_terms=["Butter"], barcodes=[])

    def parse(self, html):
        return parse_kaufda_offers(product=self.SEED, retailer_id="aldi_sued", retailer_name="Aldi Süd",
                                   source_url="https://www.kaufda.de/Aldi-Sued/Sortiment/Butter", html=html, limit=40)

    def test_each_offer_keeps_its_own_validity_not_the_first_date_on_the_page(self) -> None:
        html = kaufda_page(
            [page_offer("Meersalzbutter", 2.49, "2026-12-06T23:00:00.000+0000", "2026-12-12T21:00:00.000+0000"),
             page_offer("Weidebutter", 1.79, "2026-12-13T23:00:00.000+0000", "2026-12-19T22:00:00.000+0000")],
            [["PRÉSIDENT", "Meersalzbutter", "ALDI SÜD", "2,49 €", "kg-Preis 9.96"],
             ["MILSANI", "Weidebutter", "ALDI SÜD", "1,79 €", "kg-Preis 7.16"]])
        rows = {row["price"]: row for row in self.parse(html)}
        # UTC-Zeitpunkt 21:00/22:00 Uhr ist in Deutschland noch derselbe Tag.
        self.assertEqual((rows["2.49"]["valid_from"], rows["2.49"]["valid_until"]), ("2026-12-07", "2026-12-12"))
        # Angebot der nächsten Woche: beginnt erst am 14.12., die Datenbank zeigt es erst dann.
        self.assertEqual((rows["1.79"]["valid_from"], rows["1.79"]["valid_until"]), ("2026-12-14", "2026-12-19"))

    def test_without_page_data_no_date_is_guessed_from_other_offers(self) -> None:
        html = kaufda_page([], [["PRÉSIDENT", "Meersalzbutter", "ALDI SÜD", "2,49 €"]])
        self.assertIsNone(self.parse(html)[0]["valid_until"])

    def test_card_text_is_the_fallback(self) -> None:
        today = date(2026, 12, 8)
        self.assertEqual(parse_item_valid_until(["Butter", "Noch 4 Tage gültig"], today), date(2026, 12, 12))
        self.assertEqual(parse_item_valid_until(["Nur noch heute gültig"], today), today)
        self.assertEqual(parse_item_valid_until(["Noch bis morgen gültig"], today), date(2026, 12, 9))
        self.assertEqual(parse_item_valid_until(["Gültig bis 15.12.2026"], today), date(2026, 12, 15))
        self.assertIsNone(parse_item_valid_until(["Butter", "1,99 €"], today))

    def test_valid_from_reaches_the_observation(self) -> None:
        row = parsed("KERRYGOLD Original irische Butter", 0.99, ["KERRYGOLD", "0,99 €", "1 kg = 3.96"],
                     valid_until="2026-12-12")
        row["valid_from"] = "2026-12-07"
        observation = offer_records([row], "lidl", "Lidl")[0]["observation"]
        self.assertEqual((observation["valid_from"], observation["valid_until"]), ("2026-12-07", "2026-12-12"))

    def test_failed_queries_keep_the_old_offers_of_that_retailer(self) -> None:
        class Broken(Exception):
            response = type("Response", (), {"status_code": 503})()

        def fetch(slug, query):
            raise Broken()

        _, summary = collect(fetch=fetch, sleep=lambda _: None)
        self.assertEqual(summary["complete_retailers"], [])

    def test_retire_hides_only_older_offers_of_complete_retailers(self) -> None:
        calls = []

        class Query:
            def __init__(self):
                self.filters = []

            def update(self, values):
                self.values = values
                return self

            def eq(self, *args):
                self.filters.append(("eq",) + args)
                return self

            def lt(self, *args):
                self.filters.append(("lt",) + args)
                return self

            def execute(self):
                calls.append((self.values, self.filters))
                return type("Result", (), {"data": [{"id": 1}, {"id": 2}]})()

        client = type("Client", (), {"table": lambda self, name: Query()})()
        self.assertEqual(retire_missing(client, ["lidl"], "2026-12-08T05:30:00+00:00"), 2)
        values, filters = calls[0]
        self.assertEqual(values, {"is_public": False, "review_reasons": ["kaufda_not_listed"]})
        self.assertIn(("eq", "retailer_id", "lidl"), filters)
        self.assertIn(("lt", "observed_at", "2026-12-08T05:30:00+00:00"), filters)
