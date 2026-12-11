import unittest

from off_details_agent import clean_ingredients, detail_row, localized, nutriments


class OffDetailsTests(unittest.TestCase):
    def test_german_text_first_main_only_for_german_products(self) -> None:
        values = [{"lang": "main", "text": "Zucker, Kakaobutter"}, {"lang": "en", "text": "Sugar"}]
        self.assertEqual(localized(values, "de"), "Zucker, Kakaobutter")
        self.assertIsNone(localized(values, "fr"))
        self.assertEqual(localized(values + [{"lang": "de", "text": "Zucker"}], "fr"), "Zucker")
        self.assertIsNone(localized(None, "de"))

    def test_allergen_marks_and_spaces_are_cleaned(self) -> None:
        self.assertEqual(clean_ingredients("Zucker, _Vollmilch_pulver,  _Haselnüsse_ ,"),
                         "Zucker, Vollmilchpulver, Haselnüsse")
        self.assertIsNone(clean_ingredients("  "))

    def test_nutriments_per_100_g_only_known_values(self) -> None:
        values = [{"name": "energy-kcal", "100g": 539.0}, {"name": "sugars", "100g": 56.3},
                  {"name": "sodium", "100g": 0.04}, {"name": "fat", "100g": None}, {"name": "salt", "100g": -1}]
        self.assertEqual(nutriments(values), {"energy-kcal_100g": 539.0, "sugars_100g": 56.3})

    def test_row_needs_some_detail(self) -> None:
        record = {"code": "4000417025005", "lang": "de",
                  "ingredients_text": [{"lang": "de", "text": "Zucker, _Milch_"}],
                  "generic_name": [{"lang": "de", "text": "Vollmilchschokolade"}],
                  "nutriments": [{"name": "proteins", "100g": 6.3}],
                  "allergens_tags": ["en:milk", "en:milk"], "traces_tags": ["en:nuts"]}
        self.assertEqual(detail_row(record), {
            "gtin": "4000417025005", "ingredients_text": "Zucker, Milch", "generic_name": "Vollmilchschokolade",
            "nutriments": {"proteins_100g": 6.3}, "allergens_tags": ["en:milk"], "traces_tags": ["en:nuts"]})
        self.assertIsNone(detail_row({"code": "1", "lang": "fr", "ingredients_text": [{"lang": "fr", "text": "x"}]}))


if __name__ == "__main__":
    unittest.main()
