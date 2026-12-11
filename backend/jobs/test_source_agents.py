import re
import unittest

from off_products_agent import product_row
from retailer_offers_agent import iso_week_range, parse_rewe, week_label
from osm_stores_agent import RETAILERS, STATES, detect_retailer, normalize, overpass_query, retailer_rows, store_row


class OsmStoresAgentTests(unittest.TestCase):
    def test_detects_chains_by_brand_wikidata_and_name(self) -> None:
        self.assertEqual(detect_retailer({"brand": "Aldi Süd"}), "aldi_sued")
        self.assertEqual(detect_retailer({"brand": "Netto Marken-Discount"}), "netto_md")
        self.assertEqual(detect_retailer({"brand": "Netto", "brand:wikidata": "Q552652"}), "netto_dansk")
        self.assertEqual(detect_retailer({"brand": "E center"}), "edeka")
        self.assertEqual(detect_retailer({"name": "REWE City Kronprinzstraße"}), "rewe")
        self.assertIsNone(detect_retailer({"brand": "Unbekannter Biomarkt"}))
        self.assertIsNone(detect_retailer({"name": "Hitze-Kiosk"}))

    def test_detects_drugstore_and_organic_brands(self) -> None:
        brands = {
            "dm": ("dm", "dm-drogerie markt", "dm Drogeriemarkt"),
            "rossmann": ("Rossmann", "ROSSMANN Drogeriemarkt"),
            "mueller": ("Müller", "Mueller", "Müller Drogeriemarkt"),
            "budni": ("Budni", "Budnikowsky"),
            "denns": ("denn's Biomarkt", "denn’s Biomarkt", "Denns BioMarkt"),
            "alnatura": ("Alnatura", "Alnatura Super Natur Markt"),
            "bio_company": ("BIO COMPANY", "Bio-Company"),
            "basic": ("basic", "basic Bio", "basic Biomarkt", "basic Bio-Supermarkt"),
        }
        for retailer_id, aliases in brands.items():
            for brand in aliases:
                with self.subTest(retailer_id=retailer_id, brand=brand):
                    self.assertEqual(detect_retailer({"brand": brand}), retailer_id)

    def test_ambiguous_chains_require_a_brand_tag(self) -> None:
        for name in ("Bäckerei Müller", "Müller", "Müller Bäckerei", "Müller Metzgerei",
                     "basic", "basic Biomarkt", "basic Lebensmittel"):
            for shop in (None, "bakery", "butcher", "supermarket", "chemist", "organic"):
                with self.subTest(name=name, shop=shop):
                    tags = {"name": name}
                    if shop:
                        tags["shop"] = shop
                    self.assertIsNone(detect_retailer(tags))
        self.assertEqual(detect_retailer({"name": "Müller", "brand": "Müller", "shop": "chemist"}), "mueller")
        self.assertEqual(detect_retailer({"name": "basic", "brand": "basic", "shop": "organic"}), "basic")

    def test_unambiguous_new_chains_keep_name_fallback(self) -> None:
        for name, retailer_id in (("dm-drogerie markt Berlin", "dm"), ("Rossmann Berlin", "rossmann"),
                                  ("Budni Hamburg", "budni"), ("denn's Biomarkt Berlin", "denns"),
                                  ("Alnatura Berlin", "alnatura"), ("BIO COMPANY Berlin", "bio_company")):
            with self.subTest(name=name):
                self.assertEqual(detect_retailer({"name": name}), retailer_id)
        self.assertIsNone(detect_retailer({"brand": "Unbekannt", "name": "dm"}))

    def test_new_retailers_are_ready_for_upsert_with_normalized_aliases(self) -> None:
        rows = {row["id"]: row for row in retailer_rows()}
        for retailer_id in ("dm", "rossmann", "mueller", "budni", "denns", "alnatura", "bio_company", "basic"):
            with self.subTest(retailer_id=retailer_id):
                name, normalized_name, aliases = RETAILERS[retailer_id]
                self.assertEqual(rows[retailer_id], {"id": retailer_id, "name": name, "normalized_name": normalized_name})
                for alias in aliases:
                    self.assertEqual(alias, normalize(alias))
        self.assertEqual(rows["dm"]["name"], "dm-drogerie markt")

    def test_overpass_queries_only_supported_shop_types(self) -> None:
        query = overpass_query("DE-BE")
        self.assertIn('area["ISO3166-2"="DE-BE"]', query)
        match = re.search(r'nwr\["shop"~"([^"]+)"\]', query)
        self.assertIsNotNone(match)
        pattern = match.group(1)
        for shop in ("supermarket", "discount_supermarket", "chemist", "organic"):
            self.assertIsNotNone(re.search(pattern, shop), shop)
        for shop in ("bakery", "butcher", "pharmacy", "organic_food", "not_supermarket"):
            self.assertIsNone(re.search(pattern, shop), shop)

    def test_new_shop_types_still_skip_unknown_brands(self) -> None:
        for shop in ("chemist", "organic"):
            with self.subTest(shop=shop):
                element = {"type": "node", "id": 3, "lat": 52.5, "lon": 13.4,
                           "tags": {"shop": shop, "brand": "Unbekannt"}}
                self.assertIsNone(store_row(element, "Berlin", "now"))
                element["tags"]["brand"] = "dm" if shop == "chemist" else "BIO COMPANY"
                self.assertEqual(store_row(element, "Berlin", "now")["retailer_id"],
                                 "dm" if shop == "chemist" else "bio_company")

    def test_store_row_keeps_address_hours_and_license(self) -> None:
        element = {"type": "way", "id": 42, "center": {"lat": 48.77, "lon": 9.18},
                   "tags": {"brand": "Lidl", "name": "Lidl", "addr:street": "Hauptstraße",
                            "addr:housenumber": "5", "addr:postcode": "70173", "addr:city": "Stuttgart",
                            "opening_hours": "Mo-Sa 07:00-22:00"}}
        row = store_row(element, "Baden-Württemberg", "2026-10-05T03:00:00+00:00")
        self.assertEqual(row["retailer_id"], "lidl")
        self.assertEqual(row["street"], "Hauptstraße 5")
        self.assertEqual(row["opening_hours"], "Mo-Sa 07:00-22:00")
        self.assertEqual(row["source_ref"], "way/42")
        self.assertIn("OpenStreetMap", row["source_license"])
        self.assertEqual(row["id"], store_row(element, "Baden-Württemberg", "later")["id"])

    def test_skips_unknown_chains_and_missing_coordinates(self) -> None:
        self.assertIsNone(store_row({"type": "node", "id": 1, "tags": {"brand": "Lidl"}}, "Bayern", "x"))
        self.assertIsNone(store_row({"type": "node", "id": 2, "lat": 1, "lon": 2, "tags": {"name": "Hofladen"}}, "Bayern", "x"))

    def test_covers_all_federal_states_and_unique_retailer_names(self) -> None:
        self.assertEqual(len(STATES), 16)
        normalized = [norm for _, norm, _ in RETAILERS.values()]
        self.assertEqual(len(normalized), len(set(normalized)))


