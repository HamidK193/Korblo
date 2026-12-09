import contextlib
import gzip
import io
import json
import os
import tempfile
import unittest
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

import partner_feed_agent as agent
from catalog_identity import stable_id

SECRET_URL = "https://productdata.awin.com/datafeed/download/apikey/SECRET-KEY-123/fid/1/format/csv/"
NOW = datetime(2026, 12, 9, 4, 0, tzinfo=UTC)
MILK, PASTA, WATER, CHOCO, DRILL = "4000000000013", "4000000000020", "4000000000037", "4000000000044", "4000000000051"
AWIN = "https://www.awin1.com/pclick.php?p=1&a=999&m=2&ued=https%3A%2F%2Fshop.example.de%2Fp%2F"

CSV_FEED = "\n".join([
    "aw_product_id|product_name|ean|search_price|currency|product_price_old|aw_deep_link|merchant_deep_link|"
    "in_stock|brand_name|merchant_category",
    f"1|Vollmilch 3,5% 1 l|{MILK}|1.19|EUR||{AWIN}milch|https://shop.example.de/p/milch?utm_source=awin|1|Gut&Günstig|"
    "Lebensmittel > Milch",
    f"2|Spaghetti 500 g|{PASTA}|0.89|EUR|1.29|{AWIN}spaghetti||1|Barilla|Lebensmittel > Nudeln",
    "3|Kaputte GTIN Butter 250 g|4000000000010|1.99|EUR|||https://shop.example.de/p/b|1||Lebensmittel",
    f"4|Mineralwasser still 1,5 l|{WATER}|0.49|EUR|||https://shop.example.de/p/w|0||Getränke",
    f"5|Zartbitter Schokolade|{CHOCO}|1.49|EUR|||https://shop.example.de/p/s|1|Ritter Sport|Lebensmittel > Süßes",
    f"6|Akku-Bohrschrauber 18V|{DRILL}|59.99|EUR|||https://shop.example.de/p/d|1||Baumarkt > Werkzeug",
]) + "\n"

JSONL_FEED = "\n".join(json.dumps(row) for row in [
    {"id": "A1", "title": "Vollmilch 3,5% 1 l", "gtin": MILK, "price": "1.29 EUR", "sale_price": "0.99 EUR",
     "link": AWIN + "milch", "availability": "in stock", "brand": "Weihenstephan",
     "product_type": "Lebensmittel > Milch", "unit_pricing_measure": "1 l"},
    {"id": "A2", "title": "Spaghetti", "gtin": PASTA, "price": "0.95 EUR", "link": "https://shop.example.de/p/n",
     "availability": "in_stock", "brand": "Barilla", "product_type": "Lebensmittel > Nudeln"},
    {"id": "A3", "title": "Wasser", "gtin": WATER, "price": "0.39 EUR", "availability": "out_of_stock"},
    {"id": "A4", "title": "Butter 250 g", "gtin": "123", "price": "1.99 EUR"},
]) + "\nkein json\n"


def config(**feed_overrides):
    base = agent.load_config()
    feed = {"id": "testshop", "shop_name": "Testshop", "retailer_id": "testshop", "channel": "online",
            "network": "Awin", "format": "awin_csv", "url_env": "PARTNER_FEED_TEST_URL", "enabled": True,
            "public": False, "create_articles": True, "fields": {}}
    feed.update(feed_overrides)
    return {**base, "feeds": [feed]}


class FakeResponse:
    def __init__(self, body: bytes, status=200, headers=None, fail_after=None):
        self.body, self.status_code, self.headers, self.fail_after = body, status, headers or {}, fail_after
        self.closed = False

    def iter_content(self, chunk_size=1024):
        for offset in range(0, len(self.body), 7):  # kleine Stücke: Puffergrenzen mittesten
            if self.fail_after is not None and offset >= self.fail_after:
                raise ConnectionError(f"Connection broken for url: {SECRET_URL}")
            yield self.body[offset:offset + 7]

    def close(self):
        self.closed = True


