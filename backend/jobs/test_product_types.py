import json
import unittest
from decimal import Decimal
from pathlib import Path

from product_types import match_type, product_types

STANDARD = Path(__file__).resolve().parents[2] / "data" / "standard_products.json"


def type_id(name, package):
    kind = match_type(name, package)
    return kind.id if kind else None


class ProductTypeTests(unittest.TestCase):
    def test_every_type_is_a_standard_product_with_a_sane_range(self) -> None:
        standard = {item["id"] for item in json.loads(STANDARD.read_text(encoding="utf-8"))}
        for kind in product_types():
            with self.subTest(kind=kind.id):
                self.assertIn(kind.id, standard)
                self.assertLessEqual(kind.min, kind.max)
                self.assertGreater(kind.reference, 0)

    def test_private_labels_and_brands_of_one_type_compare(self) -> None:
        self.assertEqual(type_id("GUT&GÜNSTIG Deutsche Markenbutter mildgesäuert", "250 g"), "butter_250")
        self.assertEqual(type_id("Kerrygold Original Irische Butter", "250 g"), "butter_250")
        self.assertEqual(type_id("Bärenmarke H-Milch 3.5%", "1 l"), "milk_35")
        self.assertEqual(type_id("Weihenstephan Haltbare Milch 1,5% Fett", "1 l"), "milk_15")
        self.assertEqual(type_id("Ein Herz für Erzeuger 10 frische Eier aus Bodenhaltung", "10 Stück"), "eggs_10")
        self.assertEqual(type_id("Pasta Rey Penne No. 79", "500 g"), "pasta_500")

    def test_variants_and_lookalikes_stay_out(self) -> None:
        for name, package in [
            ("Kräuterbutter", "250 g"), ("Bio Butter", "250 g"),
            ("Laktosefreie H-Milch 3,5%", "1 l"), ("Kakao Trunk Vollmilch", "1 l"),
            ("YOUCOOK Nudelsuppe mit Rinderhackfleisch & Gemüse", "450 g"),
            ("Haribo Wilde Erdbeeren", "300 g"), ("Gegrillte Paprika", "290 g"),
            ("Vollkorn Spaghetti", "500 g"), ("Eier aus Freilandhaltung", "10 Stück"),
            ("DEMETER CAMPO VERDE Tomaten Polpa", "700 g"), ("Tomaten Passata", "500 g"),
        ]:
            with self.subTest(name=name):
                self.assertIsNone(type_id(name, package))

    def test_basics_word_must_not_start_another_product(self) -> None:
        # Das Basics-Wort am Anfang eines längeren Worts ist ein anderes Produkt (Fehlerfund 13.12.2026).
        for name, package in [
            ("Butterspekulatius Favorina", "250 g"), ("Butter-Spekulatius Goldora", "250 g"),
            ("Buttermilch", "500 g"), ("Eierlikör", "500 ml"), ("Eier-Likör", "500 ml"),
            ("Eiernudeln", "500 g"), ("Vollmilchschokolade", "1 l"), ("Milchreis", "1 l"),
            ("Zuckerguss weiß", "1 kg"), ("Apfel-Rotkohl", "720 g"), ("Apfel-Zimtschnecken", "1 kg"),
            ("Zitronen-Dessert mit Mousse", "500 g"), ("Zitronen-Fruchtaufstrich", "500 g"),
            ("Tomaten-Bolognese", "500 g"), ("Tomatenfruchtfleisch in Stücken", "400 g"),
            ("Trauben-Nuss-Müsli", "500 g"), ("Makkaroni-Chips", "500 g"), ("Pizza-Schnecken Salami", "1 kg"),
            ("Linsentopf mit Schweinefleisch", "500 g"), ("Möhren-Eintopf", "1 kg"),
            ("Thunfischbällchen", "200 g"), ("Thunfisch Sandwich", "200 g"),
            ("Frischkäse-Maultaschen", "200 g"), ("Desira Joghurtminis mild", "500 g"),
            ("Erdbeer-Mango Marmelade", "450 g"), ("Traubenzucker", "1 kg"), ("TofuPaprika", "500 g"),
            ("Meersalz-Butter", "250 g"), ("Irische Butter gesalzen", "250 g"),
            ("Butter Spekulatius Favorina", "250 g"), ("Butter Blätterteig", "275 g"), ("No Butter Vemondo", "250 g"),
            ("Extra Butter & Rapsöl ungesalzen", "250 g"), ("Fettarme H-Milch 1.5% REWE frei von", "1 l"),
        ]:
            with self.subTest(name=name):
                self.assertIsNone(type_id(name, package))

    def test_compound_words_of_the_same_product_still_count(self) -> None:
        for name, package, expected in [
            ("Deutsche Markenbutter", "250 g", "butter_250"), ("Süßrahmbutter", "250 g", "butter_250"),
            ("Butter ungesalzen", "250 g", "butter_250"), ("H-Vollmilch 3,5 %", "1 l", "milk_35"),
            ("Thunfischfilets in Sonnenblumenöl", "195 g", "tuna_195"), ("Thunfisch-Filets naturell", "195 g", "tuna_195"),
            ("Roggenvollkornbrot", "500 g", "wholegrain_bread_500"), ("Vollkorn-Bauernbrot", "500 g", "wholegrain_bread_500"),
            ("Vollkorntoastbrot", "500 g", "toast_500"), ("Erdbeerkonfitüre Extra", "450 g", "jam_450"),
            ("Rinderhackfleisch", "500 g", "minced_meat_500"), ("Hähnchenbrustfilets", "400 g", "chicken_breast_400"),
            ("Spaghettini No. 3", "500 g", "pasta_500"), ("Paprikaschoten rot", "500 g", "bell_peppers_500"),
            ("Frischkäsezubereitung Natur", "200 g", "cream_cheese_200"), ("Rispentomaten", "500 g", "tomatoes_500"),
            ("Cherrytomaten-Mix", "500 g", "tomatoes_500"), ("Blütenhonig", "500 g", "honey_500"),
            ("Brokkoli-Röschen", "500 g", "broccoli_500"),
        ]:
            with self.subTest(name=name):
                self.assertEqual(type_id(name, package), expected)

    def test_package_must_fit(self) -> None:
        self.assertIsNone(type_id("Deutsche Markenbutter", "500 g"))
        self.assertIsNone(type_id("Deutsche Markenbutter", None))
        self.assertIsNone(type_id("Deutsche Markenbutter", "unbekannt"))
        self.assertEqual(type_id("Deutsche Markenbutter", {"unit": "g", "total": "250"}), "butter_250")

    def test_comparable_price_scales_to_the_reference_amount(self) -> None:
        kind = match_type("Mineralwasser medium", "1 l")
        self.assertEqual(kind.id, "water_sparkling_15l")
        self.assertEqual(kind.comparable_price("0.20", {"unit": "ml", "total": "1000"}), Decimal("0.30"))
        rice = match_type("Basmati Reis", "500 g")
        self.assertEqual(rice.comparable_price("1.99", {"unit": "g", "total": "500"}), Decimal("3.98"))

    def test_still_and_sparkling_water_are_separate_basics(self) -> None:
        # water_15l bleibt die ID von „Mineralwasser still“, damit gespeicherte Listen weiter passen.
        # Medium zählt als „mit Kohlensäure“: gleiche Flaschen, gleiche Preise, nur weniger Kohlensäure.
        for name, package, expected in [
            ("Saskia Mineralwasser still", "1,5 l", "water_15l"),
            ("Gerolsteiner Mineralwasser Naturell", "1,5 l", "water_15l"),
            ("Vio Mineralwasser ohne Kohlensäure", "1 l", "water_15l"),
            ("Saskia Mineralwasser classic", "1,5 l", "water_sparkling_15l"),
            ("Gerolsteiner Sprudel", "1,5 l", "water_sparkling_15l"),
            ("Bad Vilbeler Mineralwasser Medium", "1 l", "water_sparkling_15l"),
            ("Mineralwasser mild", "1,5 l", "water_sparkling_15l"),
            # Sammelangebot mit beiden Sorten: gilt für still, beide Sorten kosten dort gleich viel.
            ("Mineralwasser still oder medium", "1,5 l", "water_15l"),
        ]:
            with self.subTest(name=name):
                self.assertEqual(type_id(name, package), expected)

    def test_water_without_sort_flavour_or_non_drinks_stays_out(self) -> None:
        for name, package in [
            ("Gerolsteiner Mineralwasser", "1,5 l"),  # Sorte unbekannt
            ("Tafelwasser still", "1,5 l"),
            ("Volvic Wassermelone still", "1,5 l"),
            ("Mineralwasser still mit Wassermelonen-Geschmack", "1,5 l"),
            ("Mineralwasser medium Zitrone", "1,5 l"),
            ("Vöslauer Balance Pfirsich still", "1,5 l"),
            ("Kokoswasser still", "1 l"),
            ("Heilwasser still", "1 l"),
            ("Mizellen-Reinigungswasser still", "1 l"),
            ("Destilliertes Wasser still", "1 l"),
            ("Mineralwasser still 6 x 1,5 l", "6 x 1,5 l"),
        ]:
            with self.subTest(name=name):
                self.assertIsNone(type_id(name, package))

    def test_everyday_basics(self) -> None:
        for name, package, expected in [
            ("Rio d'Oro Apfelsaft klar", "1 l", "apple_juice_1l"),
            ("Hohes C Apfelsaft naturtrüb", "1,5 l", "apple_juice_1l"),
            ("Milbona Frischkäse Doppelrahmstufe", "200 g", "cream_cheese_200"),
            ("Philadelphia Original", "175 g", "cream_cheese_200"),
            ("Rama Original", "400 g", "margarine_500"),
            ("Deli Reform Margarine", "500 g", "margarine_500"),
            ("Gouda jung am Stück", "400 g", "cheese_block_400"),
            ("Holländischer Gouda mittelalt", "100 g", "cheese_block_400"),
            ("Milbona Gouda jung in Scheiben", "400 g", "cheese_slices_400"),
            ("Somat Classic Tabs", "40 Stück", "dishwasher_tabs_40"),
            ("Finish All in 1 Spülmaschinentabs", "60 Stück", "dishwasher_tabs_40"),
            ("Elmex Kariesschutz Zahnpasta", "75 ml", "toothpaste_75"),
            ("Dentalux Zahncreme Complex 3", "125 ml", "toothpaste_75"),
            ("Nivea Pflegedusche Creme Soft", "250 ml", "shower_gel_250"),
            ("Axe Duschgel 3 in 1", "400 ml", "shower_gel_250"),
            ("Schauma Shampoo 7 Kräuter", "400 ml", "shampoo_300"),
            ("Head & Shoulders Anti-Schuppen Shampoo", "300 ml", "shampoo_300"),
        ]:
            with self.subTest(name=name):
                self.assertEqual(type_id(name, package), expected)

    def test_brand_goods_are_no_basics(self) -> None:
        # Markenware kauft man nach Marke (Betreiberentscheidung 11.12.2026): keine Basics.
        for name, package in [
            ("Coca-Cola", "1,25 l"), ("Pepsi Cola light", "1 l"), ("Haribo Goldbären", "200 g"),
            ("Krombacher Pils", "0,5 l"), ("Milka Alpenmilch Schokolade", "100 g"),
            ("Leibniz Butterkekse", "200 g"), ("funny-frisch Chipsfrisch ungarisch Paprika", "175 g"),
            ("Langnese Vanille Eiscreme", "500 ml"), ("Jacobs Krönung Kaffee gemahlen", "500 g"),
            ("Tchibo Caffè Crema ganze Bohne", "1 kg"), ("Backkakao", "250 g"),
        ]:
            with self.subTest(name=name):
                self.assertIsNone(type_id(name, package))

    def test_everyday_lookalikes_stay_out(self) -> None:
        for name, package in [
            ("Apfelsaftschorle", "1 l"), ("Apfel-Kirsch-Saft", "1 l"), ("Apfelsaft Nektar", "1 l"),
            ("Frischkäse Kräuter", "200 g"), ("Körniger Frischkäse", "200 g"), ("Philadelphia mit Milka", "175 g"),
            ("Rama mit Butter", "400 g"), ("Bio Margarine", "500 g"),
            ("Gouda gerieben", "200 g"), ("Gouda Würfel", "200 g"), ("Gouda Scheiben", "100 g"),
            ("Kaffeebohnen in Zartbitterschokolade", "500 g"), ("Kidney Bohnen", "500 g"),
            ("Coca-Cola Zero Cherry", "1,25 l"),
            ("Ariel All in 1 Pods", "40 Stück"), ("WC-Tabs", "40 Stück"), ("Gebissreiniger Tabs", "60 Stück"),
            ("Spülmaschinen Salz", "2 kg"), ("Klarspüler Tabs", "40 Stück"),
            ("Elmex Kinder Zahnpasta", "75 ml"), ("Kukident Haftcreme", "60 ml"),
            ("Dusche & Bad Reiniger", "500 ml"), ("Duschgel Geschenkset", "250 ml"), ("Duschöl", "250 ml"),
            ("Hundeshampoo", "250 ml"), ("Trockenshampoo", "200 ml"), ("Sonax Autoshampoo", "500 ml"),
            # Andere Sorte (Koordination 14.12.2026): Spezialsalami und Raclette-Kartoffeln sind keine Standardware.
            ("Pistaziensalami Deluxe", "100 g"), ("Fuet-Salami K Gold Edition", "175 g"),
            ("Raclette-Kartoffeln", "1,5 kg"), ("Speisekartoffeln „Raclette“ Herzstücke", "1,5 kg"),
        ]:
            with self.subTest(name=name):
                self.assertIsNone(type_id(name, package))

    def test_offers_that_were_too_strict_before(self) -> None:
        # Basics-Prüfung 14.12.2026: einfacher Senf ist mittelscharf, Sandwichtoast ist Toast, „San Fabio“ ist
        # kein Bio; Bio-Ware bleibt draußen (auch BioBio und dmBio).
        self.assertEqual(type_id("Senf Best Moments", "175 ml"), "mustard_250")
        self.assertEqual(type_id("Sandwichtoast Weizen K-Classic", "750 g"), "toast_500")
        self.assertEqual(type_id("Spaghetti San Fabio", "500 g"), "pasta_500")
        for name, package in [("Süßer Senf", "250 ml"), ("Senfgurken", "300 g"), ("Zitronen BioBio", "500 g"),
                              ("Bio Zitronen", "500 g"), ("Haferflocken dmBio", "500 g")]:
            with self.subTest(name=name):
                self.assertIsNone(type_id(name, package))

    def test_all_in_one_is_a_product_name_not_an_ingredient(self) -> None:
        self.assertEqual(type_id("Somat All in 1 Tabs", "40 Stück"), "dishwasher_tabs_40")
        self.assertEqual(type_id("Somat All in One Tabs", "40 Stück"), "dishwasher_tabs_40")
        # „mit“ trennt weiter die Zutaten ab.
        self.assertIsNone(type_id("YOUCOOK Nudelsuppe mit Rinderhackfleisch & Gemüse", "450 g"))

    def test_every_type_has_an_image_or_a_proposed_subject(self) -> None:
        root = Path(__file__).resolve().parents[2]
        todo = json.loads((root / "data" / "basic_image_subjects_todo.json").read_text(encoding="utf-8"))["subjects"]
        # Motive der Bild-Pipeline stehen in BASIC_SUBJECTS (ai_packshots.py, ohne Import gelesen).
        pipeline = (root / "backend" / "jobs" / "ai_packshots.py").read_text(encoding="utf-8")
        # Freigegebene Bilder stehen in data/basic_images.json (nur noch in der Datenbank, nichts eingebaut).
        approved = json.loads((root / "data" / "basic_images.json").read_text(encoding="utf-8"))["approved"]
        ids = {kind.id for kind in product_types()}
        self.assertLessEqual(set(todo), ids)
        self.assertLessEqual(set(approved), ids)
        for entry in approved.values():
            self.assertRegex(entry["run"], r"^(pc|basics|studio)-[a-z0-9-]+$")
        for kind in product_types():
            with self.subTest(kind=kind.id):
                self.assertTrue(kind.id in approved or kind.id in todo or f'    "{kind.id}": "' in pipeline)

    def test_kaufda_requests_stay_well_under_the_limit(self) -> None:
        from kaufda_check import KAUFDA_RETAILERS
        from kaufda_offers_agent import MAX_REQUESTS, extra_queries, planned_queries
        queries = {kind.query for kind in product_types()}
        self.assertTrue(all(queries))
        # Die breiten Zusatzbegriffe (data/kaufda_queries.json) doppeln keinen Typ-Begriff und sich nicht.
        extra = [query.casefold() for query in extra_queries()]
        self.assertEqual(len(extra), len(set(extra)))
        self.assertFalse(set(extra) & {query.casefold() for query in queries})
        self.assertEqual(len(planned_queries()), len(queries) + len(extra))
        # Je Lauf eine Anfrage je Kette und Suchbegriff; Reserve für Fehlversuche und neue Ketten.
        self.assertLessEqual(len(KAUFDA_RETAILERS) * len(planned_queries()), MAX_REQUESTS * 0.9)
        # 13.12.2026 maßvoll angehoben (Zusatzbegriffe für Basics); die Pause je Anfrage bleibt 1,5 s.
        self.assertLessEqual(MAX_REQUESTS, 1150)


if __name__ == "__main__":
    unittest.main()
