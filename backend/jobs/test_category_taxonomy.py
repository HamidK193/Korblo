import unittest

from category_taxonomy import classify, is_alcoholic, taxonomy


def path(tags=None, name=""):
    return classify(tags, name).path


class TaxonomyFileTests(unittest.TestCase):
    def test_every_rule_points_to_a_known_subcategory_and_ids_are_unique(self) -> None:
        data = taxonomy()
        self.assertEqual(len(data["order"]), len(set(data["order"])))
        self.assertIn("sonstiges/sonstiges", data["names"])
        self.assertTrue(all(target.path in data["names"] for target, *_ in data["rules"]))

    def test_alcohol_is_marked(self) -> None:
        self.assertTrue(is_alcoholic(classify(["en:beers"], "Pils")))
        self.assertFalse(is_alcoholic(classify(["en:fruit-juices"], "Apfelsaft")))


class ProduceLastTests(unittest.TestCase):
    """Obst- und Gemüsenamen stecken in Säften, Konserven und Gewürzen; frische Ware bleibt."""

    def test_processed_goods_leave_fresh_produce(self) -> None:
        self.assertEqual(path(["en:beverages"], "albi Kirsch Banane"), "getraenke/softdrinks")
        self.assertEqual(path(["en:tea-based-beverages", "en:iced-teas-preparations"], "Lord Nelson Teegetränk Typ Zitrone"),
                         "fruehstueck/tee-kakao")
        self.assertEqual(path(["en:cucumbers", "en:pickled-gherkins"], "Spreewaldhof Gewürzgurken"), "vorrat/konserven")
        self.assertEqual(path(["en:vegetables", "en:tomatoes"], "la campagna Gehackte Tomaten"), "vorrat/konserven")
        self.assertEqual(path(["en:fruits", "en:mandarins"], "Beste Ernte Mandarinen Dose"), "vorrat/konserven")
        self.assertEqual(path(["en:culinary-plants", "en:grated-horseradish"], "Thomy scharfer Meerrettich"), "vorrat/saucen")
        self.assertEqual(path(["en:dried-products", "en:herbs-and-spices", "en:herbs"], "Kania Thymian gerebelt"),
                         "vorrat/gewuerze")
        self.assertEqual(path(["en:non-dairy-yogurts", "en:soy-milk-yogurts"], "alpro Himbeere Apfel"),
                         "vegan/vegane-alternativen")
        self.assertEqual(path([], "Larsen Tomaten Sill")[:5], "obst-")  # ohne Hinweis bleibt es beim Namen

    def test_fresh_produce_stays(self) -> None:
        for name, tags in [("Rewe Bio Basilikum", ["en:herbs-and-spices", "en:herbs"]), ("Bananen", []),
                           ("SanLucar Pralinentomaten", ["en:vegetables", "en:tomatoes"]),
                           ("Ja Stangenspargel", ["en:vegetables", "en:asparagus"]), ("REWE Suppengrün", []),
                           ("Rewe-Regional Eisbergsalat", ["en:salads"]), ("Wassermelone", []),
                           ("Lidl Weintrauben Mixed Seedless Grapes", ["en:fruits", "en:grapes"])]:
            with self.subTest(name=name):
                self.assertEqual(path(tags, name).split("/")[0], "obst-gemuese")