class FakeSession:
    def __init__(self, response=None, error=None):
        self.response, self.error, self.calls = response, error, []

    def get(self, url, **kwargs):
        self.calls.append((url, kwargs))
        if self.error:
            raise self.error
        return self.response

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


class FakeQuery:
    def __init__(self, client, table):
        self.client, self.table = client, table
        self.action, self.payload, self.filters, self.head, self.options = "select", None, [], False, {}

    def select(self, *columns, count=None, head=None):
        self.head = bool(head)
        return self

    def upsert(self, payload, **options):
        self.action, self.payload, self.options = "upsert", payload, options
        return self

    def update(self, payload):
        self.action, self.payload = "update", payload
        return self

    def eq(self, column, value):
        self.filters.append(lambda row: row.get(column) == value)
        return self

    def in_(self, column, values):
        self.filters.append(lambda row: row.get(column) in set(values))
        return self

    def is_(self, column, value):
        self.filters.append(lambda row: row.get(column) is None)
        return self

    def lt(self, column, value):
        self.filters.append(lambda row: row.get(column) is not None and row[column] < value)
        return self

    def execute(self):
        rows = self.client.tables.setdefault(self.table, [])
        self.client.calls.append((self.table, self.action))
        if self.action == "upsert":
            for new in self.payload:
                old = next((row for row in rows if row["id"] == new["id"]), None)
                if old is None:
                    rows.append(dict(new))
                elif not self.options.get("ignore_duplicates"):
                    old.update(new)
            return SimpleNamespace(data=self.payload, count=None)
        matched = [row for row in rows if all(check(row) for check in self.filters)]
        if self.action == "update":
            for row in matched:
                row.update(self.payload)
        return SimpleNamespace(data=[] if self.head else matched, count=len(matched))


class FakeClient:
    def __init__(self, articles=None, observations=None):
        self.tables = {"catalog_articles": list(articles or []), "price_observations": list(observations or []),
                       "products": []}
        self.calls = []

    def table(self, name):
        return FakeQuery(self, name)


def run_csv(feed_text=CSV_FEED, client=None, *, gzip_it=False, now=NOW, **feed_overrides):
    cfg = config(**feed_overrides)
    body = feed_text.encode("utf-8")
    session = FakeSession(FakeResponse(gzip.compress(body) if gzip_it else body))
    report = agent.run_feed(cfg["feeds"][0], cfg, client, session, None,
                            environ={"PARTNER_FEED_TEST_URL": SECRET_URL}, now=now)
    return report, session


class ConfigTests(unittest.TestCase):
    def test_shipped_config_is_valid_and_everything_is_off(self):
        cfg = agent.load_config()
        self.assertFalse(cfg["apps_show_online_shops"])
        self.assertEqual({f["id"] for f in cfg["feeds"]}, {"rewe_online", "picnic", "mytime", "flaschenpost"})
        for feed in cfg["feeds"]:
            self.assertFalse(feed["enabled"])
            self.assertFalse(feed["public"])
            self.assertNotIn("://", json.dumps(feed))

    def test_every_secret_is_passed_by_the_workflow_and_retailer_exists(self):
        root = Path(agent.ROOT)
        workflow = (root / ".github" / "workflows" / "partner-feeds.yml").read_text(encoding="utf-8")
        migrations = "".join(path.read_text(encoding="utf-8")
                             for path in (root / "supabase" / "migrations").glob("*.sql"))
        for feed in agent.load_config()["feeds"]:
            self.assertIn(f"{feed['url_env']}: ${{{{ secrets.{feed['url_env']} }}}}", workflow)
            self.assertIn(f"('{feed['retailer_id']}', '{feed['shop_name']}'", migrations)

    def test_url_in_config_is_rejected(self):
        cfg = config(url_env="https://example.com/feed")
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "partner_feeds.json"
            path.write_text(json.dumps(cfg), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "NAME"):
                agent.load_config(path)

    def test_feed_fields_override_format_defaults(self):
        cfg = config(fields={"gtin": "EAN13", "size": ["Inhalt"]})
        fields = agent.feed_fields(cfg, cfg["feeds"][0])
        self.assertEqual(fields["gtin"], ["EAN13"])
        self.assertEqual(fields["size"], ["Inhalt"])
        self.assertEqual(fields["price"], ["search_price", "store_price", "display_price"])


