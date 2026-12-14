import unittest

from clean_catalog_names import planned_change
from product_names import CleanName, clean_product_name, family_key


class ProductNameTests(unittest.TestCase):
    def check(self, name, brand, expected, **kwargs):
        self.assertEqual(clean_product_name(name, brand, **kwargs).name, expected)

    def test_unit_prices_and_sizes_are_removed(self):
        self.check("Coca-Cola 1l = 0,75", "Coca-Cola", "Coca-Cola")
        self.check("Spitzpaprika, rot 1kg = 2,98", "Spitzpaprika, rot", "Spitzpaprika, rot")

    def test_html_entities_are_decoded_not_cut(self):
        # Open Food Facts liefert Marken teils maskiert, auch doppelt („&amp;quot;“).
        for raw in ("&quot;the Simpsons&quot;", "&amp;quot;the Simpsons&amp;quot;"):
            shown = clean_product_name(f"Donuts pink glazed {raw}", raw)
            self.assertEqual((shown.name, shown.brand), ("Donuts pink glazed the Simpsons", "the Simpsons"))
            self.assertEqual(family_key(shown.name, shown.brand), "thesimpsons:donuts glazed pink")
        self.assertEqual(clean_product_name("Ben &amp; Jerry's Cookie Dough", "Ben &amp; Jerry's").brand, "Ben & Jerry's")

    def test_quotes_stay_paired(self):
        self.check("Kräutertee &quot;Guten Abend&quot;", "dmBio", 'Kräutertee "Guten Abend" dmBio')
        self.check("Bier &quot;Tyskie Gronie&quot;", "Tyskie", 'Bier "Gronie" Tyskie')
        self.check("Eingelegte Löwenzahnherzen &quot;Puntarelle", "iContadini", "Eingelegte Löwenzahnherzen Puntarelle iContadini")
        self.check("Pomelo &quot;&quot;", None, "Pomelo")

    def test_company_names_are_not_brands(self):
        # Open Food Facts „brands“ enthält oft die Herstellerfirma (Auftrag W-F, 13.12.2026).
        shown = clean_product_name("Monster Beverage Corporation Monster Energy Original", "Monster Beverage Corporation",
                                   subcategory="Limonade & Softdrinks")
        self.assertEqual((shown.name, shown.brand), ("Monster Energy Original", "Monster"))
        self.check("Thüringer Waldquell Mineralbrunnen GmbH Thüringer Waldquell Medium",
                   "Thüringer Waldquell Mineralbrunnen GmbH", "Thüringer Waldquell Medium")
        self.check("Fude + Serahn Milchprodukte GmbH & Co. KG Harzer Käse klassisch",
                   "Fude + Serahn Milchprodukte GmbH & Co. KG", "Harzer Käse klassisch")
        self.check("Pasta Teigwaren Handels GmbH (Aldi Süd) Dinkel-Fusilli", "Pasta Teigwaren Handels GmbH (Aldi Süd)",
                   "Dinkel-Fusilli")
        # Bekannte Marke aus der Firma bleibt (Marke plus Produktname).
        self.check("Ironmaxx Nutrition GmbH & Co. PROTEIN BAR Cookies & Cream", "Ironmaxx Nutrition GmbH & Co.",
                   "Protein Bar Cookies & Cream IronMaxx")
        self.check("Agricola Italiana Alimentare S.p.A. Pancetta Coppata", "Agricola Italiana Alimentare S.p.A.",
                   "Pancetta Coppata")
        self.check("JENSEN & CO AS Weetabix crispy minis", "JENSEN & CO AS", "Weetabix crispy minis")
        self.check("Krüger GmbH und co kg Schovit Kakaopulver", "Krüger GmbH und co kg", "Schovit Kakaopulver")
        self.check("Edeka Zentrale AG & Co. KG Landgemüse", "Edeka Zentrale AG & Co. KG", "Landgemüse Edeka")
        for name in ("Monster Beverage Corporation Monster Energy Ultra", "Labertaler Heil- und Mineralquellen Getränke Hausler GmbH Stephanie Brunnen Classic"):
            self.assertNotRegex(clean_product_name(name, name.rsplit(" ", 2)[0]).name, r"(?i)gmbh|corporation|& co")

    def test_known_brand_from_company_stays(self):
        shown = clean_product_name("TEEKANNE GmbH & Co. KG Glühfix (Gewürzmischung für Glühwein)", "TEEKANNE GmbH & Co. KG")
        self.assertEqual(shown.brand, "Teekanne")
        self.assertNotIn("GmbH", shown.name)
        self.assertEqual(clean_product_name("Food Fox GmbH Chicken Nuggets", "Food Fox GmbH").brand, None)

    def test_only_company_changes(self):
        from clean_catalog_names import involves_company
        self.assertTrue(involves_company({"source_name": "Ardo GmbH Spinat", "source_brand": "Ardo GmbH"}))
        self.assertTrue(involves_company({"source_name": "x", "source_brand": "Monster Beverage Corporation"}))
        self.assertFalse(involves_company({"source_name": "Pils Beck's", "source_brand": "Beck's"}))
        self.assertFalse(involves_company({"source_name": "Senf", "source_brand": "Würz & Co"}))

    def test_brands_with_co_stay(self):
        # „Würz & Co“ ist eine Marke, keine Firma (ohne Punkt, ohne KG).
        shown = clean_product_name("Würz & Co Delikatess-Senf mittelscharf", "Würz & Co")
        self.assertEqual(shown.brand, "Würz & Co")
        self.check("Agrial Ziegenfrischkäse", "Agrial", "Ziegenfrischkäse Agrial")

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
        # kaufDA: Herkunft mitten im Namen, mehrere Länder, Name doppelt als „Marke“ und Titel.
        self.check("Span. Clementinen Clementinen", None, "Clementinen")
        self.check("Dtsch./span. Chicorée Chicorée", None, "Chicorée")
        self.check("Pink Lady Ital. Tafeläpfel", None, "Pink Lady Tafeläpfel")
        self.check("K-Blue Bay Norweg. Lachsfilet", "K-Blue Bay", "Lachsfilet K-Blue Bay")

    def test_apostrophe_brands_and_leading_prepositions(self):
        self.check("LAY'S Classic", "LAY'S", "Lay's Classic")
        self.check("Driscoll's Himbeeren", "Driscoll's", "Himbeeren Driscoll's")
        self.check("Whiskas Mit Huhn", "Whiskas", "Whiskas mit Huhn")

    def test_filler_words_are_removed(self):
        self.check("Ja Thunfisch Filets in eigenem Saft", "Ja", "Thunfisch Filets ja!")

    def test_brand_spelling_is_unified(self):
        self.assertEqual(clean_product_name("HARIBO Goldbären", "HARIBO").brand, "Haribo")
        self.check("Milbona (Lidl) Haltbare Vollmilch 1l", "Milbona (Lidl)", "Haltbare Vollmilch Milbona")

    def test_long_descriptions_are_shortened(self):
        self.check("Frija 12 frische Eier aus Bodenhaltung, Gewichtsklasse M", "Frija", "Frische Eier Frija")
        self.check("Hummus - Paprika", "Kaufland", "Hummus Paprika Kaufland")


    def test_decimal_brands_and_spacing_variants(self):
        self.check("5,0 Original Bier", "5, 0 Original", "5,0 Original Bier", subcategory="Bier")
        self.check("8Panda 8 Panda Tikka Masala", "8Panda", "Tikka Masala 8Panda")
        self.check("Coca-Cola Company Sprite", "Coca-Cola Company", "Sprite")

    def test_backfill_recovers_a_lost_brand(self):
        article = {"id": "b", "name": "0 Original 5, Bier", "brand_name": "0 Original", "gtin": "4014086093333",
                   "automatic_values": {"source_name": "5,0 Original Bier"}}
        change = planned_change(article, "Bier", off_brand="5,0 Original")
        self.assertEqual((change["name"], change["brand"]), ("5,0 Original Bier", "5,0 Original"))


