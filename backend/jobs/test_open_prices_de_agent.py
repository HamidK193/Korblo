import unittest
from copy import deepcopy
from datetime import date
from decimal import Decimal
from types import SimpleNamespace

from kaufda_check import KaufdaChecker, candidate_terms, name_similarity
import open_prices_de_agent as agent
from open_prices_de_agent import build_records, category_for, package_for, unit_price_plausible

TODAY = date(2026, 10, 7)


def item(**overrides):
    base = {
        "id": 342096, "type": "PRODUCT", "product_code": "4002971010107", "price": 0.71, "price_per": None,
        "currency": "EUR", "date": "2026-10-06", "price_is_discounted": True, "price_without_discount": 0.89,
        "duplicate_of": None, "proof_id": 1, "location_osm_type": "WAY", "location_osm_id": 28390567,
        "location": {"osm_address_country_code": "DE", "osm_brand": "Netto Marken-Discount",
                     "osm_name": "Netto", "osm_address_city": "Villingen-Schwenningen"},
        "product": {"source": "off", "product_name": "Almighurt - Erdbeere", "brands": "Ehrmann",
                    "quantity": "150 g", "categories_tags": ["en:dairies", "en:yogurts"]},
    }
    base.update(overrides)
    return base


class FakeChecker:
    def __init__(self, status):
        self.status = status

    def check(self, *args):
        return {"status": self.status}