class ParsingTests(unittest.TestCase):
    def test_prices(self):
        self.assertEqual(agent.parse_price("1.99 EUR"), (Decimal("1.99"), "EUR"))
        self.assertEqual(agent.parse_price("1,5"), (Decimal("1.50"), "EUR"))
        self.assertEqual(agent.parse_price("EUR 0.89"), (Decimal("0.89"), "EUR"))
        self.assertEqual(agent.parse_price({"value": "2.49", "currency": "EUR"}), (Decimal("2.49"), "EUR"))
        self.assertEqual(agent.parse_price("3.00 CHF")[1], "CHF")
        self.assertEqual(agent.parse_price("0.00 EUR")[0], None)
        self.assertEqual(agent.parse_price("gratis"), (None, None))

    def test_gtins(self):
        self.assertEqual(agent.normalize_gtin(" 4000000000013 "), MILK)
        self.assertEqual(agent.normalize_gtin("04000000000013"), MILK)
        self.assertIsNone(agent.normalize_gtin("4000000000010"))  # falsche Prüfziffer
        self.assertIsNone(agent.normalize_gtin("4.00000E+12"))

    def test_packages(self):
        total = lambda package: Decimal(package["total"])  # noqa: E731
        self.assertEqual(total(agent.package_from(None, "Vollmilch 3,5% 1 l")), 1000)
        self.assertEqual(total(agent.package_from("750 ml", "Saft")), 750)
        self.assertEqual(total(agent.package_from(None, "Cola 33cl")), 330)
        crate = agent.package_from(None, "Mineralwasser 12 x 0,75 l")
        self.assertEqual((crate["count"], total(crate)), (12, 9000))
        self.assertIsNone(agent.package_from(None, "Zartbitter Schokolade"))
        self.assertIsNone(agent.package_from(None, "Käse 200 g oder 400 g"))  # mehrdeutig

    def test_plain_url_drops_affiliate_tracking(self):
        self.assertEqual(agent.plain_url("https://shop.example.de/p/milch?utm_source=awin&size=1", None),
                         "https://shop.example.de/p/milch?size=1")
        self.assertEqual(agent.plain_url(None, AWIN + "spaghetti"), "https://shop.example.de/p/spaghetti")
        self.assertIsNone(agent.plain_url(None, "https://www.awin1.com/pclick.php?p=1&a=999&m=2"))
        self.assertIsNone(agent.plain_url("http://shop.example.de/p", None))

    def test_csv_delimiters_and_jsonl(self):
        for delimiter in [",", "\t", "|"]:
            text = io.StringIO(f"id{delimiter}title\n1{delimiter}Milch\n")
            self.assertEqual(list(agent.iter_rows("awin_csv", text)), [{"id": "1", "title": "Milch"}])
        stats = agent.Counter()
        rows = list(agent.iter_rows("jsonl", io.StringIO(JSONL_FEED), stats=stats))
        self.assertEqual((len(rows), stats["bad_lines"]), (4, 1))


