import contextlib
import io
import tempfile
import unittest
from datetime import UTC, datetime, timedelta
from pathlib import Path
from unittest.mock import Mock, patch

import data_monitor as monitor

NOW = datetime(2026, 11, 29, 12, tzinfo=UTC)


class DatabaseError(Exception):
    def __init__(self, code):
        super().__init__("private server detail")
        self.code = code


def client_with(*, ages=None, usage=None, data_error=None, usage_error=None):
    ages = ages or {}
    sources = [{"source": source,
                "last_success_at": (NOW - ages.get(source, timedelta(hours=1))).isoformat(),
                "newest_data_at": NOW.isoformat(), "item_count": 5}
               for source in monitor.SOURCE_LIMITS]
    usage = usage if usage is not None else {
        "db_bytes": 20 * monitor.MB, "price_observations": 10,
        "price_reports_unverified": 0, "oldest_unverified_at": None}
    client = Mock()
    tables = {}
    for name, rows, error in (("data_status", sources, data_error), ("db_usage", [usage], usage_error)):
        table = Mock()
        response = table.select.return_value.execute
        if error:
            response.side_effect = error
        else:
            response.return_value.data = rows
        tables[name] = table
    client.table.side_effect = tables.__getitem__
    return client


def by_name(checks, name):
    return next(check for check in checks if check.name == name)


class DataMonitorTests(unittest.TestCase):
    def test_open_prices_exact_36_hours_is_ok_only_older_warns(self):
        for age, expected in ((timedelta(hours=36), "OK"),
                              (timedelta(hours=36, microseconds=1), "Warnung")):
            with self.subTest(age=age):
                checks = monitor.collect_checks(client_with(ages={"Open Prices DE": age}), NOW)
                self.assertEqual(by_name(checks, "Open Prices DE").status, expected)

    def test_osm_and_off_ten_day_boundaries(self):
        for source in ("OpenStreetMap", "Open Food Facts"):
            for age, expected in ((timedelta(days=10), "OK"),
                                  (timedelta(days=10, microseconds=1), "Warnung")):
                with self.subTest(source=source, age=age):
                    checks = monitor.collect_checks(client_with(ages={source: age}), NOW)
                    self.assertEqual(by_name(checks, source).status, expected)

    def test_database_350_and_450_mb_are_inclusive(self):
        for size, expected in ((350 * monitor.MB - 1, "OK"), (350 * monitor.MB, "Warnung"),
                               (450 * monitor.MB - 1, "Warnung"), (450 * monitor.MB, "Fehler")):
            with self.subTest(size=size):
                usage = {"db_bytes": size, "price_observations": 10,
                         "price_reports_unverified": 0, "oldest_unverified_at": None}
                checks = monitor.collect_checks(client_with(usage=usage), NOW)
                self.assertEqual(by_name(checks, "Datenbank").status, expected)

    def test_unverified_exact_seven_days_only_older_warns(self):
        for age, expected in ((timedelta(days=7), "OK"),
                              (timedelta(days=7, microseconds=1), "Warnung")):
            usage = {"db_bytes": 1, "price_observations": 2, "price_reports_unverified": 1,
                     "oldest_unverified_at": (NOW - age).isoformat()}
            checks = monitor.collect_checks(client_with(usage=usage), NOW)
            self.assertEqual(by_name(checks, "Moderation").status, expected)

    def test_missing_view_is_notice_but_permissions_and_other_failures_are_errors(self):
        for code, expected in (("42P01", "Hinweis"), ("PGRST205", "Hinweis"),
                               ("42501", "Fehler"), ("PGRST301", "Fehler")):
            with self.subTest(code=code):
                checks = monitor.collect_checks(client_with(usage_error=DatabaseError(code)), NOW)
                self.assertEqual(by_name(checks, "Datenbank").status, expected)
                self.assertNotIn("private server detail", monitor.markdown(checks))

    def test_missing_source_and_null_or_invalid_success_warn(self):
        for value in (None, "broken", "2026-11-29T12:00:00", (NOW + timedelta(seconds=1)).isoformat()):
            client = client_with()
            client.table("data_status").select.return_value.execute.return_value.data = [
                {"source": "Open Prices DE", "last_success_at": value}]
            checks = monitor.collect_checks(client, NOW)
            for source in monitor.SOURCE_LIMITS:
                self.assertEqual(by_name(checks, source).status, "Warnung")

    def test_data_status_error_does_not_skip_database_check(self):
        checks = monitor.collect_checks(client_with(data_error=RuntimeError("private")), NOW)
        self.assertEqual(by_name(checks, "Datenstand").status, "Fehler")
        self.assertEqual(by_name(checks, "Datenbank").status, "OK")
        self.assertNotIn("private", monitor.markdown(checks))

    def test_malformed_database_counts_are_errors(self):
        for size in (None, -1, "350000000", True):
            usage = {"db_bytes": size, "price_observations": 1,
                     "price_reports_unverified": 0, "oldest_unverified_at": None}
            checks = monitor.collect_checks(client_with(usage=usage), NOW)
            self.assertEqual(by_name(checks, "Datenbank").status, "Fehler")

    def test_unverified_missing_date_warns(self):
        usage = {"db_bytes": 0, "price_observations": 0,
                 "price_reports_unverified": 1, "oldest_unverified_at": None}
        checks = monitor.collect_checks(client_with(usage=usage), NOW)
        self.assertEqual(by_name(checks, "Moderation").status, "Warnung")

    def test_exit_codes_and_markdown_appended_to_summary(self):
        with tempfile.TemporaryDirectory() as folder, contextlib.redirect_stdout(io.StringIO()):
            path = Path(folder) / "summary.md"
            path.write_text("Existing summary\n", encoding="utf-8")
            self.assertEqual(monitor.run(client_with(), now=NOW, summary_path=str(path)), 0)
            text = path.read_text(encoding="utf-8")
            self.assertTrue(text.startswith("Existing summary\n"))
            self.assertIn("| Prüfung | Status | Details |", text)
            self.assertIn("Preisbeobachtungen: 10", text)
            self.assertEqual(monitor.run(client_with(ages={"Open Prices DE": timedelta(days=2)}), now=NOW), 2)
            self.assertEqual(monitor.run(client_with(usage_error=DatabaseError("42P01")), now=NOW), 0)
            self.assertEqual(monitor.run(None, now=NOW), 2)
            self.assertEqual(monitor.run(client_with(data_error=RuntimeError()), now=NOW), 2)

    def test_main_uses_environment_summary_and_handles_client_initialization_failure(self):
        with patch.object(monitor, "get_supabase_client", side_effect=RuntimeError("private")), \
                patch.dict("os.environ", {"GITHUB_STEP_SUMMARY": "unused"}), \
                patch.object(monitor, "run", return_value=2) as run:
            self.assertEqual(monitor.main(), 2)
            run.assert_called_once_with(None, summary_path="unused")

    def test_summary_write_error_exits_two_without_private_path(self):
        with tempfile.TemporaryDirectory() as folder, contextlib.redirect_stdout(io.StringIO()) as output:
            self.assertEqual(monitor.run(client_with(), now=NOW, summary_path=folder), 2)
            self.assertNotIn(folder, output.getvalue())


if __name__ == "__main__":
    unittest.main()