class PackageAndCategoryTests(unittest.TestCase):
    def test_additional_tag_rules(self) -> None:
        examples = {
            "Drogerie": "dietary-supplements vitamins open-beauty-facts hygiene personal-care health-beauty hair shampoos "
                        "deodorants soaps shower-gels suncare sunscreen sun-protections toothpastes household-supplies "
                        "detergents home-garden kitchen-dining face bodylotion nahrungsergaenzung koerperpflege "
                        "zahnpasta spuelmittel putzmittel duschbad",
            "Tiefkühl": "tiefkuehlprodukte",
            "Trockenware": "nut-butters peanut-butters almond-butters cashew-butters coconut-milks coconut-creams "
                           "coconut-milk spices seasonings mustards ketchups pestos vinegars pickles preserves broths "
                           "bouillon cooking-helpers dried-products bread-coverings honey jams marmalades syrups "
                           "plant-based-spreads tofu tempeh seitan konserven gewuerz brotaufstrich pflanzenoele pflanzenfette",
            "Frische": "meat-alternatives meat-analogues fish-analogues meat-cuts-substitutes cutlets-substitutes "
                       "ham-substitutes vegetarian vegan-patties plant-based-breaded sandwiches wraps burritos "
                       "hamburgers cheeseburgers falafels desserts puddings mousses purees",
            "Getränke": "spirits liqueurs ciders oat-milks soy-milks almond-milks rice-milks getraenke",
            "Molkerei": "milchprodukte",
            "Süßigkeiten": "snacks protein-bars popcorn sweet-pies",
            "Backen": "sugar-substitutes puddingpulver backzutaten backmischungen fertigteig dessert-mixes "
                      "mixes-for-jelly-desserts sweeteners food-additives yeast pastry-helpers cocoa food-decorations "
                      "sprinkles bicarbonates gelatin thickeners",
        }
        for expected, tags in examples.items():
            for tag in tags.split():
                with self.subTest(tag=tag):
                    self.assertEqual(category_for(["en:" + tag]), expected)

    def test_german_names_and_untranslated_tags(self) -> None:
        examples = {
            "Drogerie": ["Shampoo", "Spülmittel", "Zahnpasta", "Körperpflege", "Vitamin C", "Toilettenpapier",
                         "Garnier Wahre Schätze Spülung, Kokosmilch & Macadamia"],
            "Baby": ["Babybrei", "Folgemilch"],
            "Tierbedarf": ["Hundekuchen", "Katzenfutter"],
            "Trockenware": ["Erdnussbutter", "Kokosmilch", "Senf", "Ketchup", "Pesto", "Gemüsebrühe", "Konserven"],
            "Frische": ["Veganer Aufschnitt", "Vegane Butter", "Milchreis", "Falafel", "Pudding", "Wrap", "Eier"],
            "Getränke": ["Hafer Drink", "Sojamilch", "Hafer-Drink", "Reis Drink", "Mandel Drink", "Kokosdrink",
                         "Rotwein", "Bier", "Mineralwasser", "Solevita Multivitaminsaft"],
            "Molkerei": ["Butter", "Joghurt", "Frischkäse"],
            "Fleisch": ["Hähnchen", "Lachs", "Salami", "Mortadella mit Pistazien",
                        "Hofmaier Hähnchenfleisch in eigenem Saft", "Rewe Thunfisch in eigenem Saft"],
            "Backen": ["Backmischung", "Puddingpulver", "Kakaopulver"],
            "Backwaren": ["Brot", "Brötchen"],
            "Süßigkeiten": ["Schokolade", "Kekse", "Chips", "Vegane Schokolade"],
            "Obst": ["Bananen", "Äpfel"],
            "Gemüse": ["Kartoffeln", "Rote Bete"],
            "Tiefkühl": ["Tiefkühlpizza", "Speiseeis"],
        }
        for expected, names in examples.items():
            for name in names:
                with self.subTest(name=name):
                    self.assertEqual(category_for([], name), expected)
        for tags, expected in [(["en:Milchprodukte"], "Molkerei"),
                               (["de:Spülmittel"], "Drogerie"), (["en:Pflanzliche Brotaufstriche"], "Trockenware"),
                               (["en:Gewürzmittel"], "Trockenware"), (["en:Konserven"], "Trockenware")]:
            self.assertEqual(category_for(tags), expected)

    def test_category_boundaries_and_tag_precedence(self) -> None:
        for name in ["Butterfly", "Eisenschraube", "Weinregal", "Reisebeutel", "Bio", "Unbekannt", ""]:
            with self.subTest(name=name):
                self.assertEqual(category_for(None, name), "Sonstiges")
        self.assertEqual(category_for(["en:dairies", "en:coconut-milks"]), "Trockenware")
        self.assertEqual(category_for(
            ["en:coconut-milks-and-creams", "en:plant-based-creams-for-cooking"], "Bio-Kokosmilch"
        ), "Trockenware")
        self.assertEqual(category_for(
            ["en:beverages", "en:oat-based-drinks", "en:milk-substitutes"], "Haferdrink"
        ), "Getränke")
        self.assertEqual(category_for(["en:dairies", "en:peanut-butters"]), "Trockenware")
        self.assertEqual(category_for(["en:frozen-desserts"], "Pudding"), "Tiefkühl")
        self.assertEqual(category_for(["en:baby-food"], "Bananen"), "Baby")
        self.assertEqual(category_for(["en:dairies"], "Shampoo"), "Molkerei")
        self.assertEqual(category_for(["en:fruit-juices"], "Apfel"), "Getränke")

    def test_build_records_passes_name_to_category_fallback(self) -> None:
        record = build_records(item(product={"product_name": "Shampoo", "source": "off", "quantity": "250 ml"}),
                               {}, None, TODAY)
        self.assertEqual(record["product"]["category"], "Drogerie")

    def test_package_spellings(self) -> None:
        self.assertEqual(Decimal(package_for({"quantity": "300 g ℮"})["total"]), 300)
        self.assertEqual(Decimal(package_for({"quantity": "4 x 35 g = 140 g"})["total"]), 140)
        self.assertEqual(Decimal(package_for({"quantity": "300 g (6 x 50 g)"})["total"]), 300)
        self.assertEqual(Decimal(package_for({"quantity": "1 Liter"})["total"]), 1000)
        self.assertEqual(Decimal(package_for({"quantity": "2 * 365 g (730 g)"})["total"]), 730)
        self.assertIsNone(package_for({"quantity": "Füllmenge: 350g Abtropfgewicht: 180g"}))

    def test_structured_quantity_fallback(self) -> None:
        self.assertEqual(Decimal(package_for({"product_quantity": 500, "product_quantity_unit": "g"})["total"]), 500)
        self.assertIsNone(package_for({}))

    def test_category_uses_most_specific_tag(self) -> None:
        self.assertEqual(category_for(["en:plant-based-foods-and-beverages", "en:beverages", "en:fruit-juices"]),
                         "Getränke")
        self.assertEqual(category_for(["en:dairies", "en:yogurts"]), "Molkerei")
        self.assertEqual(category_for([]), "Sonstiges")

    def test_unit_price_bounds(self) -> None:
        ok, per, unit = unit_price_plausible(Decimal("0.71"), package_for({"quantity": "150 g"}))
        self.assertEqual((ok, per, unit), (True, Decimal("4.73"), "kg"))
        self.assertFalse(unit_price_plausible(Decimal("71.00"), package_for({"quantity": "150 g"}))[0])


