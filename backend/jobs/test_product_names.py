import unittest

from clean_catalog_names import planned_change
from product_names import clean_product_name


class ProductNameTests(unittest.TestCase):
    def check(self, name, brand, expected, **kwargs):
        self.assertEqual(clean_product_name(name, brand, **kwargs).name, expected)

    def test_unit_prices_and_sizes_are_removed(self):
        self.check("Coca-Cola 1l = 0,75", "Coca-Cola", "Coca-Cola")
        self.check("Spitzpaprika, rot 1kg = 2,98", "Spitzpaprika, rot", "Spitzpaprika, rot")

    def test_product_comes_before_brand(self):
        self.check("Demeter Campo Verde Tomatenpolpa", "Campo Verde", "Tomatenpolpa Demeter Campo Verde")
        self.check("Heimatgut salzige Popcorn", "Heimatgut", "Popcorn salzig Heimatgut")
        self.check("Saskia Mineralwasser still", "Saskia", "Mineralwasser still Saskia")

    def test_brand_named_products_keep_brand_first(self):
        self.check("Kinder Riegel 10er + 1 gratis", "Kinder", "Kinder Riegel")
        self.check("Ferrero Duplo Riegel", "Ferrero", "Duplo Riegel")
        self.check("Beck's Pils", "Beck's", "Beck's Pils", subcategory="Bier")

    def test_origin_and_regional(self):
        self.check("Span. Zitronen", None, "Zitronen")
        self.check("Regional Speisezwiebeln, gelb", None, "Speisezwiebeln gelb, regional")

    def test_filler_words_are_removed(self):
        self.check("Ja Thunfisch Filets in eigenem Saft", "Ja", "Thunfisch Filets ja!")

    def test_brand_spelling_is_unified(self):
        self.assertEqual(clean_product_name("HARIBO Goldbären", "HARIBO").brand, "Haribo")
        self.check("Milbona (Lidl) Haltbare Vollmilch 1l", "Milbona (Lidl)", "Haltbare Vollmilch Milbona")

    def test_long_descriptions_are_shortened(self):
        self.check("Frija 12 frische Eier aus Bodenhaltung, Gewichtsklasse M", "Frija", "Frische Eier Frija")
        self.check("Hummus - Paprika", "Kaufland", "Hummus Paprika Kaufland")


class BackfillTests(unittest.TestCase):
    def test_backfill_starts_from_the_saved_source_name(self):
        article = {"id": "a", "name": "Coca-Cola", "brand_name": "Coca-Cola", "gtin": None,
                   "automatic_values": {"source_name": "Coca-Cola 1l = 0,75"}}
        self.assertIsNone(planned_change(article, None))
        change = planned_change({**article, "name": "Coca-Cola 1l = 0,75", "automatic_values": {}}, None)
        self.assertEqual((change["name"], change["source_name"]), ("Coca-Cola", "Coca-Cola 1l = 0,75"))


if __name__ == "__main__":
    unittest.main()
