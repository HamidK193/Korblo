from __future__ import annotations

import io
import os
import unittest
from contextlib import redirect_stderr, redirect_stdout
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import moderate_reports as moderation


def report(id="a", user="user-a", day="2026-11-25", price="2.00", **changes):
    row = dict(id=id, user_id=user, gtin="4001234567890", store_id="store-a", price=price,
               observed_on=day, created_at=f"{day}T12:00:00+00:00", has_photo=False,
               status="unverified")
    row.update(changes)
    return row


class RuleTests(unittest.TestCase):
    def decisions(self, rows, middle=None):
        return moderation.automatic_decisions(rows, {"4001234567890": middle})

    def test_consensus_verifies_only_oldest_and_closes_duplicates(self):
        decisions = self.decisions([report("b", "user-b"), report(), report("c", "user-c")], Decimal("2"))
        self.assertEqual([(d.report_id, d.decision, d.reviewer) for d in decisions], [
            ("a", "verified", "auto:konsens"), ("b", "rejected", "auto:konsens"),
            ("c", "rejected", "auto:konsens")])
        for duplicate in decisions[1:]:
            self.assertEqual(duplicate.note, "duplikat von a (konsens)")
            self.assertEqual(duplicate.depends_on, "a")

    def test_same_user_twice_and_missing_users_do_not_count(self):
        for users in [("user-a", "user-a"), (None, "user-a"), (None, None)]:
            with self.subTest(users=users):
                self.assertEqual(self.decisions([report("a", users[0]), report("b", users[1])]), [])

    def test_three_days_inclusive_four_days_excluded(self):
        self.assertEqual(len(self.decisions([report(), report("b", "user-b", "2026-11-28")])), 2)
        self.assertEqual(self.decisions([report(), report("b", "user-b", "2026-11-29")]), [])

    def test_window_must_not_chain_across_more_than_three_days(self):
        rows = [report(), report("b", "user-b", "2026-11-28"), report("c", "user-c", "2026-12-01")]
        self.assertEqual({d.report_id for d in self.decisions(rows)}, {"a", "b"})

    def test_consensus_finds_later_window_and_uses_creation_age(self):
        rows = [report(), report("b", day="2026-11-28"), report("c", "user-c", "2026-11-29")]
        self.assertEqual([d.report_id for d in self.decisions(rows)], ["b", "c"])
        rows = [report(created_at="2026-11-28T12:00:00+00:00"), report("b", "user-b", "2026-11-26")]
        self.assertEqual(self.decisions(rows)[0].report_id, "b")

    def test_different_gtin_store_or_price_cannot_form_consensus(self):
        for changes in ({"gtin": "other"}, {"store_id": "other"}, {"price": "2.01"}):
            with self.subTest(changes=changes):
                self.assertEqual(self.decisions([report(), report("b", "user-b", **changes)]), [])

    def test_consensus_median_boundary_is_inclusive(self):
        for price in ("1", "3"):
            with self.subTest(price=price):
                self.assertEqual(len(self.decisions([report(price=price), report("b", "user-b", price=price)], Decimal("2"))), 2)
        for price in ("0.99", "3.01"):
            with self.subTest(price=price):
                self.assertEqual(self.decisions([report(price=price), report("b", "user-b", price=price)], Decimal("2")), [])

    def test_outliers_are_strict_and_exact_at_both_boundaries(self):
        for price, expected in [("9", False), ("1", False), ("9.01", True), ("0.99", True)]:
            with self.subTest(price=price):
                decisions = self.decisions([report(price=price)], Decimal("3"))
                self.assertEqual(len(decisions), int(expected))
                if expected:
                    self.assertEqual(decisions[0], moderation.Decision("a", "rejected", "auto:ausreisser", "ausreisser"))

    def test_unknown_median_does_not_reject_and_nonpending_is_ignored(self):
        self.assertEqual(self.decisions([report(price="199")]), [])
        self.assertEqual(self.decisions([report(status="verified"), report("b", "user-b")]), [])

    def test_invalid_reference_prices_are_ignored(self):
        for value in ("0", "-1", "NaN", "Infinity", "text", None):
            self.assertIsNone(moderation.positive_price(value))


