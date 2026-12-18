import unittest

from category_taxonomy import classify, extra_categories, is_alcoholic, taxonomy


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
        self.assertEqual(path(["en:yogurts"], "Bananen"), "molkerei-eier/joghurt-quark")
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
            "getraenke/wasser-sorte-offen": ["Mineralwasser"],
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
            "tiefkuehl/pizza": ["Tiefkühlpizza"],
            "tiefkuehl/weitere": ["Tiefkühl Waffeln"],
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


class TaxonomyLayoutTests(unittest.TestCase):
    def test_drinks_start_with_water_and_kochen_backen_keeps_its_id(self) -> None:
        names = taxonomy()["names"]
        drinks = [sub.subcategory for path, sub in names.items() if path.startswith("getraenke/")]
        self.assertEqual(drinks, ["Wasser still", "Wasser mit Kohlensäure", "Wasser mit Geschmack",
                                  "Mineralwasser (Sorte offen)", "Saft & Schorle",
                                  "Limonade & Softdrinks", "Bier", "Wein & Sekt", "Spirituosen"])
        self.assertEqual(taxonomy()["labels"]["vorrat"], "Kochen & Backen")
        self.assertEqual(path([], "Spaghetti"), "vorrat/nudeln-reis")


class CatFoodTests(unittest.TestCase):
    def test_generic_pet_food_names_refine_by_brand(self) -> None:
        self.assertEqual(path([], "Whiskas Trockenfutter Adult 1"), "tier/katze")
        self.assertEqual(path([], "Purina Felix Original Nassfutter"), "tier/katze")
        self.assertEqual(path([], "Hunde Trockenfutter Adult"), "tier/hund")
        self.assertEqual(path([], "Trockenfutter Adult"), "tier/weitere")


class WaterTests(unittest.TestCase):
    """Wasser: still, mit Kohlensäure, mit Geschmack; vieles mit „Wasser“ im Namen ist kein Wasser."""

    def test_still_sparkling_and_flavoured(self) -> None:
        for name in ["Mineralwasser still, Saskia", "Mineralwasser Naturell, Quellbrunn", "Stilles Mineralwasser",
                     "Mineralwasser ohne Kohlensäure", "Volvic Eau minérale naturelle", "Aqua Still, Rewe Beste Wahl"]:
            with self.subTest(name=name):
                self.assertEqual(path([], name), "getraenke/wasser-still")
        for name in ["Mineralwasser Medium, Ja!", "Mineralwasser Classic", "Natürliches Mineralwasser Spritzig",
                     "Mineralwasser mit Kohlensäure", "Gerolsteiner Sprudel", "Eau pétillante, Saskia"]:
            with self.subTest(name=name):
                self.assertEqual(path([], name), "getraenke/wasser-sprudel")
        for name in ["Mineralwasser Limette", "Wasser mit Apfelgeschmack, Naturalis", "Vitaminwasser Pfirsich",
                     "Fruity Water Zitrone", "H2O Kirsch, Freeway", "Pro Aqua Pfirsich, K-Classic"]:
            with self.subTest(name=name):
                self.assertEqual(path([], name), "getraenke/wasser-geschmack")

    def test_mineral_water_without_variant_keeps_carbonation_open(self) -> None:
        for name in ["Mineralwasser", "Mineralwasser Gerolsteiner"]:
            with self.subTest(name=name):
                self.assertEqual(path([], name), "getraenke/wasser-sorte-offen")
                self.assertEqual(path(["en:waters", "en:sparkling-waters"], name), "getraenke/wasser-sprudel")

    def test_tags_and_names_together(self) -> None:
        self.assertEqual(path(["en:beverages", "en:waters", "en:still-waters"], "Volvic"), "getraenke/wasser-still")
        self.assertEqual(path(["en:beverages", "en:waters", "en:flavored-waters"], "Baze Mango Focus"),
                         "getraenke/wasser-geschmack")
        # Ein Name mit „still“ schlägt einen ungenauen Tag.
        self.assertEqual(path(["en:waters", "en:sparkling-waters"], "Mineralwasser still"), "getraenke/wasser-still")
        # Reines Wasser mit Softdrink-Tag kommt trotzdem zum Wasser.
        self.assertEqual(path(["en:beverages", "en:carbonated-drinks"], "Rheinfels Quelle Medium"),
                         "getraenke/wasser-sprudel")

    def test_things_named_water_that_are_not_water(self) -> None:
        self.assertEqual(path([], "Mizellenwasser trockene Haut, Balea"), "drogerie-haushalt/koerperpflege")
        self.assertEqual(path(["en:waters"], "Balea Mizellenwasser Mischhaut"), "drogerie-haushalt/koerperpflege")
        self.assertEqual(path([], "Gesichtswasser hautrein"), "drogerie-haushalt/koerperpflege")
        self.assertEqual(path([], "Makrelenfilet in Wasser, Chef Select"), "fleisch-fisch/fisch")
        self.assertEqual(path(["en:waters"], "Marklrelenfilet in Wasser"), "fleisch-fisch/fisch")
        self.assertEqual(path([], "Wasserkefir Ingwer"), "getraenke/softdrinks")
        self.assertEqual(path([], "Wassermelone"), "obst-gemuese/obst")
        self.assertEqual(path([], "Kong Strong Wasser-Melonen Geschmack Energy Drink"), "getraenke/softdrinks")
        self.assertEqual(path([], "Tonic Water, Schweppes"), "getraenke/softdrinks")
        self.assertEqual(path(["en:waters"], "Volvic Tee Hibiskus"), "getraenke/softdrinks")
        self.assertEqual(path([], "Kokoswasser, Solevita"), "getraenke/saft")
        self.assertEqual(path([], "Saft & Wasser Apfel, K-Bio"), "getraenke/saft")
        self.assertEqual(path([], "Meerwasser Nasenspray, Mivolis"), "drogerie-haushalt/gesundheit")
        self.assertEqual(path([], "Müsli 477 die geröstete Eiweißquelle"), "fruehstueck/muesli")


