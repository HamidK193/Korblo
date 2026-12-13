import unittest

from pack_labels import display_package
from relabel_packages import planned_article_label, planned_label


class DisplayPackageTests(unittest.TestCase):
    """Betreiberentscheidung 11.12.2026: Mehrfachpackungen und Kästen bei jedem Produkt mit Aufteilung."""

    def test_drink_totals_from_open_food_facts_get_the_usual_split(self) -> None:
        self.assertEqual(display_package("9l", "Mineralwasser still Saskia", True), "6 × 1,5 l")
        self.assertEqual(display_package("10 l", "Schultheiss Pilsener", True), "20 × 0,5 l")
        self.assertEqual(display_package("10l", "Kapuziner Weißbier Kiste", True), "20 × 0,5 l")
        self.assertEqual(display_package("7,92 l", "Beck's Pilsener", True), "24 × 0,33 l")
        self.assertEqual(display_package("7.5l", "Coca-Cola", True), "6 × 1,25 l")
        self.assertEqual(display_package("1.98l", "Paulaner Spezi", True), "6 × 0,33 l")

    def test_old_crate_texts_are_replaced(self) -> None:
        self.assertEqual(display_package("6 l (Kasten)", "Afri Cola Extra Koffein", True), "6 × 1 l")
        self.assertEqual(display_package("12 l (Kasten)", "Coca-Cola", True), "12 × 1 l")
        self.assertEqual(display_package("2 l (Mehrfachpackung)", "Bitburger Pils", True), "4 × 0,5 l")

    def test_split_in_brackets_replaces_the_total(self) -> None:
        self.assertEqual(display_package("340 g (4 x 85 g)", "Bagels Sesam", False), "4 × 85 g")
        self.assertEqual(display_package("450g (15x30g)", "Fischstäbchen", False), "15 × 30 g")
        self.assertEqual(display_package("500 g (6 x 83,33 g)", "Hefeklöße", False), "6 × 83,33 g")
        self.assertEqual(display_package("9 L (6 x 1,5 L)", "Gerolsteiner Medium", True), "6 × 1,5 l")
        self.assertEqual(display_package("80 ml (4 x 20 ml)", "Shots", True), "4 × 20 ml")
        # Klammer passt nicht zur Gesamtmenge oder ist keine Aufteilung: bleibt.
        self.assertEqual(display_package("670 g (Abtropfgewicht 360 g)", "Gurken", False), "670 g (Abtropfgewicht 360 g)")
        self.assertEqual(display_package("500 g (2 x 100 g)", "X", False), "500 g (2 x 100 g)")

    def test_single_packs_keep_their_size_in_one_notation(self) -> None:
        # Zahl, Leerzeichen, kleine Einheit, Komma, kein ℮ (Auftrag der Koordination 13.12.2026).
        self.assertEqual(display_package("1.5l", "Fruit & water Brombeere", True), "1,5 l")  # Beere ist kein Bier
        self.assertEqual(display_package("1,5 l", "Sprudelnder Himbeere Gerolsteiner", True), "1,5 l")
        self.assertEqual(display_package("2 l", "Coca-Cola", True), "2 l")
        self.assertEqual(display_package("5 l", "Budweiser Partyfass", True), "5 l")
        self.assertEqual(display_package("6 l", "Katzenstreu", False), "6 l")
        self.assertEqual(display_package("500g", "Joghurt", False), "500 g")
        self.assertEqual(display_package("4x120g", "Joghurt", False), "4 × 120 g")
        self.assertEqual(display_package("1,25L", "Cola", True), "1,25 l")
        self.assertEqual(display_package("1000 g ℮", "Mehl", False), "1 kg")
        self.assertEqual(display_package("1000 ml", "Milch", False), "1 l")
        self.assertEqual(display_package("0.33 L", "Cola", True), "0,33 l")
        self.assertEqual(display_package("1 Ltr", "Milch", False), "1 l")
        self.assertEqual(display_package("7,92 l", "Cola", True), "24 × 0,33 l")
        self.assertEqual(display_package("454g", "Butter Cookies", False), "454 g")  # angegebene Menge bleibt genau
        self.assertEqual(display_package("20 × 1,75 g", "Tee", False), "20 × 1,75 g")
        self.assertEqual(display_package("400 g (Abtropfgewicht 240 g)", "Mais", False),
                         "400 g (Abtropfgewicht 240 g)")
        self.assertEqual(display_package("unbekannt", "X", False), "unbekannt")
        self.assertEqual(display_package("", "X", False), "")

    def test_names_give_the_split(self) -> None:
        self.assertEqual(display_package("300g", "Tuc Original 3-pack", False), "3 × 100 g")

    def test_relabel_plans_only_real_changes(self) -> None:
        self.assertEqual(planned_label({"name": "Wasser", "category": "Getränke", "package_size": "9l"}, "Getränke"),
                         "6 × 1,5 l")
        self.assertIsNone(planned_label({"name": "Wasser", "category": "Getränke", "package_size": "6 × 1,5 l"},
                                        "Getränke"))
        self.assertIsNone(planned_label({"name": "Katzenstreu", "category": "Tierbedarf", "package_size": "10 l"},
                                        "Getränke"))

    def test_articles_without_barcode_get_the_split_too(self) -> None:
        beer = {"name": "Beck's Pilsener", "package": {"unit": "ml", "total": "7929", "original": "7,92 l"}}
        self.assertEqual(planned_article_label(beer, True), "24 × 0,33 l")
        self.assertIsNone(planned_article_label({"name": "Butter", "package": {"original": "250 g"}}, False))
        self.assertIsNone(planned_article_label({"name": "X", "package": None}, False))


if __name__ == "__main__":
    unittest.main()
