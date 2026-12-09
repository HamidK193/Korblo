import unittest
from datetime import date
from unittest.mock import patch

import open_prices_de_agent
from catalog_identity import load_rules, parse_package
from kaufda_offers_agent import collect, offer_records
from price_checks import (
    REGULAR_PRICE_DROPPED, UNIT_PRICE_DROPPED, UNIT_PRICE_RECOMPUTED, check_regular_price, check_unit_price,
    correction_counts, sanitize_observation,
)
from price_update_job import collect_prices
from test_kaufda_offers_agent import kaufda_page, parsed
from test_open_prices_de_agent import TODAY, FakeChecker, item
from test_price_update_job import TEST_PRODUCT, observation


class UnitPriceTests(unittest.TestCase):
    def test_wrong_unit_price_is_recomputed_from_price_and_quantity(self) -> None:
        # Heinz 400 ml für 1,99 € mit 2,49 €/l (Prüfung 09.12.2026): richtig sind 4,98 €/l.
        self.assertEqual(check_unit_price("1.99", "2.49", "l", parse_package("400 ml")),
                         ("4.98", "l", UNIT_PRICE_RECOMPUTED))
        self.assertEqual(check_unit_price("1.29", "16.13", "kg", parse_package("150 g")),
                         ("8.60", "kg", UNIT_PRICE_RECOMPUTED))

    def test_small_deviations_and_cent_rounding_are_kept(self) -> None:
        self.assertEqual(check_unit_price("0.99", "3.96", "kg", parse_package("250 g")), ("3.96", "kg", None))
        self.assertEqual(check_unit_price("1.69", "3.50", "l", parse_package("500 ml")), ("3.50", "l", None))
        # 80 Feuchttücher für 1,99 €: 0,0249 €/Stück steht gerundet als 0,02 € da.
        self.assertEqual(check_unit_price("1.99", "0.02", "Stück", parse_package("80 Stück")),
                         ("0.02", "Stück", None))

    def test_unreliable_quantity_drops_a_contradicting_unit_price(self) -> None:
        self.assertEqual(check_unit_price("1.99", "2.49", "l", parse_package("400 ml"), quantity_reliable=False),
                         (None, None, UNIT_PRICE_DROPPED))
        self.assertEqual(check_unit_price("0.99", "3.96", "kg", parse_package("250 g"), quantity_reliable=False),
                         ("3.96", "kg", None))

    def test_without_comparable_quantity_nothing_changes(self) -> None:
        self.assertEqual(check_unit_price("1.99", "2.49", "l", None), ("2.49", "l", None))
        self.assertEqual(check_unit_price("1.99", "2.49", "kg", parse_package("400 ml")), ("2.49", "kg", None))
        self.assertEqual(check_unit_price("1.99", None, None, parse_package("400 ml")), (None, None, None))

    def test_broken_unit_price_is_dropped(self) -> None:
        self.assertEqual(check_unit_price("1.99", "abc", "l", parse_package("400 ml")),
                         (None, None, UNIT_PRICE_DROPPED))
        self.assertEqual(check_unit_price("1.99", "0", "l", parse_package("400 ml")),
                         (None, None, UNIT_PRICE_DROPPED))


class RegularPriceTests(unittest.TestCase):
    def test_discount_of_half_or_more_drops_the_regular_price(self) -> None:
        self.assertEqual(check_regular_price("0.99", "2.99"), (None, REGULAR_PRICE_DROPPED))  # −67 %
        self.assertEqual(check_regular_price("1.00", "2.00"), (None, REGULAR_PRICE_DROPPED))  # genau −50 %
        self.assertEqual(check_regular_price("0.79", "1.69"), (None, REGULAR_PRICE_DROPPED))  # −53 %

    def test_ordinary_discounts_and_missing_values_stay(self) -> None:
        self.assertEqual(check_regular_price("1.53", "3.00"), ("3.00", None))  # −49 %
        self.assertEqual(check_regular_price("0.71", "0.89"), ("0.89", None))
        self.assertEqual(check_regular_price("1.99", None), (None, None))
        self.assertEqual(check_regular_price("1.99", "1.99"), ("1.99", None))


