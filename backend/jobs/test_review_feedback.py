import unittest
from datetime import UTC, datetime

from review_feedback import describe, summary_line

NOW = datetime(2026, 12, 10, 12, tzinfo=UTC)


def row(**values):
    base = {"id": "11111111-1111-1111-1111-111111111111", "kind": "offer_ended", "product_name": "Butter 250 g",
            "retailer_name": "Lidl", "message": None, "suggested_text": None, "suggested_price": None,
            "suggested_date": None, "has_photo": False, "created_at": "2026-12-08T09:00:00+00:00"}
    return {**base, **values}


class ReviewFeedbackTests(unittest.TestCase):
    def test_line_shows_kind_suggestion_photo_and_age_without_user(self) -> None:
        line = describe(row(kind="price", suggested_price="1.79", message="Regal sagt 1,79", has_photo=True), NOW)
        self.assertIn("Preis stimmt nicht | Butter 250 g | Lidl | Vorschlag: 1.79 | „Regal sagt 1,79“", line)
        self.assertTrue(line.endswith("mit Foto | 2 T"))
        self.assertNotIn("user", line)

    def test_summary_counts_open_feedback(self) -> None:
        self.assertEqual(summary_line([], NOW), "- Korrekturen/Vorschläge: keine offen")
        self.assertEqual(summary_line([row(has_photo=True), row(created_at="2026-12-01T09:00:00+00:00")], NOW),
                         "- Korrekturen/Vorschläge: 2 offen (1 mit Foto), älteste 9 Tage")


if __name__ == "__main__":
    unittest.main()