class JuiceTests(unittest.TestCase):
    def test_schorle_is_juice_and_juice_is_never_produce(self) -> None:
        self.assertEqual(path([], "Apfelschorle"), "getraenke/saft")
        self.assertEqual(path(["en:beverages", "en:soft-drinks"], "Rhabarber Schorle"), "getraenke/saft")
        self.assertEqual(path(["en:beverages", "en:soft-drinks"], "Roter Traubensaft"), "getraenke/saft")
        self.assertEqual(path(["en:fruits", "en:oranges"], "Orangensaft"), "getraenke/saft")
        self.assertEqual(path(["en:fruits"], "Apple Juice"), "getraenke/saft")
        self.assertEqual(path([], "Weinschorle rot"), "getraenke/wein-sekt")
        self.assertEqual(path([], "Agavendicksaft"), "fruehstueck/aufstriche")


class OverrideTests(unittest.TestCase):
    """Eindeutige Produktwörter im Namen schlagen falsche oder grobe OFF-Tags."""

    def test_clear_product_words_beat_tags(self) -> None:
        self.assertEqual(path(["en:dairies"], "Balea Shampoo"), "drogerie-haushalt/koerperpflege")
        self.assertEqual(path(["en:dairy-desserts", "en:puddings"], "Puddingpulver Vanille"), "vorrat/backzutaten")
        self.assertEqual(path(["en:meats"], "Rinderfond"), "vorrat/gewuerze")
        self.assertEqual(path(["en:meats"], "Fix für Würstchen Gulasch, Knorr"), "vorrat/gewuerze")
        self.assertEqual(path(["en:dairies", "en:sour-creams"], "Crunchips Sour Cream"), "suesses-snacks/chips-nuesse")
        self.assertEqual(path(["en:meat-alternatives"], "Grillkäse Kräuter"), "kaese/frischkaese")
        self.assertEqual(path(["en:chocolates"], "Schokoladenstreusel weiß"), "vorrat/backzutaten")
        self.assertEqual(path([], "Kaffeekapseln Lungo"), "fruehstueck/kaffee")

    def test_frozen_products_ignore_overrides(self) -> None:
        self.assertEqual(path(["en:frozen-foods"], "Puddingpulver"), "tiefkuehl/weitere")