class TagTests(unittest.TestCase):
    def test_pet_food_is_its_own_aisle_split_by_animal(self) -> None:
        self.assertEqual(path(["en:pet-food", "en:dog-food"]), "tier/hund")
        self.assertEqual(path(["en:pet-food", "en:cat-food"]), "tier/katze")
        self.assertEqual(path(["en:pet-food"], "Futter"), "tier/weitere")
        self.assertNotEqual(path([], "Katzenzungen Vollmilch")[:5], "tier/")

    def test_most_specific_tag_wins(self) -> None:
        self.assertEqual(path(["en:plant-based-foods-and-beverages", "en:beverages", "en:fruit-juices"]), "getraenke/saft")
        self.assertEqual(path(["en:dairies", "en:yogurts"]), "molkerei-eier/joghurt-quark")
        self.assertEqual(path(["en:dairies", "en:coconut-milks"]), "vorrat/konserven")
        self.assertEqual(path(["en:dairies", "en:peanut-butters"]), "fruehstueck/aufstriche")
        self.assertEqual(path(["en:plant-based-foods", "en:meals", "en:fermented-vegetables", "en:sauerkrauts"]),
                         "vorrat/konserven")
        self.assertEqual(path(["en:condiments", "en:onions-and-their-products", "en:onions"]), "obst-gemuese/gemuese")

    def test_collective_tags_do_not_count_as_specific_categories(self) -> None:
        # "plant-based-foods-and-beverages" ist kein Getränk, "biscuits-and-cakes" kein Keks.
        self.assertEqual(path(["en:plant-based-foods-and-beverages", "en:breads"]), "brot-backwaren/brot")
        self.assertEqual(path(["en:sweet-snacks", "en:biscuits-and-cakes", "en:cakes"]), "brot-backwaren/kuchen-gebaeck")

    def test_frozen_products_stay_frozen(self) -> None:
        self.assertEqual(path(["en:frozen-foods", "en:pizzas", "en:frozen-pizzas"]), "tiefkuehl/pizza")
        self.assertEqual(path(["en:frozen-foods", "en:vegetables", "en:spinachs"]), "tiefkuehl/gemuese-obst")
        self.assertEqual(path(["en:frozen-desserts"], "Pudding"), "tiefkuehl/eis")
        self.assertEqual(path(["en:ice-creams", "en:pistachios"], "Eiscreme Pistazie"), "tiefkuehl/eis")

    def test_tags_beat_names_and_names_refine_within_the_category(self) -> None:
        self.assertEqual(path(["en:dairies"], "Shampoo"), "molkerei-eier/milch")
        self.assertEqual(path(["en:baby-foods"], "Bananen"), "baby/baby")
        self.assertEqual(path(["en:cheeses"], "Gorgonzola piccante"), "kaese/weich-hartkaese")
        self.assertEqual(path(["en:breads"], "Mais-Knäckebrot"), "brot-backwaren/knaeckebrot")

    def test_generic_beverage_tag_only_after_names(self) -> None:
        self.assertEqual(path(["en:beverages"], "Ceylon Assam Schwarztee"), "fruehstueck/tee-kakao")
        self.assertEqual(path(["en:beverages"], "Erfrischung Getränk"), "getraenke/softdrinks")

    def test_untranslated_tags_are_read_as_text(self) -> None:
        self.assertEqual(path(["de:Spülmittel"]), "drogerie-haushalt/haushalt")
        self.assertEqual(path(["en:Konserven"]), "vorrat/konserven")
        self.assertEqual(path(["en:Gewürzmittel"]), "vorrat/gewuerze")