class OffProductsAgentTests(unittest.TestCase):
    def test_product_row_maps_fields_and_attribution(self) -> None:
        row = product_row("4061461377601", {
            "product_name_de": "Bio Sonnenblumenöl", "brands": "Bio Sonne, Aldi", "quantity": "500 ml",
            "nutriscore_grade": "b", "nutriments": {"fat_100g": 92, "foo": 1, "salt_100g": "x"},
            "image_front_url": "https://images.openfoodfacts.org/x.jpg", "last_modified_t": 1_700_000_000,
        }, "2026-10-05T03:00:00+00:00")
        self.assertEqual(row["brand"], "Bio Sonne")
        self.assertEqual(row["nutriments"], {"fat_100g": 92})
        self.assertEqual(row["image_license"], "CC BY-SA 3.0")
        self.assertEqual(row["data_license"], "ODbL 1.0")
        self.assertTrue(row["source_url"].endswith("/product/4061461377601"))

    def test_only_the_reviewed_photo_stays_approved(self) -> None:
        product = {"product_name": "Joghurt", "image_front_url": "https://images.openfoodfacts.org/a.400.jpg"}
        approved = {"1": "https://images.openfoodfacts.org/a.400.jpg"}
        self.assertTrue(product_row("1", product, "now", approved)["image_reviewed"])
        self.assertFalse(product_row("1", {**product, "image_front_url": "https://images.openfoodfacts.org/b.400.jpg"},
                                     "now", approved)["image_reviewed"])
        self.assertFalse(product_row("2", product, "now", approved)["image_reviewed"])
        self.assertFalse(product_row("1", product, "now")["image_reviewed"])

    def test_product_without_name_or_image_is_handled(self) -> None:
        self.assertIsNone(product_row("4006888000565", {"brands": "X"}, "now"))
        row = product_row("4006888000565", {"product_name": "Joghurt", "nutriscore_grade": "unknown"}, "now")
        self.assertIsNone(row["image_url"])
        self.assertIsNone(row["image_license"])
        self.assertIsNone(row["nutriscore_grade"])