class DairyTests(unittest.TestCase):
    def test_collective_dairy_tag_yields_to_clear_names(self) -> None:
        self.assertEqual(path(["en:dairies"], "Käse Gouda jung, Milbona"), "kaese/schnittkaese")
        self.assertEqual(path(["en:dairies"], "Manchego Curado"), "kaese/weich-hartkaese")
        self.assertEqual(path(["en:dairies"], "Kuvertüre Vollmilch"), "vorrat/backzutaten")
        self.assertEqual(path(["en:dairies"], "Miree Paprika Chili"), "molkerei-eier/milch")

    def test_compound_names_refine_within_dairy(self) -> None:
        self.assertEqual(path(["en:dairy-desserts"], "Landjoghurt mild, Milchwerke Schwaben"), "molkerei-eier/joghurt-quark")
        self.assertEqual(path(["en:dairy-desserts"], "Fruchtquark Pflaume-Zimt"), "molkerei-eier/joghurt-quark")
        self.assertEqual(path(["en:dairy-desserts"], "Milkshake Erdbeere"), "molkerei-eier/milch")
        self.assertEqual(path([], "Sahnepudding Schoko"), "molkerei-eier/desserts")
        self.assertEqual(path([], "Kirschgrütze"), "molkerei-eier/desserts")
        self.assertEqual(path([], "Kochcreme leicht"), "molkerei-eier/sahne")
        self.assertEqual(path([], "Joghurtschokolade")[:15], "suesses-snacks/")
        self.assertEqual(path([], "Yogurt Chocolate Muffin"), "brot-backwaren/kuchen-gebaeck")


class CheeseAndMeatTests(unittest.TestCase):
    def test_cheese_compounds(self) -> None:
        self.assertEqual(path(["en:cheeses"], "Kräuterfrischkäse"), "kaese/frischkaese")
        self.assertEqual(path(["en:cheeses"], "Ziegenweichkäse"), "kaese/weich-hartkaese")
        self.assertEqual(path([], "Frischkäse-Gipfel Meersalz & Rosmarin"), "kaese/frischkaese")
        self.assertEqual(path([], "Maasdammer in Scheiben"), "kaese/schnittkaese")
        self.assertEqual(path([], "Ofenleberkäse fein"), "fleisch-fisch/wurst-aufschnitt")
        self.assertEqual(path([], "Geflügelleberkäse"), "fleisch-fisch/wurst-aufschnitt")
        self.assertNotEqual(path([], "Käsekuchen")[:5], "kaese")

    def test_fish_meat_and_sausage(self) -> None:
        self.assertEqual(path([], "Filet de maqureaux au poivre, Aldi"), "fleisch-fisch/fisch")
        self.assertEqual(path(["en:meats"], "Schlemmerfilet Bordelaise"), "fleisch-fisch/fisch")
        self.assertEqual(path(["en:meats"], "Pangasiusfilet"), "fleisch-fisch/fisch")
        self.assertEqual(path(["en:fishes"], "Lachsschinken"), "fleisch-fisch/wurst-aufschnitt")
        self.assertEqual(path(["en:meats"], "Geflügel-Bierschinken"), "fleisch-fisch/wurst-aufschnitt")
        self.assertEqual(path(["en:meats"], "Rindswürstchen"), "fleisch-fisch/wurst-aufschnitt")
        self.assertEqual(path(["en:meats"], "Krustenbraten"), "fleisch-fisch/fleisch")
        self.assertEqual(path([], "Weißwurst-Senf"), "vorrat/saucen")
        self.assertEqual(path([], "Fischsauce")[:6], "vorrat")
        self.assertNotEqual(path([], "Prawn Crackers")[:13], "fleisch-fisch")