class MappingTests(unittest.TestCase):
    def test_csv_feed_maps_to_observations(self):
        report, session = run_csv(gzip_it=True)
        self.assertEqual(report["status"], "succeeded")
        self.assertEqual(report["skipped"]["bad_gtin"], 1)
        self.assertEqual(report["skipped"]["out_of_stock"], 1)
        self.assertEqual(report["skipped"]["category_not_allowed"], 1)  # Bohrschrauber
        # Milch, Spaghetti (Angebot) und Schokolade (ohne Gewicht: Artikel nur needs_review).
        self.assertEqual((report["imported"], report["new_verified"], report["sales"]), (3, 2, 1))
        self.assertTrue(session.response.closed)
        self.assertEqual(session.calls[0][1]["stream"], True)

    def test_observation_fields(self):
        cfg = config()
        fields = agent.feed_fields(cfg, cfg["feeds"][0])
        rows = list(agent.iter_rows("awin_csv", io.StringIO(CSV_FEED)))
        item = agent.normalize_item(rows[1], fields, {"0"})
        record = agent.build_records(item, cfg["feeds"][0], cfg, None, NOW.isoformat())
        obs, article = record["observation"], record["article"]
        self.assertEqual(obs["id"], stable_id("partner-feed-price", "testshop:2"))
        self.assertEqual((obs["offer_type"], obs["price"], obs["regular_price"]), ("sale", "0.89", "1.29"))
        self.assertEqual((obs["source"], obs["retailer_id"], obs["retailer_name"]),
                         ("Partnerfeed Testshop", "testshop", "Testshop"))
        self.assertEqual((obs["store_id"], obs["location_label"], obs["country_code"], obs["price_basis"]),
                         (None, "Online-Shop", "DE", "pack"))
        self.assertEqual((obs["unit_price"], obs["unit"]), ("1.78", "kg"))
        self.assertEqual(obs["source_url"], "https://shop.example.de/p/spaghetti")
        self.assertEqual(obs["raw_payload"]["partner_link"], AWIN + "spaghetti")
        self.assertNotIn("awin1", json.dumps({k: v for k, v in obs.items() if k != "raw_payload"}))
        self.assertNotIn("awin1", json.dumps(article))
        self.assertFalse(obs["is_public"])
        self.assertIn("online_shop_not_public", obs["review_reasons"])
        self.assertEqual(obs["source_license"], "Partnerfeed (Awin), nur Anzeige")
        self.assertEqual((article["id"], article["product_id"], article["review_status"]),
                         (stable_id("open-prices-gtin", PASTA), f"gtin_{PASTA}", "verified"))
        self.assertEqual(record["product"]["category"], "Kochen & Backen")

    def test_jsonl_sale_price_and_missing_size(self):
        cfg = config(format="jsonl")
        report, _ = run_csv(JSONL_FEED, format="jsonl")
        self.assertEqual((report["imported"], report["skipped"]["out_of_stock"], report["skipped"]["bad_gtin"],
                          report["skipped"]["bad_lines"]), (2, 1, 1, 1))
        fields = agent.feed_fields(cfg, cfg["feeds"][0])
        rows = list(agent.iter_rows("jsonl", io.StringIO(JSONL_FEED)))
        milk = agent.build_records(agent.normalize_item(rows[0], fields, set()), cfg["feeds"][0], cfg, None, "t")
        self.assertEqual((milk["observation"]["price"], milk["observation"]["regular_price"]), ("0.99", "1.29"))
        pasta = agent.build_records(agent.normalize_item(rows[1], fields, set()), cfg["feeds"][0], cfg, None, "t")
        self.assertEqual(pasta["article"]["review_status"], "needs_review")  # kein Gewicht im Titel
        self.assertEqual(pasta["article"]["review_reasons"], ["quantity_ambiguous"])
        self.assertIsNone(pasta["observation"]["unit_price"])

    def test_existing_verified_article_is_used_and_nothing_is_created(self):
        known = {"id": "article-milk", "product_id": "milk_1l", "gtin": MILK, "name": "Milch 3,5 % Fett",
                 "brand_name": None, "package": agent.parse_package("1 l"), "review_status": "verified"}
        client = FakeClient(articles=[known])
        report, _ = run_csv(client=client, create_articles=False)
        self.assertEqual((report["imported"], report["matched_articles"], report["new_articles"]), (1, 1, 0))
        self.assertEqual(report["skipped"]["unknown_gtin"], 3)
        obs = client.tables["price_observations"][0]
        self.assertEqual((obs["article_id"], obs["product_id"], obs["product_name"]),
                         ("article-milk", "milk_1l", "Milch 3,5 % Fett"))
        self.assertEqual(client.tables["products"], [])
        self.assertEqual(len(client.tables["catalog_articles"]), 1)

    def test_package_mismatch_keeps_the_price_private(self):
        known = {"id": "a", "product_id": "p", "gtin": MILK, "name": "Milch", "brand_name": None,
                 "package": agent.parse_package("500 ml"), "review_status": "verified"}
        cfg = config(public=True)
        cfg["apps_show_online_shops"] = True
        fields = agent.feed_fields(cfg, cfg["feeds"][0])
        row = list(agent.iter_rows("awin_csv", io.StringIO(CSV_FEED)))[0]
        record = agent.build_records(agent.normalize_item(row, fields, set()), cfg["feeds"][0], cfg, known, "t")
        self.assertFalse(record["observation"]["is_public"])
        self.assertEqual(record["observation"]["review_reasons"], ["package_mismatch"])

    def test_public_needs_feed_flag_and_app_support(self):
        for public, apps, expected in [(False, False, False), (True, False, False), (False, True, False),
                                       (True, True, True)]:
            cfg = config(public=public)
            cfg["apps_show_online_shops"] = apps
            self.assertEqual(agent.published(cfg, cfg["feeds"][0]), expected)
        cfg = config(public=True)
        cfg["apps_show_online_shops"] = True
        report, _ = run_csv(client=None, public=True)
        self.assertEqual(report["public"], 0)  # Datei-Vorgabe: Apps noch nicht bereit