class FamilyKeyTests(unittest.TestCase):
    def test_same_product_in_other_spellings_and_sizes_shares_a_key(self):
        keys = {family_key(name, brand) for name, brand in [
            ("Mineralwasser still Saskia", "Saskia"), ("Wasser still Saskia", "Saskia"),
            ("Mineral Wasser still Quelle Löningen Saskia", "Saskia")]}
        self.assertEqual(keys, {"saskia:still wasser"})
        self.assertEqual(family_key("Coca-Cola Original", "Coca-Cola"), family_key("Coca-Cola", "Coca-Cola"))
        self.assertEqual(family_key("Coca-Cola Zero Sugar", "Coca-Cola"), family_key("Coca-Cola Zero", "Coca-Cola"))

    def test_different_products_stay_apart(self):
        self.assertNotEqual(family_key("Mineralwasser still Saskia", "Saskia"),
                            family_key("Mineralwasser Medium Saskia", "Saskia"))
        self.assertNotEqual(family_key("Coca-Cola Zero", "Coca-Cola"), family_key("Coca-Cola", "Coca-Cola"))


class BackfillTests(unittest.TestCase):
    def test_backfill_starts_from_the_saved_source_name(self):
        article = {"id": "a", "name": "Coca-Cola", "brand_name": "Coca-Cola", "gtin": None,
                   "family_key": "cocacola:", "automatic_values": {"source_name": "Coca-Cola 1l = 0,75"}}
        self.assertIsNone(planned_change(article, None))
        change = planned_change({**article, "name": "Coca-Cola 1l = 0,75", "automatic_values": {}}, None)
        self.assertEqual((change["name"], change["source_name"]), ("Coca-Cola", "Coca-Cola 1l = 0,75"))