class KitchenTests(unittest.TestCase):
    def test_kochen_und_backen(self) -> None:
        self.assertEqual(path([], "Mango Püree, Diamond"), "vorrat/konserven")
        self.assertEqual(path(["en:pastas"], "Diamond Mango Püree"), "vorrat/konserven")
        self.assertEqual(path([], "Kartoffel Püree, Pfanni"), "vorrat/nudeln-reis")
        self.assertEqual(path([], "Kloßteig Halb & Halb"), "vorrat/nudeln-reis")
        self.assertEqual(path([], "Blütenhonig flüssig"), "fruehstueck/aufstriche")
        self.assertEqual(path([], "Apfelrotkohl"), "vorrat/konserven")
        self.assertEqual(path([], "Sonnenmais"), "vorrat/konserven")
        self.assertEqual(path([], "Trockenhefe"), "vorrat/backzutaten")
        self.assertEqual(path([], "Ruchmehl"), "vorrat/backzutaten")
        self.assertEqual(path([], "Avocadoöl"), "vorrat/oel-essig")
        self.assertEqual(path([], "Ras el Hanout"), "vorrat/gewuerze")
        self.assertEqual(path([], "Alpenjodsalz, Bad Reichenhaller"), "vorrat/gewuerze")
        self.assertEqual(path([], "Wasabi Paste"), "vorrat/gewuerze")

    def test_dried_herbs_and_onions_are_spices_fresh_ones_stay(self) -> None:
        self.assertEqual(path([], "Majoran gerebelt"), "vorrat/gewuerze")
        self.assertEqual(path(["en:onions"], "Knoblauch granuliert"), "vorrat/gewuerze")
        self.assertEqual(path([], "Salbei"), "obst-gemuese/salat-kraeuter")
        self.assertEqual(path([], "Kräuterbad Lavendel"), "drogerie-haushalt/koerperpflege")
        self.assertEqual(path([], "Kräutertee"), "fruehstueck/tee-kakao")


class FrozenTests(unittest.TestCase):
    def test_frozen_by_name_and_subcategory_from_the_name(self) -> None:
        self.assertEqual(path([], "Rosenkohl tiefgefroren"), "tiefkuehl/gemuese-obst")
        self.assertEqual(path(["en:herbs"], "Petersilie erntefrisch tiefgefroren"), "tiefkuehl/gemuese-obst")
        self.assertEqual(path(["en:frozen-foods"], "Kabeljaufilet-Portionen"), "tiefkuehl/fisch-fleisch")
        self.assertEqual(path(["en:frozen-foods"], "Bistro Baguette Salami"), "tiefkuehl/pizza")
        self.assertEqual(path(["en:frozen-foods"], "Nasi Goreng"), "tiefkuehl/fertiggerichte")
        self.assertEqual(path([], "Grid Fries"), "tiefkuehl/pommes-kartoffel")
        self.assertNotEqual(path([], "Schnittlauch gefriergetrocknet")[:9], "tiefkuehl")


class MoreNameTests(unittest.TestCase):
    def test_former_leftovers(self) -> None:
        examples = {
            "brot-backwaren/kuchen-gebaeck": ["Mini-Éclairs, REWE Beste Wahl", "Apfelstrudel", "Cupcakes"],
            "suesses-snacks/kekse": ["Elisenlebkuchen", "Dominosteine", "Linzeraugen", "Jaffa Cakes Orange"],
            "suesses-snacks/schokolade": ["Mini Schaumküsse Kokos", "Milchschnitte", "Kinder Pinguí Coco"],
            "suesses-snacks/chips-nuesse": ["Paranusskerne naturbelassen", "Trockenpflaumen", "Studentenfutter"],
            "vegan/vegane-alternativen": ["Mein Omelett Ersatz, Biovegan", "Ei-Ersatz", "Hafer Cuisine", "Hafercreme"],
            "vegan/fleischersatz": ["Vegane Schinkenwürfel", "Pflanzlich Räucherlaxxs"],
            "obst-gemuese/gemuese": ["Pilzmischung", "Pfifferlinge", "Broccoli"],
            "drogerie-haushalt/haushalt": ["Klarspüler", "Einmalhandschuhe latexfrei", "Spülmaschinensalz"],
            "drogerie-haushalt/gesundheit": ["Pferdesalbe", "Kollagen Trinkampullen"],
            "molkerei-eier/joghurt-quark": ["Schokigurt", "Quarkgenuss Kirsche", "Speisequark Magerstufe"],
        }
        for expected, names in examples.items():
            for name in names:
                with self.subTest(name=name):
                    self.assertEqual(path([], name), expected)