class BuildRecordsTests(unittest.TestCase):
    def test_verified_german_observation_is_published_with_source(self) -> None:
        records = build_records(item(), {}, FakeChecker("no_match"), TODAY)
        obs = records["observation"]
        self.assertTrue(obs["is_public"])
        self.assertEqual(obs["product_id"], "gtin_4002971010107")
        self.assertEqual(obs["product_name"], "Ehrmann Almighurt - Erdbeere")
        self.assertEqual((obs["offer_type"], obs["regular_price"]), ("sale", "0.89"))
        self.assertEqual(obs["location_source_ref"], "way/28390567")
        self.assertEqual(obs["source_license"], "ODbL 1.0")
        self.assertEqual(records["article"]["review_status"], "verified")
        self.assertEqual(records["product"]["category"], "Molkerei")

    def test_kaufda_mismatch_keeps_price_internal(self) -> None:
        records = build_records(item(), {}, FakeChecker("mismatch"), TODAY)
        self.assertFalse(records["observation"]["is_public"])
        self.assertEqual(records["article"]["review_status"], "verified")
        self.assertIn("kaufda_price_mismatch", records["observation"]["review_reasons"])

    def test_matches_known_store(self) -> None:
        store = {"id": "s1", "retailer_id": "netto_md", "state": "Baden-Württemberg"}
        obs = build_records(item(), {"way/28390567": store}, None, TODAY)["observation"]
        self.assertEqual((obs["store_id"], obs["region"]), ("s1", "Baden-Württemberg"))

    def test_out_of_scope_items_are_skipped(self) -> None:
        self.assertIsNone(build_records(item(location={"osm_address_country_code": "FR"}), {}, None, TODAY))
        self.assertIsNone(build_records(item(price_per="KILOGRAM"), {}, None, TODAY))
        self.assertIsNone(build_records(item(product_code="123"), {}, None, TODAY))
        self.assertIsNone(build_records(item(duplicate_of=5), {}, None, TODAY))
        self.assertIsNone(build_records(item(location_osm_type="RELATION"), {}, None, TODAY))

    def test_old_observation_stays_internal(self) -> None:
        records = build_records(item(date="2026-06-01"), {}, None, TODAY)
        self.assertIn("too_old", records["observation"]["review_reasons"])
        self.assertFalse(records["observation"]["is_public"])

    def test_unknown_quantity_needs_review(self) -> None:
        records = build_records(item(product={"source": "off", "product_name": "Joghurt"}), {}, None, TODAY)
        self.assertFalse(records["observation"]["is_public"])
        self.assertIn("quantity_ambiguous", records["observation"]["review_reasons"])


class KaufdaCheckTests(unittest.TestCase):
    def test_terms_prefer_shared_shelf_terms(self) -> None:
        self.assertEqual(candidate_terms("Ehrmann Almighurt Erdbeere", "Molkerei")[:3], ["Joghurt", "Käse", "Milch"])
        self.assertEqual(candidate_terms("Weihenstephan Butter", "Molkerei")[0], "Butter")

    def test_similarity_and_mismatch(self) -> None:
        self.assertGreaterEqual(name_similarity("Ehrmann Almighurt Erdbeere", "Ehrmann Almighurt"), 0.5)
        checker = KaufdaChecker(budget=0)
        checker.cache[("lidl", "Butter")] = [{"product_name": "Meggle Feine Butter", "price": "1.39"}]
        self.assertEqual(checker.check("lidl", "Meggle Feine Butter", "Molkerei", 1.49)["status"], "ok")
        self.assertEqual(checker.check("lidl", "Meggle Feine Butter", "Molkerei", 3.99)["status"], "mismatch")
        self.assertEqual(checker.check("dm", "Meggle Feine Butter", "Molkerei", 3.99)["status"], "unavailable")


class PagingTests(unittest.TestCase):
    class _Response:
        def __init__(self, status: int) -> None:
            self.status_code = status

        def raise_for_status(self) -> None:
            raise AssertionError("must not raise for 404 past the last page")

    class _Session:
        def __init__(self, status: int) -> None:
            self.status = status

        def get(self, *_args, **_kwargs):
            return PagingTests._Response(self.status)

    def test_404_after_first_page_ends_paging(self) -> None:
        result = agent.get_page(self._Session(404), {"page": 18})
        self.assertEqual(result, {"items": []})


