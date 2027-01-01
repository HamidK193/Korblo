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
    # Die Kategorie-Regeln selbst prüft test_category_taxonomy.py.
    def test_category_for_returns_the_korblo_main_category(self) -> None:
        self.assertEqual(category_for(["en:fruit-juices"], "Apfel"), "Getränke")
        self.assertEqual(category_for([]), "Sonstiges")

    def test_build_records_passes_name_to_category_fallback(self) -> None:
        record = build_records(item(product={"product_name": "Shampoo", "source": "off", "quantity": "250 ml"}),
                               {}, None, TODAY)
        self.assertEqual(record["product"]["category"], "Drogerie & Haushalt")
        self.assertEqual(record["product"]["subcategory"], "Körperpflege")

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

    def test_unit_price_bounds(self) -> None:
        ok, per, unit = unit_price_plausible(Decimal("0.71"), package_for({"quantity": "150 g"}))
        self.assertEqual((ok, per, unit), (True, Decimal("4.73"), "kg"))
        self.assertFalse(unit_price_plausible(Decimal("71.00"), package_for({"quantity": "150 g"}))[0])


class BuildRecordsTests(unittest.TestCase):
    def test_reviewed_pack_applies_to_new_prices_without_changing_the_source(self) -> None:
        product = {"source": "off", "product_name": "Kornmühle Müsliriegel",
                   "quantity": "8 x 50 g = 200 g", "product_quantity": 400, "product_quantity_unit": "g"}
        new_price = item(id=999999, product_code="4316268686273", product=product, price=1.49,
                         price_is_discounted=False, price_without_discount=None)
        original = deepcopy(new_price)
        record = build_records(new_price, {}, None, TODAY)
        self.assertEqual(new_price, original)
        self.assertEqual(record["product"]["package_size"], "8 × 25 g")
        package = record["article"]["package"]
        self.assertEqual((package["count"], package["amount"], package["unit"]), (8, "25", "g"))
        self.assertEqual(Decimal(package["total"]), 200)
        obs = record["observation"]
        self.assertEqual((obs["unit_price"], obs["unit"]), ("7.45", "kg"))

    def test_reviewed_pack_requires_matching_gtin_and_original_quantity(self) -> None:
        other = build_records(item(product={"quantity": "8 x 50 g = 200 g"}), {}, None, TODAY)
        self.assertEqual(other["product"]["package_size"], "8 x 50 g = 200 g")
        changed = build_records(item(product_code="4316268686273", product={"quantity": "8 x 50 g"}),
                                {}, None, TODAY)
        self.assertEqual(changed["product"]["package_size"], "8 × 50 g")
        self.assertEqual(Decimal(changed["article"]["package"]["total"]), 400)

    def test_verified_german_observation_is_published_with_source(self) -> None:
        records = build_records(item(), {}, FakeChecker("no_match"), TODAY)
        obs = records["observation"]
        self.assertTrue(obs["is_public"])
        self.assertEqual(obs["product_id"], "gtin_4002971010107")
        self.assertEqual(obs["product_name"], "Almighurt Erdbeere Ehrmann")
        self.assertEqual(records["article"]["automatic_values"]["source_name"], "Ehrmann Almighurt - Erdbeere")
        self.assertEqual((obs["offer_type"], obs["regular_price"]), ("sale", "0.89"))
        self.assertEqual(obs["location_source_ref"], "way/28390567")
        self.assertEqual(obs["source_license"], "ODbL 1.0")
        self.assertEqual(records["article"]["review_status"], "verified")
        self.assertEqual(records["product"]["category"], "Milch, Molkerei & Eier")
        self.assertEqual(records["product"]["subcategory"], "Joghurt & Quark")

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
        self.assertEqual(candidate_terms("Ehrmann Almighurt Erdbeere", "Milch, Molkerei & Eier")[:3],
                         ["Joghurt", "Milch", "Butter"])
        self.assertEqual(candidate_terms("Weihenstephan Butter", "Milch, Molkerei & Eier")[0], "Butter")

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

    CURATED = {"milk_15": ("Milch, Molkerei & Eier", "Milch & Milchgetränke")}

    class Client:
        def __init__(self):
            self.products = [
                {"id": "a", "category": "Sonstiges", "subcategory": None, "name": "Ketchup", "barcodes": []},
                {"id": "b", "category": "Sonstiges", "subcategory": None, "name": "Hundekuchen", "barcodes": []},
                {"id": "c", "category": "Sonstiges", "subcategory": None, "name": "Unbekannt", "barcodes": ["123"]},
                {"id": "d", "category": "Sonstiges", "subcategory": "Sonstiges", "name": "Unbekannt", "barcodes": []},
                {"id": "e", "category": "Molkerei", "subcategory": None, "name": "Ketchup", "barcodes": []},
                {"id": "gtin_456", "category": "Trockenware", "subcategory": None, "name": "Unbekannt", "barcodes": []},
                {"id": "milk_15", "category": "Molkerei", "subcategory": None, "name": "Ketchup", "barcodes": []},
            ]
            self.off = [{"gtin": "123", "categories_tags": ["en:spices"]},
                        {"gtin": "456", "categories_tags": ["en:coconut-milks"]}]
            self.updates, self.upserts = [], {}

        def table(self, name):
            return CategoryMaintenanceTests.Query(self, name)

    class Query:
        def __init__(self, client, table):
            self.client, self.table = client, table
            self.filters, self.cap, self.values, self.upserted = [], None, None, None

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

        def upsert(self, rows):
            self.upserted = rows
            return self

        def execute(self):
            if self.upserted is not None:
                self.client.upserts[self.table] = deepcopy(self.upserted)
                return SimpleNamespace(data=deepcopy(self.upserted))
            rows = {"products": self.client.products, "off_products": self.client.off}.get(
                self.table, getattr(self.client, "tables", {}).get(self.table, []))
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
        report = recategorize(client, batch_size=2, curated=self.CURATED)
        self.assertEqual(client.products, original)
        self.assertEqual((client.updates, client.upserts), ([], {}))
        self.assertEqual((report["scanned"], report["would_change"], report["written"]), (7, 6, 0))

    def test_apply_moves_every_product_in_batches_and_uses_curated_values(self):
        from recategorize_products import recategorize
        client = self.Client()
        report = recategorize(client, apply=True, batch_size=2, curated=self.CURATED)
        self.assertEqual((report["scanned"], report["would_change"], report["written"]), (7, 6, 6))
        rows = {row["id"]: (row["category"], row["subcategory"]) for row in client.products}
        self.assertEqual(rows["a"], ("Kochen & Backen", "Saucen, Senf & Ketchup"))
        self.assertEqual(rows["b"], ("Tierfutter", "Hund"))
        self.assertEqual(rows["c"], ("Kochen & Backen", "Gewürze & Brühe"))
        self.assertEqual(rows["d"], ("Sonstiges", "Sonstiges"))
        self.assertEqual(rows["e"], ("Kochen & Backen", "Saucen, Senf & Ketchup"))
        self.assertEqual(rows["gtin_456"], ("Kochen & Backen", "Konserven & Hülsenfrüchte"))
        self.assertEqual(rows["milk_15"], ("Milch, Molkerei & Eier", "Milch & Milchgetränke"))
        for changed, values in client.updates:
            self.assertLessEqual(len(changed), 2)
            self.assertEqual(set(values), {"category", "subcategory", "basic_type", "extra_categories"})
        self.assertIn({"id": "vorrat/saucen", "name": "Saucen, Senf & Ketchup", "parent_id": "vorrat", "position": 5},
                      client.upserts["catalog_categories"])
        self.assertIn("butter_250", {row["id"] for row in client.upserts["product_types"]})
        self.assertEqual(recategorize(client, apply=True, batch_size=2, curated=self.CURATED)["written"], 0)

    def test_offer_products_keep_the_import_category_not_one_from_the_short_name(self):
        from recategorize_products import recategorize
        client = self.Client()
        client.products = [
            {"id": "offer_cat", "category": "Tierfutter", "subcategory": "Katze", "name": "Whiskas mit Huhn",
             "barcodes": []},
            {"id": "offer_old", "category": "Getränke", "subcategory": "Bier", "name": "Premium Beer", "barcodes": []},
        ]
        client.tables = {"catalog_articles": [
            {"product_id": "offer_cat", "source": "kaufDA Angebot", "brand_name": "Whiskas",
             "evidence_url": "https://www.kaufda.de/Rewe/Sortiment/Katzenfutter",
             "automatic_values": {"source_name": "Whiskas Mit Huhn"}}]}
        report = recategorize(client, apply=True, batch_size=2, curated=self.CURATED)
        rows = {row["id"]: (row["category"], row["subcategory"]) for row in client.products}
        # Name allein wäre „Sonstiges“: Der Suchbegriff der kaufDA-Seite entscheidet wie beim Import.
        self.assertEqual(rows["offer_cat"], ("Tierfutter", "Katze"))
        # Ohne Angebotsartikel bleibt die Kategorie, statt nach „Sonstiges“ zu fallen.
        self.assertEqual(rows["offer_old"], ("Getränke", "Bier"))
        self.assertEqual(report["written"], 0)

    def test_basic_type_uses_the_article_package_when_the_product_has_none(self):
        from recategorize_products import recategorize
        client = self.Client()
        # Open-Prices-Produkt ohne Menge in Open Food Facts: „unbekannt“ am Produkt, die Packung nur am Artikel.
        client.products = [{"id": "gtin_4316268460989", "category": "Brot & Backwaren", "subcategory": None,
                            "name": "Toastbrot Kornmühle", "package_size": "unbekannt", "barcodes": []}]
        client.tables = {"catalog_articles": [
            {"product_id": "gtin_4316268460989", "package": {"unit": "g", "count": 1, "total": "5E+2",
                                                            "amount": "5E+2", "original": "500 g"}}]}
        recategorize(client, apply=True, batch_size=2, curated=self.CURATED)
        self.assertEqual(client.products[0]["basic_type"], "toast_500")

    def test_extra_categories_are_written_and_skipped_without_the_column(self):
        from agent_common import has_column
        from recategorize_products import recategorize
        client = self.Client()
        client.products.append({"id": "v", "category": "Sonstiges", "subcategory": None,
                                "name": "Veganer Gouda-Style", "barcodes": []})
        report = recategorize(client, apply=True, batch_size=2, curated=self.CURATED)
        row = next(row for row in client.products if row["id"] == "v")
        self.assertEqual((row["category"], row["extra_categories"]), ("Vegetarisch & vegan", ["Käse"]))
        self.assertEqual(next(r for r in client.products if r["id"] == "a")["extra_categories"], [])
        self.assertEqual(report["extra_categories"], {"Käse": 1})
        # Ein zweiter Lauf schreibt nichts mehr, auch nicht die leeren Listen.
        self.assertEqual(recategorize(client, apply=True, batch_size=2, curated=self.CURATED)["written"], 0)

        class WithoutExtras(self.Client):
            def table(self, name):
                query = super().table(name)
                select = query.select

                def strict(columns):
                    if "extra_categories" in columns:
                        raise RuntimeError("column products.extra_categories does not exist")
                    return select(columns)
                query.select = strict
                return query

        old = WithoutExtras()
        self.assertFalse(has_column(old, "products", "extra_categories"))
        recategorize(old, apply=True, batch_size=2, curated=self.CURATED)
        self.assertTrue(all("extra_categories" not in values for _, values in old.updates))

    def test_new_optional_columns_are_dropped_until_the_migration_exists(self):
        from agent_common import drop_missing_columns

        class Broken:
            def table(self, _):
                raise RuntimeError("column products.subcategory does not exist")

        rows = [{"id": "a", "category": "Getränke", "subcategory": "Wasser"}]
        self.assertEqual(drop_missing_columns(Broken(), "products", rows, "subcategory"),
                         [{"id": "a", "category": "Getränke"}])
        self.assertEqual(drop_missing_columns(self.Client(), "products", rows, "subcategory"), rows)

    def test_coverage_denominator_and_fallbacks(self):
        from category_coverage import coverage
        result = coverage([{"name": "Senf", "tags": []}, {"name": "Unbekannt"}], 100)
        self.assertEqual((result["sonstiges_after"], result["after_percent_total"]), (1, 1))
        self.assertEqual(coverage([], 100)["after_percent_sample"], 0)
        with self.assertRaises(ValueError):
            coverage([{}], 0)


if __name__ == "__main__":
    unittest.main()