class ExtraCategoryTests(unittest.TestCase):
    """Weitere Gänge: vegane Alternativen auch in ihrem natürlichen Gang, Nuss-Nougat-Creme auch bei Süßem."""

    def extras(self, tags, name):
        return extra_categories(classify(tags, name), tags, name)

    def test_vegan_alternatives_also_show_up_in_their_natural_aisle(self) -> None:
        self.assertEqual(self.extras(["en:cheeses"], "Veganer Gouda-Style"), ["Käse"])
        self.assertEqual(self.extras([], "Vegane Genießerscheiben würzig"), ["Käse"])
        self.assertEqual(self.extras(["en:non-dairy-yogurts"], "Alpro Himbeere"), ["Milch, Molkerei & Eier"])
        self.assertEqual(self.extras([], "Hafer Drink"), ["Milch, Molkerei & Eier"])
        self.assertEqual(self.extras(["en:sausages"], "Vegane Bratwurst"), ["Fleisch, Wurst & Fisch"])
        self.assertEqual(self.extras([], "Tofu Natur"), [])

    def test_frozen_vegan(self) -> None:
        names = taxonomy()["names"]
        self.assertEqual(extra_categories(names["vegan/fleischersatz"], ["en:frozen-foods"], "Vegane Nuggets"),
                         ["Fleisch, Wurst & Fisch", "Tiefkühl"])
        tags = ["en:frozen-foods", "en:meat-alternatives"]
        self.assertEqual(path(tags, "Vegane Chicken Nuggets, Iglo")[:9], "tiefkuehl")
        self.assertEqual(self.extras(tags, "Vegane Chicken Nuggets, Iglo"), ["Vegetarisch & vegan"])
        self.assertEqual(self.extras(["en:frozen-foods"], "Spinat Pizza"), [])

    def test_sweet_spreads_also_under_sweets(self) -> None:
        self.assertEqual(path([], "Nutella Nuss-Nougat-Creme"), "fruehstueck/aufstriche")
        self.assertEqual(self.extras([], "Nutella Nuss-Nougat-Creme"), ["Süßes & Snacks"])
        self.assertEqual(self.extras(["en:spreads", "en:hazelnut-spreads"], "Nutella"), ["Süßes & Snacks"])
        self.assertEqual(self.extras([], "Schokocreme Zartbitter"), ["Süßes & Snacks"])
        for name in ["Blütenhonig", "Erdbeerkonfitüre", "Gouda jung", "Mineralwasser still"]:
            with self.subTest(name=name):
                self.assertEqual(self.extras([], name), [])

    def test_distinct_product_words_beat_misleading_words(self) -> None:
        cases = {"Lindt Lindor Milch": "suesses-snacks/schokolade", "Giotto Mini-Gebäckkugeln": "suesses-snacks/schokolade",
                 "Storck Nimm 2 Lachgummi": "suesses-snacks/suessigkeiten", "Zottarella Maxi-Rolle": "kaese/frischkaese",
                 "Illy Filterkaffee ganze Bohnen": "fruehstueck/kaffee", "Mini-Panettone Rosinen": "brot-backwaren/kuchen-gebaeck",
                 "Pommersche mit Schnittlauch": "fleisch-fisch/wurst-aufschnitt", "Grüne Bohnen": "vorrat/konserven",
                 "Sandwichtoast Weizen K-Classic": "brot-backwaren/broetchen-toast",
                 "Buttertoast Weizen": "brot-backwaren/broetchen-toast", "Hefeweizen": "getraenke/bier"}
        for name, expected in cases.items():
            with self.subTest(name=name):
                self.assertEqual(path([], name), expected)

    def test_every_extra_rule_is_known(self) -> None:
        data = taxonomy()
        for extra in data["extras"]:
            self.assertTrue(extra.source in data["labels"] or extra.source in data["names"])
            self.assertIn(extra.add, data["labels"])


if __name__ == "__main__":
    unittest.main()