class SanitizeObservationTests(unittest.TestCase):
    def test_price_stays_and_old_values_are_kept_internally(self) -> None:
        row = {"price": "1.99", "unit_price": "2.49", "unit": "l", "regular_price": "4.49", "raw_payload": {}}
        corrections = sanitize_observation(row, parse_package("400 ml"))
        self.assertEqual(corrections, [UNIT_PRICE_RECOMPUTED, REGULAR_PRICE_DROPPED])
        self.assertEqual((row["price"], row["unit_price"], row["unit"], row["regular_price"]),
                         ("1.99", "4.98", "l", None))
        self.assertEqual(row["raw_payload"]["price_checks"]["before"],
                         {"unit_price": "2.49", "unit": "l", "regular_price": "4.49"})

    def test_plausible_observation_is_untouched(self) -> None:
        row = {"price": "0.99", "unit_price": "3.96", "unit": "kg", "regular_price": "1.49", "raw_payload": {}}
        self.assertEqual(sanitize_observation(row, parse_package("250 g")), [])
        self.assertEqual(row, {"price": "0.99", "unit_price": "3.96", "unit": "kg", "regular_price": "1.49",
                               "raw_payload": {}})

    def test_counts_always_name_every_correction(self) -> None:
        from collections import Counter
        self.assertEqual(correction_counts(Counter([REGULAR_PRICE_DROPPED, REGULAR_PRICE_DROPPED])),
                         {UNIT_PRICE_RECOMPUTED: 0, UNIT_PRICE_DROPPED: 0, REGULAR_PRICE_DROPPED: 2})


class ImporterTests(unittest.TestCase):
    def test_kaufda_drops_implausible_regular_price_but_keeps_the_offer(self) -> None:
        rows = [parsed("Landliebe Butter", 0.99, ["Landliebe", "Butter", "EDEKA", "0,99 €", "2,99 €", "1 kg = 3.96"]),
                parsed("Kerrygold Butter", 1.99, ["Kerrygold", "Butter", "EDEKA", "1,99 €", "UVP", "3,29 €",
                                                  "1 kg = 7.96"])]
        records = offer_records(rows, "edeka", "Edeka")
        landliebe, kerrygold = (record["observation"] for record in records)
        self.assertEqual((landliebe["price"], landliebe["regular_price"], landliebe["is_public"]),
                         ("0.99", None, True))
        self.assertEqual(records[0]["corrections"], [REGULAR_PRICE_DROPPED])
        self.assertEqual((kerrygold["regular_price"], records[1]["corrections"]), ("3.29", []))

    def test_kaufda_drops_unit_price_when_the_rounded_pack_does_not_fit(self) -> None:
        # 2,09 € ÷ 0,22 €/Stück = 9,5 Eier → Packung 10 Stück; 0,22 € passt nicht zu 0,209 €.
        records = offer_records([parsed("Eier Bodenhaltung", 2.09, ["Eier", "2,09 €", "1 Stück = 0.22"])],
                                "edeka", "Edeka")
        observation = records[0]["observation"]
        self.assertEqual((observation["unit_price"], observation["unit"]), (None, None))
        self.assertEqual(records[0]["corrections"], [UNIT_PRICE_DROPPED])

    def test_kaufda_run_report_counts_corrections(self) -> None:
        html = kaufda_page([], [["Landliebe", "Butter", "EDEKA", "0,99 €", "2,99 €", "1 kg = 3.96"]])
        with patch("kaufda_offers_agent.KAUFDA_RETAILERS", {"edeka": ("Edeka", "Edeka")}):
            _, summary = collect(fetch=lambda slug, query: ("https://www.kaufda.de/Edeka", html),
                                 sleep=lambda _: None)
        self.assertEqual(summary["price_checks"][REGULAR_PRICE_DROPPED], 1)
        self.assertEqual(summary["price_checks"][UNIT_PRICE_RECOMPUTED], 0)

    def test_open_prices_drops_implausible_regular_price(self) -> None:
        record = open_prices_de_agent.build_records(item(price=0.40, price_without_discount=0.89), {},
                                                    FakeChecker("no_match"), TODAY)
        observation = record["observation"]
        self.assertEqual((observation["price"], observation["regular_price"]), ("0.40", None))
        self.assertTrue(observation["is_public"])
        self.assertEqual(record["corrections"], [REGULAR_PRICE_DROPPED])
        normal = open_prices_de_agent.build_records(item(), {}, FakeChecker("no_match"), date(2026, 10, 7))
        self.assertEqual((normal["observation"]["regular_price"], normal["corrections"]), ("0.89", []))

    def test_seed_job_reports_price_checks(self) -> None:
        with patch("price_update_job.fetch_open_prices_for_barcode", return_value=[observation()]):
            rows, report = collect_prices([TEST_PRODUCT], load_rules(), {})
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["unit_price"], "1.09")
        self.assertEqual(report["price_checks"], {UNIT_PRICE_RECOMPUTED: 0, UNIT_PRICE_DROPPED: 0,
                                                  REGULAR_PRICE_DROPPED: 0})


if __name__ == "__main__":
    unittest.main()