class NameTests(unittest.TestCase):
    def test_german_names(self) -> None:
        examples = {
            "drogerie-haushalt/koerperpflege": ["Shampoo", "Zahnpasta", "Duschgel Sport"],
            "drogerie-haushalt/haushalt": ["Spülmittel", "Toilettenpapier", "Vollwaschmittel Pulver"],
            "drogerie-haushalt/gesundheit": ["Vitamin C Brausetabletten", "Magnesium"],
            "baby/baby": ["Babybrei", "Folgemilch", "Babygläschen Gemüse"],
            "tier/hund": ["Hundekuchen", "Welpenfutter Huhn", "Nassfutter für Hunde"],
            "tier/katze": ["Katzenfutter", "Katzenstreu klumpend", "Kitten Trockenfutter"],
            "tier/weitere": ["Wildvogelfutter", "Kleintierstreu", "Fischfutter Flocken"],
            "fruehstueck/aufstriche": ["Erdnussbutter", "Blütenhonig", "Erdbeerkonfitüre", "Nuss-Nougat-Creme"],
            "vorrat/konserven": ["Kokosmilch", "Kidney Bohnen", "Dosentomaten", "Sauerkraut"],
            "vorrat/saucen": ["Senf", "Tomatenketchup", "Pesto Genovese", "Mayonnaise"],
            "vorrat/gewuerze": ["Gemüsebrühe", "Jodsalz"],
            "vorrat/nudeln-reis": ["Spaghetti", "Basmati Reis", "Kartoffelknödel"],
            "vorrat/backzutaten": ["Backmischung", "Puddingpulver", "Mehl Type 405"],
            "vegan/fleischersatz": ["Veganer Aufschnitt", "Falafel", "Vegane Salami"],
            "vegan/vegane-alternativen": ["Vegane Butter", "Veganer Frischkäse"],
            "vegan/pflanzendrinks": ["Hafer Drink", "Sojamilch", "Hafer-Drink", "Mandel Drink", "Kokosdrink"],
            "molkerei-eier/desserts": ["Milchreis", "Pudding"],
            "molkerei-eier/eier": ["Eier aus Bodenhaltung"],
            "molkerei-eier/butter-margarine": ["Butter"],
            "molkerei-eier/joghurt-quark": ["Joghurt", "Naturjoghurt mild", "Magerquark"],
            "kaese/frischkaese": ["Frischkäse", "Mozzarella"],
            "getraenke/wein-sekt": ["Rotwein", "Sekt trocken"],
            "getraenke/bier": ["Bier", "Pils"],
            "getraenke/wasser": ["Mineralwasser"],
            "getraenke/saft": ["Solevita Multivitaminsaft", "Orangensaft"],
            "fleisch-fisch/fleisch": ["Hähnchen", "Hofmaier Hähnchenfleisch in eigenem Saft"],
            "fleisch-fisch/fisch": ["Lachs", "Rewe Thunfisch in eigenem Saft"],
            "fleisch-fisch/wurst-aufschnitt": ["Salami", "Mortadella mit Pistazien"],
            "brot-backwaren/brot": ["Brot", "Vollkornbrot"],
            "brot-backwaren/broetchen-toast": ["Brötchen", "Mehrkorntoast"],
            "suesses-snacks/schokolade": ["Schokolade", "Vollmilchschokolade", "Vegane Schokolade"],
            "suesses-snacks/kekse": ["Kekse", "Butterkekse"],
            "suesses-snacks/chips-nuesse": ["Chips", "Erdnussflips"],
            "obst-gemuese/obst": ["Bananen", "Äpfel", "Tafeltrauben hell kernlos"],
            "obst-gemuese/gemuese": ["Kartoffeln", "Zucchini"],
            "fertiges-feinkost/suppen": ["Gulaschsuppe"],
            "fertiges-feinkost/salate": ["Eiersalat mit Schnittlauch"],
            "tiefkuehl/eis": ["Speiseeis"],
            "tiefkuehl/pommes-kartoffel": ["Pommes"],
            "tiefkuehl/weitere": ["Tiefkühlpizza"],
        }
        for expected, names in examples.items():
            for name in names:
                with self.subTest(name=name):
                    self.assertEqual(path([], name), expected)

    def test_boundaries_do_not_match_parts_of_words(self) -> None:
        for name in ["Butterfly", "Eisenschraube", "Weinregal", "Reisebeutel", "Bio", "Unbekannt", "", None]:
            with self.subTest(name=name):
                self.assertEqual(path(None, name), "sonstiges/sonstiges")
        # Kurze Grundwörter zählen nicht als Endung: Schwein ist kein Wein.
        self.assertNotEqual(classify([], "Schwein Nacken").category_id, "getraenke")
        self.assertEqual(path([], "Truthahn-Salami mit pflanzlichem Fett"), "fleisch-fisch/wurst-aufschnitt")

    def test_vegetarian_alternatives_never_land_in_meat_or_dairy(self) -> None:
        self.assertEqual(classify(["en:sausages"], "Vegane Bratwurst").category_id, "vegan")
        self.assertEqual(classify(["en:cheeses"], "Veganer Gouda-Style").category_id, "vegan")


if __name__ == "__main__":
    unittest.main()