class ClientTests(unittest.TestCase):
    def setUp(self):
        self.client = MagicMock()
        self.stdout = io.StringIO()
        self.stderr = io.StringIO()
        for context in (redirect_stdout(self.stdout), redirect_stderr(self.stderr),
                        patch.dict(os.environ, {"PRICEFUCHS_DRY_RUN": "0"})):
            context.__enter__()
            self.addCleanup(context.__exit__, None, None, None)

    def run_auto(self, rows, middle=None, apply=False, statuses=None):
        with patch.object(moderation, "queue", return_value=rows), \
             patch.object(moderation, "medians_for", return_value={rows[0]["gtin"]: middle}), \
             patch.object(moderation, "unverified", side_effect=statuses or (lambda *args: True)):
            moderation.auto(self.client, apply=apply)

    def test_auto_preview_never_calls_rpc(self):
        self.run_auto([report(), report("b", "user-b"), report("c", price="10")], Decimal("2"))
        self.client.rpc.assert_not_called()
        self.assertIn("Probelauf", self.stdout.getvalue())
        self.assertNotIn("user-a", self.stdout.getvalue())

    def test_environment_dry_run_overrides_auto_apply_and_manual(self):
        with patch.dict(os.environ, {"PRICEFUCHS_DRY_RUN": "true"}):
            self.run_auto([report(), report("b", "user-b")], apply=True)
            with patch.object(moderation, "unverified", return_value=True):
                moderation.decide(self.client, moderation.Decision("c", "verified", "manual"), apply=True)
        self.client.rpc.assert_not_called()

    def test_rpc_contract_and_duplicate_order(self):
        self.run_auto([report(), report("b", "user-b")], apply=True)
        calls = self.client.rpc.call_args_list
        self.assertEqual(len(calls), 2)
        self.assertEqual(calls[0].args, ("moderate_price_report", {
            "p_report": "a", "p_decision": "verified", "p_reviewer": "auto:konsens", "p_note": None}))
        self.assertEqual(calls[1].args[1], {"p_report": "b", "p_decision": "rejected",
                         "p_reviewer": "auto:konsens", "p_note": "duplikat von a (konsens)"})

    def test_failed_verify_keeps_duplicates_open(self):
        self.client.rpc.return_value.execute.side_effect = RuntimeError("secret user-a/photo.jpg")
        self.run_auto([report(), report("b", "user-b")], apply=True)
        self.assertEqual(self.client.rpc.call_count, 1)
        self.assertNotIn("secret", self.stderr.getvalue())
        self.assertNotIn("user-a", self.stderr.getvalue())

    def test_verify_without_observation_keeps_duplicates_open(self):
        self.client.rpc.return_value.execute.return_value.data = None
        self.run_auto([report(), report("b", "user-b")], apply=True)
        self.assertEqual(self.client.rpc.call_count, 1)

    def test_rpc_failure_does_not_stop_following_decisions(self):
        self.client.rpc.return_value.execute.side_effect = [RuntimeError("no"), SimpleNamespace(data=None)]
        self.run_auto([report("a", price="10"), report("b", price="11")], Decimal("2"), apply=True)
        self.assertEqual(self.client.rpc.call_count, 2)

    def test_status_is_rechecked_before_each_decision(self):
        self.run_auto([report(), report("b", "user-b")], apply=True, statuses=[True, True, False])
        self.client.rpc.assert_not_called()
        self.run_auto([report(), report("b", "user-b")], apply=True, statuses=[True, True, True, False])
        self.assertEqual(self.client.rpc.call_count, 1)

    def test_changed_supporter_removes_consensus(self):
        self.run_auto([report(), report("b", "user-b")], apply=True, statuses=[True, False])
        self.client.rpc.assert_not_called()

    def test_actual_status_query_and_manual_contract(self):
        query = self.client.table.return_value.select.return_value.eq.return_value.limit.return_value
        query.execute.return_value.data = [{"status": "unverified"}]
        self.assertTrue(moderation.decide(self.client, moderation.Decision("a", "rejected", "manual", "Grund"), apply=True))
        self.client.table.assert_called_with("price_reports")
        self.client.table.return_value.select.assert_called_with("status")
        self.client.rpc.assert_called_with("moderate_price_report", {
            "p_report": "a", "p_decision": "rejected", "p_reviewer": "manual", "p_note": "Grund"})
        for rows in ([], [{"status": "verified"}], [{"status": "rejected"}]):
            query.execute.return_value.data = rows
            self.client.rpc.reset_mock()
            self.assertFalse(moderation.decide(self.client, moderation.Decision("a", "verified", "manual"), apply=True))
            self.client.rpc.assert_not_called()

    def test_pagination_continues_when_server_returns_short_pages(self):
        query = MagicMock()
        query.range.return_value.execute.side_effect = [SimpleNamespace(data=[{"id": "a"}]),
                                                       SimpleNamespace(data=[{"id": "b"}]), SimpleNamespace(data=[])]
        self.assertEqual(list(moderation.pages(query)), [{"id": "a"}, {"id": "b"}])
        self.assertEqual([call.args for call in query.range.call_args_list], [(0, 499), (1, 500), (2, 501)])

    def test_median_resolves_articles_and_uses_all_prices(self):
        with patch.object(moderation, "pages", side_effect=[iter([{"id": "article-a"}, {"id": "article-b"}]),
                    iter([{"price": "1"}, {"price": "3"}, {"price": "0"}, {"price": "NaN"}])]):
            self.assertEqual(moderation.medians_for(self.client, [report()]), {report()["gtin"]: Decimal("2")})
        self.client.table.assert_any_call("current_price_observations")
        self.client.table.return_value.select.return_value.in_.assert_called_once_with("article_id", ["article-a", "article-b"])

    def test_list_hides_identity_and_photo_paths(self):
        self.client.table.return_value.select.return_value.eq.return_value.limit.return_value.execute.return_value.data = [
            {"name": "Markt", "postcode": "10115", "city": "Berlin"}]
        with patch.object(moderation, "queue", return_value=[report(photo_path="secret/photo.jpg")]), \
             patch.object(moderation, "medians_for", return_value={report()["gtin"]: Decimal("1")}):
            moderation.list_reports(self.client, 10)
        output = self.stdout.getvalue()
        self.assertIn("Markt 10115 Berlin", output)
        self.assertIn("+100.0%", output)
        for private in ("user-a", "user_id", "photo_path", "secret/photo.jpg"):
            self.assertNotIn(private, output)

    def test_summary_is_one_markdown_line_and_empty_queue_is_zero_days(self):
        self.client.table.return_value.select.return_value.execute.return_value.data = [
            {"price_reports_unverified": 0, "oldest_unverified_at": None}]
        moderation.summary(self.client)
        self.assertEqual(self.stdout.getvalue(), "| Preismeldungen offen: 0 | Älteste: 0 Tage |\n")

    def test_queue_orders_oldest_first_filters_unverified_and_respects_limit(self):
        with patch.object(moderation, "pages", return_value=iter([report("a"), report("b"), report("c")])):
            self.assertEqual([row["id"] for row in moderation.queue(self.client, 2)], ["a", "b"])
        query = self.client.table.return_value.select.return_value
        query.eq.assert_called_once_with("status", "unverified")
        query.eq.return_value.order.assert_called_once_with("created_at")
        query.eq.return_value.order.return_value.order.assert_called_once_with("id")

    def test_no_catalog_article_means_no_median(self):
        with patch.object(moderation, "pages", return_value=iter([])):
            self.assertEqual(moderation.medians_for(self.client, [report()]), {report()["gtin"]: None})

    def test_main_wires_manual_note_and_automatic_apply_without_network(self):
        id = "00000000-0000-0000-0000-000000000001"
        with patch.object(moderation, "load_dotenv"), \
             patch.object(moderation, "get_supabase_client", return_value=self.client), \
             patch.object(moderation, "decide", return_value=True) as decide, \
             patch.object(moderation, "auto") as auto:
            self.assertEqual(moderation.main(["verify", id]), 0)
            self.assertEqual(decide.call_args.args[1], moderation.Decision(id, "verified", "manual"))
            self.assertEqual(moderation.main(["reject", id, "--note", "Grund"]), 0)
            self.assertEqual(decide.call_args.args[1], moderation.Decision(id, "rejected", "manual", "Grund"))
            self.assertEqual(moderation.main(["auto"]), 0)
            auto.assert_called_with(self.client, apply=False)
            self.assertEqual(moderation.main(["auto", "--apply"]), 0)
            auto.assert_called_with(self.client, apply=True)

    def test_cli_requires_rejection_note_and_positive_limit(self):
        for args in (["reject", "00000000-0000-0000-0000-000000000001"],
                     ["reject", "00000000-0000-0000-0000-000000000001", "--note", " "],
                     ["list", "--limit", "0"], ["list", "--limit", "-1"], ["verify", "not-uuid"]):
            with self.subTest(args=args), self.assertRaises(SystemExit) as caught:
                moderation.main(args)
            self.assertEqual(caught.exception.code, 2)


if __name__ == "__main__":
    unittest.main()