class StableIdAndRetireTests(unittest.TestCase):
    def test_daily_runs_update_instead_of_duplicating(self):
        client = FakeClient()
        run_csv(client=client)
        first_ids = sorted(row["id"] for row in client.tables["price_observations"])
        later = NOW.replace(day=10)
        report, _ = run_csv(client=client, now=later)
        self.assertEqual(sorted(row["id"] for row in client.tables["price_observations"]), first_ids)
        self.assertEqual(report["retired"], 0)
        self.assertTrue(all(row["observed_at"] == later.isoformat() for row in client.tables["price_observations"]))

    def test_missing_products_get_valid_until_yesterday_and_come_back(self):
        client = FakeClient()
        run_csv(client=client)
        without_pasta = "\n".join(line for line in CSV_FEED.splitlines() if not line.startswith("2|")) + "\n"
        report, _ = run_csv(without_pasta, client=client, now=NOW.replace(day=10))
        self.assertEqual(report["retired"], 1)
        rows = {row["source_ref"]: row for row in client.tables["price_observations"]}
        self.assertEqual(rows["2"]["valid_until"], "2026-12-09")
        self.assertIsNone(rows["1"]["valid_until"])
        run_csv(client=client, now=NOW.replace(day=11))
        rows = {row["source_ref"]: row for row in client.tables["price_observations"]}
        self.assertIsNone(rows["2"]["valid_until"])

    def test_shrunken_or_broken_feed_retires_nothing(self):
        old = [{"id": f"old{i}", "source": "Partnerfeed Testshop", "source_ref": str(100 + i), "valid_until": None,
                "observed_at": "2026-12-01T00:00:00+00:00"} for i in range(30)]
        client = FakeClient(observations=old)
        report, _ = run_csv(client=client)
        self.assertEqual(report["retire_skipped"], "feed_shrank")
        self.assertTrue(all(row["valid_until"] is None for row in client.tables["price_observations"]))
        client = FakeClient(observations=old[:1])
        broken = CSV_FEED.splitlines()[0] + "\n" + "\n".join(["x|y|z|1|2|3|4|5|6|7|8|9|10"] * 5) + "\n"
        report, _ = run_csv(broken, client=client)
        self.assertEqual(report.get("retire_skipped"), "feed_incomplete")
        self.assertIsNone(client.tables["price_observations"][0]["valid_until"])

    def test_disabled_feed_retires_its_prices(self):
        cfg = config(enabled=False)
        client = FakeClient(observations=[{"id": "x", "source": "Partnerfeed Testshop", "valid_until": None,
                                           "observed_at": "2026-12-01T00:00:00+00:00"}])
        report = agent.run(cfg, client, FakeSession(), environ={})
        self.assertEqual(report["status"], "skipped")
        self.assertEqual(report["feeds"][0]["retired"], 1)