class CategoryMaintenanceTests(unittest.TestCase):
    def test_coverage_counts_against_whole_catalog_and_checks_target(self):
        from category_coverage import coverage
        report = coverage([{"name": "Pesto", "tags": []}, {"name": "Unbekannt", "tags": []}], 100)
        self.assertEqual((report["sonstiges_before"], report["sonstiges_after"]), (2, 1))
        self.assertEqual(report["after_percent_total"], 1)
        self.assertEqual(report["after_percent_sample"], 50)
        unknown = [{"name": "Unbekannt"}] * 1401
        self.assertFalse(coverage(unknown, 28427)["target_met"])
        self.assertTrue(coverage(unknown[:1400], 28427)["target_met"])
        self.assertFalse(coverage(unknown[:1400], 28000)["target_met"])

    class Client:
        def __init__(self):
            self.products = [
                {"id": "a", "category": "Sonstiges", "name": "Ketchup", "barcodes": []},
                {"id": "b", "category": "Sonstiges", "name": "Hundekuchen", "barcodes": []},
                {"id": "c", "category": "Sonstiges", "name": "Unbekannt", "barcodes": ["123"]},
                {"id": "d", "category": "Sonstiges", "name": "Unbekannt", "barcodes": []},
                {"id": "e", "category": "Molkerei", "name": "Ketchup", "barcodes": []},
                {"id": "gtin_456", "category": "Sonstiges", "name": "Unbekannt", "barcodes": []},
            ]
            self.off = [{"gtin": "123", "categories_tags": ["en:spices"]},
                        {"gtin": "456", "categories_tags": ["en:coconut-milks"]}]
            self.updates = []

        def table(self, name):
            return CategoryMaintenanceTests.Query(self, name)

    class Query:
        def __init__(self, client, table):
            self.client, self.table = client, table
            self.filters, self.cap, self.values = [], None, None

        def select(self, _):
            return self

        def eq(self, key, value):
            self.filters.append(lambda row: row[key] == value)
            return self

        def gt(self, key, value):
            self.filters.append(lambda row: row[key] > value)
            return self

        def in_(self, key, values):
            self.filters.append(lambda row: row[key] in values)
            return self

        def order(self, _):
            return self

        def limit(self, size):
            self.cap = size
            return self

        def update(self, values):
            self.values = values
            return self

        def execute(self):
            rows = self.client.products if self.table == "products" else self.client.off
            rows = [row for row in rows if all(predicate(row) for predicate in self.filters)]
            rows = sorted(rows, key=lambda row: row.get("id", row.get("gtin")))[:self.cap]
            if self.values is not None:
                self.client.updates.append((deepcopy(rows), self.values))
                for row in rows:
                    row.update(self.values)
            return SimpleNamespace(data=deepcopy(rows))

    def test_recategorization_is_read_only_by_default(self):
        from recategorize_products import recategorize
        client = self.Client()
        original = deepcopy(client.products)
        report = recategorize(client, batch_size=2)
        self.assertEqual(client.products, original)
        self.assertEqual(client.updates, [])
        self.assertEqual((report["scanned"], report["would_change"], report["written"]), (5, 4, 0))

    def test_apply_batches_only_changed_sonstiges_and_does_not_skip_pages(self):
        from recategorize_products import recategorize
        client = self.Client()
        report = recategorize(client, apply=True, batch_size=2)
        self.assertEqual((report["scanned"], report["would_change"], report["written"]), (5, 4, 4))
        categories = {row["id"]: row["category"] for row in client.products}
        self.assertEqual(categories, {"a": "Trockenware", "b": "Tierbedarf", "c": "Trockenware",
                                      "d": "Sonstiges", "e": "Molkerei", "gtin_456": "Trockenware"})
        for rows, values in client.updates:
            self.assertLessEqual(len(rows), 2)
            self.assertEqual(set(values), {"category"})
            self.assertTrue(all(row["category"] == "Sonstiges" for row in rows))
        self.assertEqual(recategorize(client, apply=True, batch_size=2)["written"], 0)

    def test_coverage_denominator_and_fallbacks(self):
        from category_coverage import coverage
        result = coverage([{"name": "Senf", "tags": []}, {"name": "Unbekannt"}], 100)
        self.assertEqual((result["sonstiges_after"], result["after_percent_total"]), (1, 1))
        self.assertEqual(coverage([], 100)["after_percent_sample"], 0)
        with self.assertRaises(ValueError):
            coverage([{}], 0)


if __name__ == "__main__":
    unittest.main()