REWE_TILE = """
<article class="cor-offer-renderer-tile cor-link"><div class="cor-offer-information">
<h3><a data-offer-nan="7179702" data-offer-title="Ehrmann Grand Dessert" data-offer-week="2026/41">Ehrmann</a></h3>
<span class="cor-offer-information__additional">versch. Sorten</span>
<span class="cor-offer-information__additional">, je 190-g-Becher</span>
<span class="cor-offer-information__additional">, (1 kg = 2,32 €)</span></div>
<div class="cor-offer-price__tag-label">Aktion</div><div class="cor-offer-price__tag-price">0,44 €</div></article>
<article class="cor-offer-renderer-tile"><a data-offer-title="Ohne Preis" data-offer-week="2026/41"></a></article>
"""


class RetailerOffersAgentTests(unittest.TestCase):
    def test_iso_week_range(self) -> None:
        start, end = iso_week_range("2026/41")
        self.assertEqual((start.isoformat(), end.isoformat()), ("2026-10-05", "2026-10-11"))
        self.assertIsNone(iso_week_range("KW41"))
        self.assertEqual(week_label(*iso_week_range("2026/44")), "26. Oktober – 1. November")

    def test_parse_rewe_tile_with_honest_source_label(self) -> None:
        rows = parse_rewe(REWE_TILE, "kuehlung", "https://www.rewe.de/angebote/nationale-angebote/kuehlung/", "now")
        self.assertEqual(len(rows), 1)
        row = rows[0]
        self.assertEqual((row["title"], row["price"], row["unit_price"], row["unit"]),
                         ("Ehrmann Grand Dessert", "0.44", "2.32", "kg"))
        self.assertEqual(row["details"], "versch. Sorten, je 190-g-Becher, (1 kg = 2,32 €)")
        self.assertEqual(row["source_label"], "REWE Angebote (rewe.de), 5.–11. Oktober")
        self.assertEqual(row["id"], "rewe:2026/41:7179702")


class OsmFetchRetryTests(unittest.TestCase):
    def test_runtime_error_is_retried_then_succeeds(self):
        from unittest import mock
        import osm_stores_agent as osm

        def reply(payload, status=200):
            response = mock.Mock(status_code=status)
            response.json.return_value = payload
            return response

        session = mock.Mock()
        session.post.side_effect = [
            reply({"remark": "runtime error: Query timed out"}),
            reply({"elements": [{"id": 1}]}),
        ]
        with mock.patch.object(osm.time, "sleep"):
            self.assertEqual(osm.fetch_state(session, "DE-BE"), [{"id": 1}])
        self.assertEqual(session.post.call_count, 2)

    def test_gives_up_after_four_attempts(self):
        from unittest import mock
        import osm_stores_agent as osm

        session = mock.Mock()
        session.post.return_value = mock.Mock(status_code=429)
        with mock.patch.object(osm.time, "sleep"), self.assertRaises(ValueError):
            osm.fetch_state(session, "DE-BE")
        self.assertEqual(session.post.call_count, 4)

    def test_each_round_starts_at_another_mirror(self):
        from unittest import mock
        import osm_stores_agent as osm

        session = mock.Mock()
        session.post.return_value = mock.Mock(status_code=200, **{"json.return_value": {"elements": []}})
        with mock.patch.object(osm, "OVERPASS_URLS", ["https://a.example/api", "https://b.example/api"]):
            osm.fetch_state(session, "DE-BE", first_mirror=1)
        self.assertEqual(session.post.call_args.args[0], "https://b.example/api")