class SecretTests(unittest.TestCase):
    def assert_no_secret(self, value):
        text = json.dumps(value, default=str)
        self.assertNotIn("SECRET-KEY", text)
        self.assertNotIn("productdata.awin.com", text)

    def test_missing_secret_skips_cleanly(self):
        cfg = config()
        report = agent.run(cfg, None, FakeSession(), environ={})
        self.assertEqual((report["status"], report["feeds"][0]["reason"]), ("skipped", "secret_missing"))
        self.assertEqual(report["feeds"][0]["secret"], "PARTNER_FEED_TEST_URL")

    def test_no_enabled_feed_is_a_clean_skip(self):
        report = agent.run(agent.load_config(), None, FakeSession(), environ={})
        self.assertEqual(report["status"], "skipped")
        self.assertIn("Kein Partnerfeed", report["note"])

    def test_errors_never_contain_the_url(self):
        cfg = config()
        env = {"PARTNER_FEED_TEST_URL": SECRET_URL}
        cases = [FakeSession(error=ConnectionError(f"Max retries exceeded with url: {SECRET_URL}")),
                 FakeSession(FakeResponse(b"", status=403)),
                 FakeSession(FakeResponse(CSV_FEED.encode(), fail_after=40)),
                 FakeSession(FakeResponse(b"x" * 10, headers={"Content-Length": str(10 ** 12)}))]
        reasons = []
        for session in cases:
            report = agent.run(cfg, None, session, environ=env)
            self.assert_no_secret(report)
            reasons.append(report["feeds"][0]["reason"])
        self.assertEqual(reasons, ["download_ConnectionError", "http_403", "download_ConnectionError", "too_large"])

    def test_size_limit_while_streaming_and_after_unpacking(self):
        body = CSV_FEED.encode() * 50
        with self.assertRaisesRegex(agent.FeedError, "too_large"):
            _, text = agent.open_feed(FakeSession(FakeResponse(body)), SECRET_URL, max_bytes=100)
            text.read()
        with self.assertRaisesRegex(agent.FeedError, "too_large_unpacked"):
            _, text = agent.open_feed(FakeSession(FakeResponse(gzip.compress(body))), SECRET_URL,
                                      max_unpacked=1000)
            text.read()

    def test_main_output_and_logs_hide_the_url(self):
        cfg = config()
        stdout, stderr = io.StringIO(), io.StringIO()
        session = FakeSession(error=RuntimeError(f"boom {SECRET_URL}"))
        with mock.patch.object(agent, "load_config", return_value=cfg), \
                mock.patch.dict(os.environ, {"PARTNER_FEED_TEST_URL": SECRET_URL, "PRICEFUCHS_DRY_RUN": "1"}), \
                mock.patch.object(agent, "load_dotenv"), mock.patch("requests.Session", return_value=session), \
                contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            with self.assertRaises(SystemExit):
                agent.main()
        self.assertNotIn("SECRET-KEY", stdout.getvalue() + stderr.getvalue())
        self.assertEqual(json.loads(stdout.getvalue())["feeds"][0]["reason"], "download_RuntimeError")


if __name__ == "__main__":
    unittest.main()
