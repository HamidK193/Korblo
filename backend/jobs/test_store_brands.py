import unittest

from store_brands import basic_brand, brand_in_name, store_brand_name, brand_type_for, is_store_brand, maker_brand_in_name


class StoreBrandTests(unittest.TestCase):
    def test_store_brands_and_retailers(self) -> None:
        for brand in ("Milbona", "ja!", "Gut & Günstig", "REWE Beste Wahl", "Edeka", "K-Classic", "Lidl Bio", "Heimat"):
            self.assertTrue(is_store_brand(brand), brand)
            self.assertEqual(brand_type_for(brand), "private_label")

    def test_manufacturer_brands_are_no_basics(self) -> None:
        for brand in ("Barilla", "Weihenstephan", "Kerrygold", "Harry-Brot"):
            self.assertFalse(basic_brand(brand), brand)
            self.assertEqual(brand_type_for(brand, "unknown"), "unknown")
        self.assertTrue(basic_brand(None))
        self.assertTrue(basic_brand(""))

    def test_maker_brand_in_a_name_without_brand_field(self) -> None:
        # kaufDA ohne Markenfeld: „Golden Toast Toastbrot“ ist ein Markenartikel, „Bauerngut …“ eine Handelsmarke.
        self.assertEqual(maker_brand_in_name("Golden Toast Toastbrot"), "Golden Toast")
        self.assertEqual(maker_brand_in_name("Mineralwasser Gerolsteiner"), "Gerolsteiner")
        for name in ("Bauerngut Premium-Kochschinken", "Hähnchen Cordon Bleu Culinea", "Toastbrot", "Speisekartoffeln",
                     "Spaghetti Classic", "Bohnen weiß", "Tomaten Mix", None):
            self.assertIsNone(maker_brand_in_name(name), name)

    def test_no_run_sets_unbranded_by_itself(self) -> None:
        # Koordination 14.12.2026: unbranded nur für geprüfte lose Ware (Migration), nie aus der Unterkategorie.
        self.assertEqual(brand_type_for(None, "manufacturer", "Chicken Nuggets"), "manufacturer")
        self.assertEqual(brand_type_for("", None, "Tafeläpfel rot"), "unknown")
        self.assertEqual(brand_type_for(None, "unbranded", "Tafeläpfel rot"), "unbranded")
        self.assertEqual(brand_type_for("Wiesenhof", "manufacturer", "Hähnchenbrust"), "manufacturer")

    def test_brand_word_in_the_name_is_never_unbranded(self) -> None:
        # Bilder-Chat 14.12.2026: „Bauerngut Rinderfilet“ ohne Markenfeld war „unbranded“.
        self.assertEqual(brand_type_for(None, "unknown", "Bauerngut Rinderfilet"), "private_label")
        self.assertEqual(brand_type_for("", "unknown", "Pink Lady Tafeläpfel"), "manufacturer")
        self.assertEqual(brand_type_for(None, "unbranded", "Bauerngut Rinderfilet"), "private_label")
        self.assertEqual(brand_in_name("Feine Welt Kodiak Wildlachs"), ("Feine Welt", "private_label"))

    def test_store_brand_spelling_from_the_list(self) -> None:
        self.assertEqual(store_brand_name("REWE Bio"), "Rewe Bio")
        self.assertIsNone(store_brand_name("Bio"))


if __name__ == "__main__":
    unittest.main()