class FakeQuery:
    """Just enough of the Supabase query builder for the OSM agent."""

    def __init__(self, client, table):
        self.client, self.table = client, table
        self.action, self.payload, self.count, self.head = "select", None, None, False
        self.filters, self.order_by, self.limit_to = [], None, None

    def select(self, *columns, count=None, head=None):
        self.action, self.count, self.head = "select", count, bool(head)
        return self

    def insert(self, payload):
        self.action, self.payload = "upsert", payload
        return self

    upsert = insert

    def update(self, payload):
        self.action, self.payload = "update", payload
        return self

    def eq(self, column, value):
        self.filters.append(lambda row: row.get(column) == value)
        return self

    def lt(self, column, value):
        self.filters.append(lambda row: row.get(column) is not None and row[column] < value)
        return self

    def order(self, column, desc=False):
        self.order_by = (column, desc)
        return self

    def limit(self, count):
        self.limit_to = count
        return self

    def execute(self):
        from types import SimpleNamespace

        rows = self.client.tables.setdefault(self.table, [])
        self.client.calls.append((self.table, self.action))
        if self.action == "upsert":
            items = self.payload if isinstance(self.payload, list) else [self.payload]
            by_id = {row.get("id"): row for row in rows}
            for item in items:
                if item.get("id") in by_id:
                    by_id[item["id"]].update(item)
                else:
                    rows.append(dict(item))
            return SimpleNamespace(data=items, count=None)
        matched = [row for row in rows if all(test(row) for test in self.filters)]
        if self.action == "update":
            for row in matched:
                row.update(self.payload)
            return SimpleNamespace(data=matched, count=None)
        if self.order_by:
            column, desc = self.order_by
            matched.sort(key=lambda row: row.get(column) or "", reverse=desc)
        count = len(matched) if self.count else None
        if self.limit_to is not None:
            matched = matched[:self.limit_to]
        return SimpleNamespace(data=[] if self.head else matched, count=count)


class FakeClient:
    def __init__(self, stores=None):
        self.tables = {"stores": stores or []}
        self.calls = []

    def table(self, name):
        return FakeQuery(self, name)


def osm_element(number):
    return {"type": "node", "id": number, "lat": 48.0, "lon": 9.0, "tags": {"brand": "Lidl", "name": "Lidl"}}


def known_stores(first, count, state, last_seen):
    return [store_row(osm_element(number), state, last_seen) for number in range(first, first + count)]


class OsmRefreshTests(unittest.TestCase):
    OLD = "2026-11-23T02:17:00+00:00"
    STARTED = "2026-12-02T02:17:00+00:00"

    def refresh(self, client, elements):
        from unittest import mock
        import osm_stores_agent as osm

        with mock.patch.object(osm, "fetch_state", return_value=elements), mock.patch("builtins.print"):
            return osm.refresh_state(client, None, "DE-HB", "Bremen", self.STARTED)

    def test_empty_result_changes_nothing(self):
        # 29.11.2026: Overpass returned 0 elements for MV, and 874 real branches were deactivated.
        client = FakeClient(known_stores(1, 60, "Bremen", self.OLD))
        with self.assertRaisesRegex(ValueError, "empty result"):
            self.refresh(client, [])
        self.assertTrue(all(row["is_active"] for row in client.tables["stores"]))
        self.assertNotIn(("stores", "upsert"), client.calls)

    def test_cut_off_result_changes_nothing(self):
        client = FakeClient(known_stores(1, 100, "Bremen", self.OLD))
        with self.assertRaisesRegex(ValueError, "only 50 of 100"):
            self.refresh(client, [osm_element(number) for number in range(1, 51)])
        self.assertTrue(all(row["last_seen_at"] == self.OLD for row in client.tables["stores"]))

    def test_small_state_needs_only_a_non_empty_result(self):
        client = FakeClient(known_stores(1, 20, "Bremen", self.OLD))
        result = self.refresh(client, [osm_element(number) for number in range(1, 6)])
        self.assertEqual((result["stores"], result["deactivated"]), (5, 15))

    def test_plausible_result_deactivates_vanished_branches_of_this_state_only(self):
        stores = known_stores(1, 60, "Bremen", self.OLD) + known_stores(1001, 60, "Hamburg", self.OLD)
        client = FakeClient(stores)
        result = self.refresh(client, [osm_element(number) for number in range(1, 56)] + [osm_element(99)])
        self.assertEqual((result["stores"], result["known_active"], result["deactivated"]), (56, 60, 5))
        bremen = [row for row in client.tables["stores"] if row["state"] == "Bremen"]
        self.assertEqual(sum(row["is_active"] for row in bremen), 56)
        hamburg = [row for row in client.tables["stores"] if row["state"] == "Hamburg"]
        self.assertTrue(all(row["is_active"] and row["last_seen_at"] == self.OLD for row in hamburg))

    def test_is_due(self):
        from datetime import UTC, datetime, timedelta
        from osm_stores_agent import is_due

        now = datetime(2026, 12, 2, 2, 17, tzinfo=UTC)
        self.assertTrue(is_due(None, now, 6))
        self.assertTrue(is_due(now - timedelta(days=6), now, 6))
        self.assertFalse(is_due(now - timedelta(days=5, hours=23), now, 6))
        self.assertTrue(is_due(now, now, 0))