if __name__ == "__main__":
    unittest.main()


class SourceTypoTests(unittest.TestCase):
    """Funde aus den App-Durchgängen 13.12.2026 (Auftrag der Koordination)."""

    def test_emoji_typos_and_double_brand(self) -> None:
        cases = [
            (("Bio Frische fettarme Milch 🍀", "Schwarzwaldmilch"), "Bio Frische fettarme Milch Schwarzwaldmilch"),
            (("Andechser Heumilch", "Andechser Natur"), "Andechser Heumilch"),
            (("Hähnchen Lyoner mit Paprika", "Edika bio"), "Hähnchen Lyoner mit Paprika Edeka Bio"),
            (("Delikatess Hähnchenbrustfiletroulade", "Dudano"), "Delikatess Hähnchenbrustfiletroulade Dulano"),
            (("Hähnchenbrust Filetstrücke", "Chef Select"), "Hähnchenbrust Filetstücke Chef Select"),
            (("Frühlings rollen Mit Hähnchenfleisch", None), "Frühlingsrollen mit Hähnchenfleisch"),
            (("Hähnchen Ministeaks", "Aldi Hähnchen Ministeaks"), "Hähnchen Ministeaks Aldi"),
        ]
        for (name, brand), expected in cases:
            self.assertEqual(clean_product_name(name, brand).name, expected)

    def test_product_word_is_no_brand(self) -> None:
        self.assertEqual(clean_product_name("Mais-Hähnchen Marken-Discount", "Mais-Hähnchen"),
                         CleanName("Mais-Hähnchen", None))
        self.assertEqual(clean_product_name("Hähnchenstreifen mit dem Scottie", "Hähnchenstreifen"),
                         CleanName("Hähnchenstreifen", None))
        self.assertEqual(clean_product_name("Schwarzwaldmilch Bio Frische fettarme Milch 🍀", "Schwarzwaldmilch").brand,
                         "Schwarzwaldmilch")

    def test_listed_brands_starting_with_a_product_word_stay(self) -> None:
        # „Bauerngut“, „Feine Welt“ (Handelsmarken) und „Gourmet Meat“ (Herstellermarke) fielen als Produktwort weg.
        for raw, brand in (("BAUERNGUT Rinderfilet", "BAUERNGUT"), ("FEINE WELT Birnenbällchen", "FEINE WELT"),
                           ("GOURMET MEAT Chicken-Nuggets", "GOURMET MEAT"), ("Pink Lady Tafeläpfel", "Pink Lady")):
            self.assertTrue(clean_product_name(raw, brand).brand, raw)

    def test_store_brand_without_chain_name_in_front(self) -> None:
        # kaufDA: Marke „REWE Feine Welt“, Name „Feine Welt Trüffelbutter“ → nicht „Feine Welt Trüffelbutter Rewe Feine Welt“.
        self.assertEqual(clean_product_name("Feine Welt Trüffelbutter", "Rewe Feine Welt", brand_type="private_label").name,
                         "Trüffelbutter Rewe Feine Welt")
        self.assertEqual(clean_product_name("Beste Wahl Zimtschnecken", "Rewe Beste Wahl", brand_type="private_label").name,
                         "Zimtschnecken Rewe Beste Wahl")
