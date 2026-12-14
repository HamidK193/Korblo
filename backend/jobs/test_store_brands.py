import unittest

from store_brands import basic_brand, brand_type_for, is_store_brand, maker_brand_in_name


class StoreBrandTests(unittest.TestCase):
    def test_store_brands_and_retailers(self) -> None:
        for brand in ("Milbona", "ja!", "Gut & Günstig", "REWE Beste Wahl", "Edeka", "K-Classic", "Lidl Bio"):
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

    def test_fresh_goods_without_brand_are_unbranded(self) -> None:
        self.assertEqual(brand_type_for(None, "manufacturer", "Obst"), "unbranded")
        self.assertEqual(brand_type_for("", "unknown", "Fleisch & Geflügel"), "unbranded")
        self.assertEqual(brand_type_for(None, "unknown", "Kekse & Waffeln"), "unknown")
        self.assertEqual(brand_type_for("Wiesenhof", "manufacturer", "Fleisch & Geflügel"), "manufacturer")


if __name__ == "__main__":
    unittest.main()