class OsmCatchUpRunTests(unittest.TestCase):
    """Whole runs against a fake database: only due states are fetched, a failing
    state is left for the next day, and only overdue states fail the job."""

    def run_agent(self, failing=(), alert_days=9.0):
        import io
        from contextlib import redirect_stdout
        from datetime import UTC, datetime, timedelta
        from unittest import mock
        import osm_stores_agent as osm

        now = datetime.now(UTC)
        fresh = (now - timedelta(days=2)).isoformat()
        stale = (now - timedelta(days=8)).isoformat()
        stores, elements = [], {}
        for index, (code, name) in enumerate(STATES.items()):
            first = index * 1000 + 1
            stores += known_stores(first, 60, name, stale if code in {"DE-BE", "DE-HB"} else fresh)
            elements[code] = [osm_element(number) for number in range(first, first + 60)]
        client = FakeClient(stores)

        def fetch(session, iso_code, first_mirror=0):
            if iso_code in failing:
                raise ValueError(f"Overpass failed for {iso_code}: http 502")
            return elements[iso_code]

        fetch_mock = mock.Mock(side_effect=fetch)
        output = io.StringIO()
        with mock.patch.dict("os.environ", {"OSM_STATES": ""}), \
                mock.patch.object(osm, "load_dotenv"), mock.patch.object(osm, "is_dry_run", return_value=False), \
                mock.patch.object(osm, "require_client", return_value=client), \
                mock.patch.object(osm, "fetch_state", fetch_mock), mock.patch.object(osm.time, "sleep"), \
                mock.patch.object(osm, "ALERT_DAYS", alert_days), redirect_stdout(output):
            try:
                osm.main()
                exit_code = 0
            except SystemExit as error:
                exit_code = error.code
        run = client.tables.get("update_runs", [{}])[-1]
        return exit_code, run, fetch_mock, output.getvalue()

    def test_only_due_states_are_fetched(self):
        exit_code, run, fetch_mock, _ = self.run_agent()
        self.assertEqual(exit_code, 0)
        self.assertEqual(sorted(call.args[1] for call in fetch_mock.call_args_list), ["DE-BE", "DE-HB"])
        self.assertEqual(run["status"], "succeeded")
        self.assertEqual(run["report"]["imported"], 120)

    def test_failed_state_waits_for_the_next_day(self):
        exit_code, run, fetch_mock, output = self.run_agent(failing={"DE-HB"})
        self.assertEqual(exit_code, 0)
        self.assertEqual(run["status"], "partial")
        self.assertEqual([error["state"] for error in run["report"]["errors"]], ["DE-HB"])
        self.assertIn("::warning::", output)
        self.assertEqual(sum(call.args[1] == "DE-HB" for call in fetch_mock.call_args_list), 3)

    def test_overdue_state_fails_the_run(self):
        exit_code, run, _, output = self.run_agent(failing={"DE-HB"}, alert_days=7)
        self.assertEqual(exit_code, 1)
        self.assertIn("::error::", output)

    def test_nothing_due_writes_no_run(self):
        from unittest import mock
        import osm_stores_agent as osm

        with mock.patch.object(osm, "REFRESH_DAYS", 30):
            exit_code, run, fetch_mock, output = self.run_agent()
        self.assertEqual((exit_code, run, fetch_mock.call_count), (0, {}, 0))
        self.assertIn("Nothing due", output)


if __name__ == "__main__":
    unittest.main()
