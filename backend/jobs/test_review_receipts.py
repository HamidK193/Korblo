import contextlib
import io
import unittest
from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import review_receipts as cli
from review_receipts import describe, describe_item, summary_line

NOW = datetime(2026, 12, 10, 12, tzinfo=UTC)
RECEIPT = "11111111-1111-1111-1111-111111111111"
USER = "99999999-9999-4999-8999-999999999999"
ARTICLE = "22222222-2222-2222-2222-222222222222"


def row(**values):
    base = {"id": RECEIPT, "retailer_id": "lidl", "store_id": None, "purchased_on": "2026-12-08",
            "has_photo": True, "created_at": "2026-12-08T09:00:00+00:00", "receipt_items": [{"count": 3}]}
    return {**base, **values}


def item(**values):
    base = {"id": "33333333-3333-3333-3333-333333333333", "position": 1, "line_text": "Butter 2 x 1,79 3,58 A",
            "name": "Butter", "quantity": 2, "unit_price": 1.79, "is_weighed": False, "discount": 0.3,
            "discount_text": "Lidl Plus Rabatt", "status": "open", "article_id": ARTICLE,
            "article_name": "Butter", "article_brand": "Milbona", "article_package": "250 g",
            "article_verified": True,
            "candidates": [{"article_id": ARTICLE, "name": "Butter", "brand_name": "Milbona",
                            "package_size": "250 g", "score": 1.0, "source": "alias"}]}
    return {**base, **values}


class ReviewReceiptsTests(unittest.TestCase):
    def test_line_shows_chain_date_items_photo_store_and_age_without_user(self) -> None:
        line = describe(row(user_id=USER), NOW)
        self.assertEqual(line, f"{RECEIPT}  lidl | Kauf 2026-12-08 | 3 Positionen | mit Foto | ohne Filiale | 2 T")
        self.assertNotIn(USER, line)
        self.assertIn("Kette unbekannt", describe(row(retailer_id=None, receipt_items=[]), NOW))

    def test_summary_counts_open_receipts_and_items(self) -> None:
        self.assertEqual(summary_line([], NOW), "- Kassenbons: keine offen")
        self.assertEqual(summary_line([row(), row(created_at="2026-12-01T09:00:00+00:00")], NOW),
                         "- Kassenbons: 2 offen (6 Positionen), älteste 9 Tage")

    def test_item_shows_paid_total_discount_article_and_marked_candidate(self) -> None:
        lines = describe_item(item())
        self.assertEqual(lines[0], "  1. Butter  2 x 1,79 = 3,28 (Rabatt 0,30: Lidl Plus Rabatt)")
        self.assertEqual(lines[1], "       Bon: Butter 2 x 1,79 3,58 A")
        self.assertEqual(lines[2], "       Artikel: Milbona Butter 250 g")
        self.assertEqual(lines[3], "     = Vorschlag 1.0 (alias): Milbona Butter 250 g")

    def test_weighed_item_without_article_is_flagged(self) -> None:
        lines = describe_item(item(quantity=0.756, unit_price=1.49, is_weighed=True, discount=0, article_id=None,
                                   candidates=[], status="rejected"))
        self.assertEqual(lines[0], "  1. Butter  0.756 kg 1,49 = 1,13 [rejected]")
        self.assertEqual(lines[2], "       Artikel: keiner – wird abgelehnt")

    def test_show_reads_receipt_and_items_without_user_columns(self) -> None:
        client = MagicMock()
        table = client.table.return_value
        table.select.return_value.eq.return_value.limit.return_value.execute.return_value = SimpleNamespace(
            data=[row(status="open", review_note=None)])
        client.rpc.return_value.execute.return_value = SimpleNamespace(data=[item()])
        lines = cli.show(client, RECEIPT)
        selected = table.select.call_args.args[0]
        self.assertNotIn("user_id", selected)
        self.assertNotIn("photo_path", selected)
        client.rpc.assert_called_once_with("receipt_review_items", {"p_receipt": RECEIPT})
        self.assertTrue(lines[0].endswith("| open"))
        self.assertEqual(len(lines), 5)

    def test_accept_calls_review_rpc_and_dry_run_writes_nothing(self) -> None:
        client = MagicMock()
        client.rpc.return_value.execute.return_value = SimpleNamespace(
            data={"status": "accepted", "observations": 2, "rejected_items": 1})
        with patch.object(cli, "get_supabase_client", return_value=client), patch.object(cli, "load_dotenv"), \
                contextlib.redirect_stdout(io.StringIO()) as output, patch.dict("os.environ", {}, clear=False):
            with patch.object(cli, "is_dry_run", return_value=False):
                self.assertEqual(cli.main(["accept", RECEIPT, "--note", "passt"]), 0)
            client.rpc.assert_called_once_with("review_receipt", {
                "p_receipt": RECEIPT, "p_decision": "accepted", "p_note": "passt", "p_reviewer": "manual"})
            with patch.object(cli, "is_dry_run", return_value=True):
                self.assertEqual(cli.main(["reject", RECEIPT, "--note", "unscharf"]), 0)
            self.assertEqual(client.rpc.call_count, 1)
        self.assertIn("'observations': 2", output.getvalue())
        self.assertIn("Probelauf: reject", output.getvalue())

    def test_reject_needs_note_and_ids_are_validated(self) -> None:
        with contextlib.redirect_stderr(io.StringIO()):
            with self.assertRaises(SystemExit):
                cli.main(["reject", RECEIPT])
            with self.assertRaises(SystemExit):
                cli.main(["show", "not-an-id"])


if __name__ == "__main__":
    unittest.main()
