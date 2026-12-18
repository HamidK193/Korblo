import json
import unittest
from product_names import family_key
from datetime import date
from decimal import Decimal

from kaufda_offers_agent import (
    near_family,
    apply_brand_categories, clean_name, collect, display_size, grocery_category, match_catalog, offer_product_id, offer_records,
    pack_label, package_from_offer, regular_price, relabel_existing, retire_missing, same_size, size_key, snap, store,
)
from catalog_identity import package_key, parse_package
from price_update_job import ProductSeed, parse_item_valid_until, parse_kaufda_offers


def kaufda_page(offers, cards, banner="Gültig bis 19.12.2026"):
    """Kleine kaufDA-Seite: sichtbare Karten plus Seitendaten (__NEXT_DATA__) wie im Original."""
    data = {"props": {"pageProps": {"pageInformation": {"offers": {"main": {"items": offers}}}}}}
    items = "".join(f'<div role="listitem">{"".join(f"<span>{text}</span>" for text in card)}</div>' for card in cards)
    return (f"<html><body><p>{banner}</p>{items}"
            f'<script id="__NEXT_DATA__" type="application/json">{json.dumps(data)}</script></body></html>')


def page_offer(title, price, valid_from, valid_until, publisher="ALDI SÜD"):
    return {"type": "OFFER", "title": title, "publisherName": publisher, "validFrom": valid_from,
            "validUntil": valid_until, "prices": {"mainPrice": price}}


def parsed(name, price, texts, valid_until="2026-12-19", brand=None, query=None):
    return {"product_name": name, "price": price, "brand_name": brand,
            "brand_type": "manufacturer" if brand else "unknown",
            "source_url": "https://www.kaufda.de/Lidl/Sortiment/Butter", "observed_at": "2026-12-08T10:00:00+00:00",
            "valid_until": valid_until, "requires_app": False, "raw_payload": {"texts": texts}, "_query": query}


class FakeTable:
    """Supabase-Tabelle zum Mitschreiben: Filter werden gesammelt, execute liefert vorgegebene Zeilen."""

    def __init__(self, client, name):
        self.client, self.name, self.calls = client, name, []

    def __getattr__(self, method):
        def call(*args, **kwargs):
            self.calls.append((method, args, kwargs))
            return self
        return call

    def execute(self):
        self.client.log.append((self.name, self.calls))
        if any(method == "upsert" for method, _, _ in self.calls):
            return type("Result", (), {"data": []})()
        return type("Result", (), {"data": self.client.rows.get(self.name, [])})()


class FakeClient:
    def __init__(self, rows=None):
        self.rows, self.log = rows or {}, []

    def table(self, name):
        return FakeTable(self, name)


class KaufdaOfferTests(unittest.TestCase):
    def test_verified_netto_packs_supersede_the_wrong_size_without_rewriting_history(self) -> None:
        cases = [
            ("b82561b6-6189-4b89-ad2d-a936c002e3d6", "Biscoteria", "Schokobrötchen 8er", "360 g",
             1.49, "4.97", "360 g", "4.14", "netto_md:schokobroetchen biscoteria:1x3E+2g:1.49:2026-12-19"),
            ("f0a6fe26-1412-482d-b84e-9d2f965ea411", "Korn Mühle", "Eiweißbrot", "ProteinKorn, mit Leinsamen 500 g",
             1.99, "6.23", "500 g", "3.98", "netto_md:eiweissbrot kornmuehle:1x319g:1.99:2026-12-19"),
        ]
        for offer_id, brand, title, description, price, old_per, size, per, old_ref in cases:
            with self.subTest(title=title):
                offer = page_offer(title, price, "2026-12-13T23:00:00Z", "2026-12-19T19:00:00Z",
                                   publisher="Netto Marken-Discount")
                offer.update(id=offer_id, description=description)
                card = [brand, title, "Netto Marken-Discount", f"{price:.2f} €".replace(".", ","), f"({old_per} / kg)"]
                rows = parse_kaufda_offers(product=ProductSeed("brot", "Brot", "", "", [], []),
                                          retailer_id="netto_md", retailer_name="Netto Marken-Discount",
                                          source_url="https://www.kaufda.de/Netto-Marken-Discount/Sortiment/Brot",
                                          html=kaufda_page([offer], [card]))
                records = offer_records(rows, "netto_md", "Netto Marken-Discount")
                self.assertEqual(len(records), 1)
                row = records[0]
                self.assertEqual(row["package"]["original"], size)
                self.assertEqual(row["observation"]["price"], str(price))
                self.assertEqual(row["observation"]["unit_price"], per)
                self.assertEqual(row["observation"]["valid_from"], "2026-12-14")
                self.assertEqual(row["observation"]["valid_until"], "2026-12-19")
                self.assertNotEqual(row["observation"]["source_ref"], old_ref)
                self.assertEqual(row["supersedes_offer_ref"], old_ref)
                self.assertEqual(row["observation"]["raw_payload"]["price_checks"]["before"]["unit_price"], old_per)
                self.assertEqual(relabel_existing(FakeClient({"catalog_articles": [row["article"]]})), 0)
                same_family = {"gtin": "4316268631570", "id": "historical-gtin-article", "product_id": "gtin_4316268631570",
                               "family_key": row["family_key"], "package": row["package"]}
                client = FakeClient({"catalog_articles": [same_family]})
                self.assertEqual(match_catalog(client, records)["matched_catalog"], 0)
                self.assertEqual(row["observation"]["article_id"], row["article"]["id"])

                client = FakeClient()
                store(client, records)
                price_writes = [calls for table, calls in client.log if table == "price_observations"]
                self.assertEqual(price_writes[0][0], ("update", ({"is_public": False},), {}))
                self.assertIn(("in_", ("source_ref", [old_ref]), {}), price_writes[0])
                self.assertEqual(price_writes[1][0], ("upsert", ([row["observation"]],), {}))

                rows[0]["raw_payload"]["kaufda_offer"]["id"] = "different-offer"
                self.assertEqual(offer_records(rows, "netto_md", "Netto Marken-Discount"), [])
                rows[0]["valid_until"] = "2026-12-26"
                other_week = offer_records(rows, "netto_md", "Netto Marken-Discount")
                self.assertEqual(len(other_week), 1)
                self.assertIsNone(other_week[0]["supersedes_offer_ref"])

    def test_package_comes_from_the_unit_price_and_snaps_to_common_sizes(self) -> None:
        package, per, unit = package_from_offer(["KERRYGOLD", "0,99 €", "UVP", "3,29 €", "1 kg = 3.96"], Decimal("0.99"))
        self.assertEqual((Decimal(package["total"]), package["unit"], per, unit), (250, "g", Decimal("3.96"), "kg"))
        package, _, unit = package_from_offer(["Coca-Cola", "0,79 €", "1 l = 0.63"], Decimal("0.79"))
        self.assertEqual((Decimal(package["total"]), package["unit"], unit), (1250, "ml", "l"))
        self.assertEqual(package["original"], "1,25 l")
        # Nur Größen, die genau den Grundpreis ergeben: 3,99 € bei 2,02 €/l sind 1,98 l (6 × 0,33 l), keine 2 l.
        package, _, _ = package_from_offer(["Coca-Cola", "3,99 €", "1 l = 2.02"], Decimal("3.99"))
        self.assertEqual(Decimal(package["total"]), 1980)
        package, _, _ = package_from_offer(["Coca-Cola", "1,49 €", "1 l = 0.75"], Decimal("1.49"))
        self.assertEqual(Decimal(package["total"]), 2000)
        self.assertEqual(package_from_offer(["Butter", "1,99 €"], Decimal("1.99")), (None, None, None))

    def test_crooked_sizes_snap_to_crates_and_round_values(self) -> None:
        # Cent-gerundeter Grundpreis: 24 × 0,33 l, 6 × 0,355 l, 4 kg Orangen, 6,5 kg Schinken.
        self.assertEqual(snap(Decimal("7973"), "ml"), 7920)
        self.assertEqual(snap(Decimal("2124"), "ml"), 2130)
        self.assertEqual(snap(Decimal("3993"), "g"), 4000)
        self.assertEqual(snap(Decimal("6497"), "g"), 6500)
        self.assertEqual(snap(Decimal("137"), "g"), 137)

    def test_drink_crates_always_show_the_split(self) -> None:
        def label(total, name="Coca-Cola", drink=True):
            return pack_label({**parse_package(f"{total} ml"), "original": display_size(Decimal(total), "ml")}, name, drink)
        # Eindeutige Aufteilung: Es gibt keine 7,92-l-Flasche, nur 24 × 0,33 l.
        self.assertEqual(label(7920), "24 × 0,33 l")
        self.assertEqual(label(2130), "6 × 0,355 l")
        self.assertEqual(label(6600, "Beck's"), "20 × 0,33 l")
        self.assertEqual(label(1320, "Desperados 0.0%"), "4 × 0,33 l")
        self.assertEqual(label(10000, "Krombacher Pils"), "20 × 0,5 l")  # Bierkasten
        self.assertEqual(label(4500, "Weinpaket Rioja"), "6 × 0,75 l")
        # Mehrdeutig (12 × 1 l oder 24 × 0,5 l): die übliche Kastenform, nie „12 l (Kasten)“ (11.12.2026).
        self.assertEqual(label(12000), "12 × 1 l")
        self.assertEqual(label(6000, "Afri Cola Extra Koffein"), "6 × 1 l")
        self.assertEqual(label(9000, "Mineralwasser"), "6 × 1,5 l")
        self.assertEqual(label(10000, "Paulaner Spezi"), "20 × 0,5 l")
        self.assertEqual(label(2000, "Bitburger Pils"), "4 × 0,5 l")  # Bier gibt es nicht in 2-l-Flaschen
        self.assertEqual(label(6930, "Pils Krombacher"), "21 × 0,33 l")  # krumme Menge: nur so geht es auf
        self.assertEqual(label(1980), "6 × 0,33 l")  # am Grundpreis geprüft, nicht auf 2 l runden
        # Alte Texte mit „(Kasten)“ werden ersetzt.
        self.assertEqual(pack_label({**parse_package("6000 ml"), "original": "6 l (Kasten)"}, "Afri Cola", True), "6 × 1 l")
        # Gibt es auch als einzelne Flasche oder Fass: bleibt die Menge. 7 × 0,25 l ist keine übliche Packung.
        self.assertEqual(label(2000), "2 l")
        self.assertEqual(label(1500, "Mineralwasser"), "1,5 l")
        self.assertEqual(label(1750, "Lipton Ice Tea XXL"), "1,75 l")
        self.assertEqual(label(5000, "Desperados Bierfass mit Zapfhahn"), "5 l")
        self.assertEqual(label(10000, "Pils Partyfass"), "10 l")
        # Kein Getränk: kein Kasten.
        self.assertEqual(label(10000, "Katzenstreu", drink=False), "10 l")
        # Schon gelesene Mehrfachpackungen bleiben, wie sie im Angebot stehen.
        self.assertEqual(pack_label(parse_package("6 x 1,5 l"), "Mineralwasser", True), "6 x 1,5 l")

    def test_names_give_the_split_for_every_product_when_it_fits(self) -> None:
        def label(text, name, drink=False):
            return pack_label(parse_package(text), name, drink)
        self.assertEqual(label("500 g", "Fruchtjoghurt 4er"), "4 × 125 g")
        self.assertEqual(label("9 l", "Mineralwasser 6 x 1,5 l", drink=True), "6 × 1,5 l")
        self.assertEqual(label("1,32 l", "Bier 4-Pack", drink=True), "4 × 0,33 l")
        self.assertEqual(label("500 g", "Joghurt 3er"), "500 g")  # 166,7 g ist keine Packungsgröße
        self.assertEqual(label("800 g", "Pizza 2 x 300 g"), "800 g")  # passt nicht zur Gesamtmenge

    def test_crooked_old_sizes_are_shown_rounded(self) -> None:
        def label(total, unit, name, drink):
            return pack_label(parse_package(f"{total} {unit}"), name, drink)
        self.assertEqual(label(7931, "ml", "Pepsi", True), "24 × 0,33 l")
        self.assertEqual(label(2124, "ml", "Corona Extra", True), "6 × 0,355 l")
        self.assertEqual(label(3993, "g", "Riesen-Orangen", False), "4 kg")
        self.assertEqual(label(195, "g", "Pralinen", False), "195 g")  # nächste übliche Größe, nicht 190 g
        self.assertEqual(snap(Decimal("195"), "g"), 195)
        self.assertEqual(snap(Decimal("181"), "g"), 180)

    def test_existing_offer_articles_get_the_new_label(self) -> None:
        crate = {"id": "a1", "name": "Pepsi", "product_id": "offer_1",
                 "package": {**parse_package("7931 ml"), "original": "7,931 l"},
                 "automatic_values": {"source_name": "Pepsi", "category": "Getränke"}}
        butter = {"id": "a2", "name": "Butter", "product_id": "butter_250g",
                  "package": {**parse_package("250 g"), "original": "250 g"},
                  "automatic_values": {"source_name": "Butter", "product_type": "butter_250g"}}
        client = FakeClient({"catalog_articles": [crate, butter]})
        self.assertEqual(relabel_existing(client), 1)
        updates = [(name, args) for name, calls in client.log for method, args, _ in calls if method == "update"]
        self.assertEqual(updates[0][0], "catalog_articles")
        self.assertEqual(updates[0][1][0]["package"]["original"], "24 × 0,33 l")
        self.assertEqual(updates[0][1][0]["package"]["total"], crate["package"]["total"])  # Menge bleibt
        self.assertEqual(updates[1], ("products", ({"package_size": "24 × 0,33 l"},)))

    def test_offers_label_drink_crates_without_changing_their_ids(self) -> None:
        cola = parsed("Coca-Cola", 9.99, ["Coca-Cola", "9,99 €", "1 l = 0.83"], query="Cola")
        [record] = offer_records([cola], "rewe", "REWE")
        self.assertEqual(record["product"]["package_size"], "12 × 1 l")
        self.assertEqual(record["article"]["package"]["original"], "12 × 1 l")
        self.assertEqual(Decimal(record["article"]["package"]["total"]), 12000)
        beer = parsed("Krombacher Pils", 10.99, ["Krombacher Pils", "10,99 €", "1 l = 1.10"])
        [record] = offer_records([beer], "rewe", "REWE")
        # Bier ist Markenware, kein Basic (11.12.2026): Markenartikel, Kasten trotzdem aufgeteilt.
        self.assertEqual((record["type"], record["article"]["package"]["original"]), (None, "20 × 0,5 l"))
        self.assertTrue(record["article"]["automatic_values"]["source_ref"].endswith(package_key(parse_package("10000 ml"))))
        litter = parsed("Katzenstreu", 4.99, ["Katzenstreu", "4,99 €", "1 l = 0.50"])
        [record] = offer_records([litter], "rewe", "REWE")
        self.assertEqual(record["article"]["package"]["original"], "10 l")  # kein Getränk: kein Kasten

    def test_display_size_is_readable(self) -> None:
        self.assertEqual(display_size(Decimal("1250"), "ml"), "1,25 l")
        self.assertEqual(display_size(Decimal("1000"), "g"), "1 kg")
        self.assertEqual(display_size(Decimal("250"), "g"), "250 g")
        self.assertEqual(display_size(Decimal("10"), "each"), "10 Stück")

    def test_repeated_brand_and_title_are_merged(self) -> None:
        self.assertEqual(clean_name("Coca-Cola Coca-Cola"), "Coca-Cola")
        self.assertEqual(clean_name("Milka Alpenmilch Milka Alpenmilch"), "Milka Alpenmilch")
        self.assertEqual(clean_name("Kerrygold  Original Butter"), "Kerrygold Original Butter")

    def test_regular_price_is_the_higher_second_amount(self) -> None:
        self.assertEqual(regular_price(["0,99 €", "UVP", "3,29 €", "1 kg = 3.96"], Decimal("0.99")), Decimal("3.29"))
        self.assertIsNone(regular_price(["1,99 €"], Decimal("1.99")))

    def test_typed_offers_keep_their_product_type_and_offers_without_package_are_dropped(self) -> None:
        # Ohne Markenfeld; eine Herstellermarke im Namen („Kerrygold …“) wäre kein Basic (eigener Test).
        rows = [parsed("Deutsche Markenbutter", 0.99, ["Deutsche Markenbutter", "0,99 €", "UVP", "3,29 €", "1 kg = 3.96"]),
                parsed("Milbona Kräuterbutter", 0.99, ["Milbona", "0,99 €", "1 kg = 9.90"]),
                parsed("Butter ohne Grundpreis", 1.99, ["1,99 €"]),
                # „Butter Landliebe“ mit UVP, aber ohne Grundpreis: keine Packung, keine geratene Größe.
                parsed("Butter Landliebe", 1.29, ["Landliebe", "Butter", "1,29 €", "UVP", "2,99 €"])]
        dropped = {}
        records = offer_records(rows, "lidl", "Lidl", dropped)
        self.assertEqual([(record["kind"], record["type"]) for record in records],
                         [("typed", "butter_250"), ("untyped", None)])
        self.assertEqual(len(dropped["no_package"]), 2)
        self.assertIsNone(records[0]["product"])
        observation, article = records[0]["observation"], records[0]["article"]
        # 0,99 € statt 3,29 € wären −70 %: unplausibel, der Normalpreis fällt weg (price_checks.py).
        self.assertEqual((observation["product_id"], observation["price"], observation["regular_price"]),
                         ("butter_250", "0.99", None))
        self.assertTrue(observation["is_public"])
        self.assertEqual((observation["price_basis"], observation["country_code"], observation["offer_type"]),
                         ("pack", "DE", "sale"))
        self.assertEqual((article["review_status"], article["comparison_key"]), ("verified", "type:butter_250"))
        self.assertEqual(observation["article_id"], article["id"])

    def test_sizes_and_weeks_of_one_name_get_their_own_source_refs(self) -> None:
        rows = [parsed("Coca-Cola", 0.79, ["Coca-Cola", "0,79 €", "1 l = 0.63"]),
                parsed("Coca-Cola", 1.49, ["Coca-Cola", "1,49 €", "1 l = 0.99"]),
                parsed("Coca-Cola", 0.75, ["Coca-Cola", "0,75 €", "1 l = 0.60"], valid_until="2026-12-26")]
        records = offer_records(rows, "lidl", "Lidl")
        self.assertEqual(len(records), 3)
        for key, field in (("article", "source_product_ref"), ("observation", "source_ref"), ("observation", "id")):
            values = [record[key][field] for record in records]
            with self.subTest(field=field):
                self.assertEqual(len(values), len(set(values)) if key == "observation" else len(values))
        refs = [record["article"]["source_product_ref"] for record in records]
        self.assertEqual(refs[0], refs[2])  # gleiche Flasche, neue Woche: derselbe Artikel
        self.assertNotEqual(refs[0], refs[1])  # andere Größe: eigener Artikel

    def test_each_page_is_loaded_once_and_missing_terms_are_not_errors(self) -> None:
        calls = []

        class NotFound(Exception):
            response = type("Response", (), {"status_code": 404})()

        def fetch(slug, query):
            calls.append((slug, query))
            raise NotFound()

        _, summary = collect(fetch=fetch, sleep=lambda _: None)
        self.assertEqual(len(calls), len(set(calls)))
        self.assertEqual(summary["error_count"], 0)
        self.assertEqual(summary["not_found"], summary["requests"])


class UntypedOfferTests(unittest.TestCase):
    """Angebote ohne Produkttyp: eigene Katalogartikel oder vorhandene GTIN-Produkte."""

    def meggle(self, retailer="lidl", price=0.95, per="3.80"):
        row = parsed("Meggle Streichzart", price, ["Meggle", "Streichzart", "0,95 €", "UVP", "2,79 €", f"1 kg = {per}"],
                     brand="Meggle", query="Butter")
        return offer_records([row], retailer, retailer.title())

    def test_untyped_offer_becomes_a_verified_article_of_an_offer_product(self) -> None:
        [record] = self.meggle()
        product, article, observation = record["product"], record["article"], record["observation"]
        self.assertEqual(record["kind"], "untyped")
        self.assertEqual(record["family_key"], "meggle:streichzart")
        self.assertEqual(product["id"], offer_product_id("meggle:streichzart", "250 g"))
        self.assertTrue(product["id"].startswith("offer_"))
        self.assertEqual((product["category"], product["subcategory"], product["basic_type"], product["package_size"]),
                         ("Milch, Molkerei & Eier", "Butter & Margarine", None, "250 g"))
        self.assertEqual((article["product_id"], article["review_status"], article["comparison_key"], article["gtin"]),
                         (product["id"], "verified", None, None))
        self.assertEqual(article["source"], "kaufDA Angebot")
        self.assertEqual(article["evidence_url"], "https://www.kaufda.de/Lidl/Sortiment/Butter")
        self.assertEqual((observation["product_id"], observation["article_id"]), (product["id"], article["id"]))
        self.assertEqual((observation["price"], observation["unit_price"], observation["unit"], observation["regular_price"]),
                         ("0.95", "3.80", "kg", None))  # 0,95 statt 2,79 € wären −66 %: Normalpreis fällt weg
        self.assertTrue(observation["is_public"])
        self.assertEqual(observation["source"], "kaufDA Angebot")

    def test_same_product_at_two_chains_shares_product_and_article_but_not_the_price(self) -> None:
        [lidl], [rewe] = self.meggle("lidl"), self.meggle("rewe", price=0.99, per="3.96")
        self.assertEqual(lidl["product"]["id"], rewe["product"]["id"])
        self.assertEqual(lidl["article"]["id"], rewe["article"]["id"])
        self.assertNotEqual(lidl["observation"]["id"], rewe["observation"]["id"])
        # Die Preis-ID hängt wie bei den Typ-Angeboten am Rohnamen (gleiches Schema, stabil je Woche).
        self.assertEqual(lidl["observation"]["source_ref"], "lidl:meggle streichzart:1x2.5E+2g:0.95:2026-12-19")
        self.assertEqual(self.meggle()[0]["observation"]["id"], lidl["observation"]["id"])

    def test_junk_and_unreliable_offers_are_dropped_with_a_reason(self) -> None:
        rows = [parsed("Parkside Akkuschrauber", 49.99, ["PARKSIDE", "Akkuschrauber", "49,99 €", "1 Stück = 49.99"]),
                parsed("Kerrygold Original Irische Butter", 3.29,
                       ["Kerrygold", "Original Irische Butter", "ab 0,88 €", "UVP", "3,29 €", "1 kg = 3.96"]),
                parsed("Safran Spezial", 4.99, ["Safran", "4,99 €", "1 kg = 4990.00"]),
                parsed("Socken", 4.99, ["Socken", "4,99 €", "1 Stück = 1.66"])]
        dropped = {}
        self.assertEqual(offer_records(rows, "lidl", "Lidl", dropped), [])
        self.assertEqual({reason: len(items) for reason, items in dropped.items()},
                         {"not_grocery": 2, "price_from": 1, "implausible_package": 1})

    def test_brand_only_names_use_the_search_term_of_the_page(self) -> None:
        self.assertIsNone(grocery_category("Pepsi", None))
        self.assertEqual(grocery_category("Pepsi", "Cola").subcategory, "Limonade & Softdrinks")
        self.assertIsNone(grocery_category("Akkuschrauber", None))
        # Der Name vor „mit“ zählt vor der Zutat: Pommersche mit Schnittlauch ist Wurst, kein Kraut.
        self.assertEqual(grocery_category("Pommersche mit Schnittlauch", "Wurst").category_id, "fleisch-fisch")

    def test_aldi_unit_price_label_gives_the_package(self) -> None:
        package, per, unit = package_from_offer(["BARISSIMO", "Unser Bester", "4,99 €", "kg-Preis 9.98"], Decimal("4.99"))
        self.assertEqual((package["original"], per, unit), ("500 g", Decimal("9.98"), "kg"))

    def test_netto_unit_price_with_slash_gives_the_package(self) -> None:
        # Netto Marken-Discount: „(5.52 / kg)“, „(0.75 / l)“, „(1.- / kg)“ (Grundpreis 1 €).
        package, per, unit = package_from_offer(
            ["Quarki", "Milchzauber", "Netto Marken-Discount", "1,49 €", "UVP", "1,89 €", "(5.52 / kg)"], Decimal("1.49"))
        self.assertEqual((package["unit"], per, unit), ("g", Decimal("5.52"), "kg"))
        package, per, unit = package_from_offer(["Orangen", "Netto Marken-Discount", "1,99 €", "(1.- / kg)"],
                                                Decimal("1.99"))
        self.assertEqual((package["original"], per, unit), ("2 kg", Decimal("1"), "kg"))
        package, _, unit = package_from_offer(["Wasser", "0,95 €", "(0.75 / l)"], Decimal("0.95"))
        self.assertEqual((package["unit"], unit), ("ml", "l"))

    def test_size_key_and_tolerance_match_the_apps(self) -> None:
        self.assertEqual(size_key({"total": "1.25E+3", "unit": "ml"}), "1250 ml")
        self.assertEqual(size_key({"total": "250", "unit": "g"}), "250 g")
        self.assertTrue(same_size({"total": "1.5E+3", "unit": "ml"}, {"total": "1500", "unit": "ml"}))
        self.assertTrue(same_size({"total": "245", "unit": "g"}, {"total": "250", "unit": "g"}))
        self.assertFalse(same_size({"total": "200", "unit": "g"}, {"total": "250", "unit": "g"}))
        self.assertFalse(same_size({"total": "250", "unit": "ml"}, {"total": "250", "unit": "g"}))
        # Lidl Coca-Cola 6 × 0,33 l (1,98 l) ist nicht die 2-l-Flasche aus dem Katalog.
        self.assertFalse(same_size({"total": "1980", "unit": "ml"}, {"total": "2000", "unit": "ml"}))
        self.assertTrue(same_size({"total": "1980", "unit": "ml"}, {"total": "1.98E+3", "unit": "ml"}))

    def catalog(self, *rows):
        return FakeClient({"public_catalog_articles": [
            {"article_id": f"a-{product}-{index}", "product_id": product, "gtin": product[5:], "family_key": family,
             "package": {"total": total, "unit": unit}, "image_url": image, "has_price": False}
            for index, (product, family, total, unit, image) in enumerate(rows)]})

    def test_offer_is_attached_to_the_catalog_article_with_same_family_and_size(self) -> None:
        records = self.meggle()
        client = self.catalog(("gtin_4000000000001", "meggle:streichzart", "250", "g", "https://img/1.jpg"),
                              ("gtin_4000000000002", "meggle:streichzart", "500", "g", "https://img/2.jpg"),
                              ("butter_250", "meggle:streichzart", "250", "g", None))
        stats = match_catalog(client, records)
        self.assertEqual(stats, {"matched_catalog": 1, "matched_among_duplicates": 0, "matched_near_family": 0, "new_products": 0})
        record = records[0]
        self.assertEqual(record["kind"], "matched")
        self.assertIsNone(record["product"])
        self.assertIsNone(record["article"])
        self.assertEqual((record["observation"]["product_id"], record["observation"]["article_id"]),
                         ("gtin_4000000000001", "a-gtin_4000000000001-0"))
        # Ein Abruf mit in-Filter auf family_key für alle Angebote.
        [(table, calls)] = client.log
        self.assertEqual(table, "public_catalog_articles")
        self.assertIn(("in_", ("family_key", ["meggle:streichzart"]), {}), calls)

    def test_duplicate_barcodes_prefer_the_article_with_an_image(self) -> None:
        records = self.meggle()
        client = self.catalog(("gtin_4000000000001", "meggle:streichzart", "250", "g", None),
                              ("gtin_4000000000009", "meggle:streichzart", "250", "g", "https://img/9.jpg"))
        stats = match_catalog(client, records)
        self.assertEqual((stats["matched_catalog"], stats["matched_among_duplicates"]), (1, 1))
        self.assertEqual(records[0]["observation"]["product_id"], "gtin_4000000000009")

    def test_without_catalog_match_the_offer_product_is_created(self) -> None:
        records = self.meggle()
        client = self.catalog(("gtin_4000000000001", "meggle:streichzart", "500", "g", "https://img/1.jpg"))
        stats = match_catalog(client, records)
        self.assertEqual(stats, {"matched_catalog": 0, "matched_among_duplicates": 0, "matched_near_family": 0, "new_products": 1})
        store(client, records)
        writes = [(table, next(args for method, args, _ in calls if method == "upsert"),
                   next((kwargs for method, _, kwargs in calls if method == "upsert"), {}))
                  for table, calls in client.log if any(method == "upsert" for method, _, _ in calls)]
        self.assertEqual([table for table, _, _ in writes], ["products", "catalog_articles", "price_observations"])
        products, articles = writes[0][1][0], writes[1][1][0]
        self.assertEqual(products[0]["id"], records[0]["product"]["id"])
        # Angelegte Produkte und Familienartikel werden nie überschrieben.
        self.assertEqual(writes[0][2], {"on_conflict": "id", "ignore_duplicates": True})
        self.assertEqual(writes[1][2], {"on_conflict": "id", "ignore_duplicates": True})
        self.assertEqual(articles[0]["id"], records[0]["observation"]["article_id"])

    def test_a_clear_brand_moves_new_offer_products_into_its_main_category(self) -> None:
        rows = [parsed("Lindt Hochfein Milch", 4.99, ["Lindt", "Hochfein Milch", "4,99 €", "1 kg = 24.95"],
                       brand="Lindt", query="Milch"),
                parsed("Bahlsen Hit Kekse", 1.99, ["Bahlsen", "Hit Kekse", "1,99 €", "1 kg = 9.95"], brand="Bahlsen")]
        records = offer_records(rows, "rewe", "Rewe")
        self.assertEqual(records[0]["product"]["category"], "Milch, Molkerei & Eier")
        lindt = [{"product_id": f"gtin_{i}", "brand_name": "Lindt", "category": "Süßes & Snacks",
                  "subcategory": "Schokolade & Riegel"} for i in range(5)]
        bahlsen = [{"product_id": f"gtin_m{i}", "brand_name": "Bahlsen", "category": "Süßes & Snacks",
                  "subcategory": "Schokolade & Riegel"} for i in range(6)]
        mixed = [{"product_id": "offer_x", "brand_name": "Lindt", "category": "Getränke", "subcategory": "Bier"}] * 9
        client = FakeClient({"public_catalog_articles": lindt + bahlsen + mixed})
        self.assertEqual(apply_brand_categories(client, records), 1)
        lindt_milch, kekse = records[0], records[1]
        self.assertEqual((lindt_milch["product"]["category"], lindt_milch["product"]["subcategory"]),
                         ("Süßes & Snacks", "Schokolade & Riegel"))
        self.assertEqual(lindt_milch["article"]["product_type"], "Süßes & Snacks")
        self.assertEqual(lindt_milch["article"]["automatic_values"]["category_from"], "brand")
        # Gleiche Hauptkategorie: die Unterkategorie aus dem Namen (Kekse) bleibt.
        self.assertEqual(kekse["product"]["subcategory"], "Kekse & Waffeln")

    def test_mixed_brands_keep_the_category_from_the_name(self) -> None:
        records = self.meggle()
        rows = [{"product_id": f"gtin_{i}", "brand_name": "Meggle", "category": category, "subcategory": sub}
                for i, (category, sub) in enumerate([("Käse", "Frischkäse")] * 3 + [("Kochen & Backen", "Gewürze & Brühe")] * 3)]
        self.assertEqual(apply_brand_categories(FakeClient({"public_catalog_articles": rows}), records), 0)
        self.assertEqual(records[0]["product"]["category"], "Milch, Molkerei & Eier")

    def test_matched_offers_write_only_the_price(self) -> None:
        records = self.meggle()
        client = self.catalog(("gtin_4000000000001", "meggle:streichzart", "250", "g", None))
        match_catalog(client, records)
        store(client, records)
        tables = [table for table, calls in client.log if any(method == "upsert" for method, _, _ in calls)]
        self.assertEqual(tables, ["price_observations"])

    def test_manufacturer_brand_is_no_basic(self) -> None:
        html = kaufda_page([], [["KERRYGOLD", "Original irische Butter", "Lidl", "0,99 €", "1 kg = 3.96"]])

        def fetch(slug, query):
            if slug == "Lidl" and query == "Butter":
                return "https://www.kaufda.de/Lidl/Sortiment/Butter", html
            raise type("NotFound", (Exception,), {"response": type("R", (), {"status_code": 404})()})()

        _, summary = collect(fetch=fetch, sleep=lambda _: None)
        self.assertEqual((summary["typed"], summary["untyped"]), (0, 1))

    def test_offer_image_stays_internal_template(self) -> None:
        # Prospektbild nur als interne Vorlage im raw_payload (16.12.2026), nie als Bildquelle.
        html = ('<div role="listitem"><img src="https://content-media.bonial.biz/a/main.jpg" alt="x">'
                '<span>MEINE METZGEREI</span><span>Putenschnitzel</span><span>ALDI SÜD</span>'
                '<span>4,99 €</span><span>kg-Preis 9.98</span></div>'
                '<div role="listitem"><span>Kabanos</span><span>ALDI SÜD</span><span>2,39 €</span></div>')
        product = ProductSeed(id="x", name="x", category="", package_size="", search_terms=[], barcodes=[])
        rows = parse_kaufda_offers(product=product, retailer_id="aldi_sued", retailer_name="Aldi Süd",
                                   source_url="https://www.kaufda.de/Aldi-Sued/Sortiment/Fleisch", html=html)
        images = {row["product_name"]: row["raw_payload"].get("offer_image") for row in rows}
        self.assertEqual(images, {"Putenschnitzel Meine Metzgerei": "https://content-media.bonial.biz/a/main.jpg",
                                  "Kabanos": None})

    def test_aldi_sued_pages_get_a_location_in_its_area(self) -> None:
        import json
        from urllib.parse import unquote
        from price_update_job import kaufda_cookies
        # Ohne Standort-Cookie liefert kaufDA dem GitHub-Server einen Ort ohne Aldi-Süd-Filialen (leere Seiten).
        self.assertEqual(json.loads(unquote(kaufda_cookies("Aldi-Sued")["location"]))["zip"], "60311")
        self.assertEqual(kaufda_cookies("Lidl"), {})

    def test_maker_brand_only_in_the_name_is_no_basic(self) -> None:
        html = kaufda_page([], [["Golden Toast Toastbrot", "Edeka", "1,19 €", "1 kg = 2.38"],
                                ["Toastbrot", "Edeka", "0,99 €", "1 kg = 1.98"]])

        def fetch(slug, query):
            if slug == "Edeka" and query == "Toast":
                return "https://www.kaufda.de/Edeka/Sortiment/Toast", html
            raise type("NotFound", (Exception,), {"response": type("R", (), {"status_code": 404})()})()

        records, summary = collect(fetch=fetch, sleep=lambda _: None)
        typed = [r["observation"]["product_name"] for r in records if r["kind"] == "typed"]
        self.assertEqual(typed, ["Toastbrot"])
        self.assertEqual(summary["untyped"], 1)

    def test_collect_reports_typed_untyped_and_dropped_offers(self) -> None:
        html = kaufda_page([], [["Meggle", "Streichzart", "Lidl", "0,95 €", "1 kg = 3.80"],
                                ["MILBONA", "Deutsche Markenbutter", "Lidl", "0,99 €", "1 kg = 3.96"],
                                ["Landliebe", "Butter", "Lidl", "1,29 €", "UVP", "2,99 €"]])
        calls = []

        def fetch(slug, query):
            calls.append(query)
            if slug == "Lidl" and query == "Butter":
                return "https://www.kaufda.de/Lidl/Sortiment/Butter", html
            raise type("NotFound", (Exception,), {"response": type("R", (), {"status_code": 404})()})()

        records, summary = collect(fetch=fetch, sleep=lambda _: None)
        self.assertIn("Käse", calls)  # Zusatzbegriffe aus data/kaufda_queries.json werden auch abgefragt
        self.assertEqual((summary["typed"], summary["untyped"], summary["untyped_families"]), (1, 1, 1))
        self.assertEqual(summary["dropped"], {"no_package": 1})
        self.assertEqual(summary["per_type"], {"butter_250": 1})
        self.assertEqual(len(records), 2)


class BasicsQueriesTest(unittest.TestCase):
    def test_extra_queries_cover_basics_without_offers(self):
        from kaufda_offers_agent import planned_queries
        queries = {query.casefold() for query in planned_queries()}
        for term in ("Speisequark", "Weizenmehl", "Salatgurke", "Karotten", "Geschirrspültabs", "Zahncreme",
                     "Rinderhackfleisch", "Hähnchenbrustfilet", "Gehackte Tomaten", "Fettarme Milch"):
            self.assertIn(term.casefold(), queries)

    def test_offer_without_package_is_kept_as_sample(self):
        from kaufda_offers_agent import offer_records
        row = {"product_name": "Bananen", "price": 1.29, "valid_until": None, "_query": "Bananen",
               "raw_payload": {"texts": ["Bananen", "1,29 €", "Herkunft: siehe Etikett"]}}
        dropped, samples = {}, []
        self.assertEqual(offer_records([row], "lidl", "Lidl", dropped, samples), [])
        self.assertEqual(len(dropped["no_package"]), 1)
        self.assertEqual(samples, [{"retailer": "lidl", "query": "Bananen", "name": "Bananen",
                                    "texts": ["Bananen", "1,29 €", "Herkunft: siehe Etikett"]}])

    def test_aldi_nord_unit_price_without_leading_one(self):
        from kaufda_offers_agent import package_from_offer
        package, per, unit = package_from_offer(["Bananen", "ALDI Nord", "1,19 €", "(kg = 1.19)"], Decimal("1.19"))
        self.assertEqual((Decimal(package["total"]), per, unit), (Decimal("1000"), Decimal("1.19"), "kg"))
        package, per, unit = package_from_offer(["Saft", "ALDI Nord", "1,39 €", "(Liter = 1.39)"], Decimal("1.39"))
        self.assertEqual((package["unit"], per, unit), ("ml", Decimal("1.39"), "l"))
        package, per, _ = package_from_offer(["Romatomaten", "0,99 €", "kg = 1.98"], Decimal("0.99"))
        self.assertEqual((Decimal(package["total"]), per), (Decimal("500"), Decimal("1.98")))
        # Spanne mehrerer Sorten: kein Grundpreis, keine Packung.
        self.assertEqual(package_from_offer(["Cheesecake", "2,49 €", "(kg = 15.56/13.83)"], Decimal("2.49")),
                         (None, None, None))
        # „10 kg = …“ ist nicht „1 kg“.
        self.assertIsNone(package_from_offer(["Sack", "5,00 €", "10 kg = 5.00"], Decimal("5.00"))[1])

    def test_loose_goods_priced_per_kg_count_as_one_kg(self):
        from kaufda_offers_agent import offer_records, package_from_offer
        package, per, unit = package_from_offer(["Bananen", "1,29 €", "je kg"], Decimal("1.29"))
        self.assertEqual((package["unit"], package["original"], per, unit), ("g", "1 kg", Decimal("1.29"), "kg"))
        package, _, unit = package_from_offer(["Salatgurke", "0,49 €", "je Stück"], Decimal("0.49"))
        self.assertEqual((package["unit"], unit), ("each", "Stück"))
        row = parsed("Bananen", 1.29, ["Bananen", "1,29 €", "je kg"], query="Bananen")
        records = offer_records([row], "lidl", "Lidl", {}, [])
        self.assertEqual([r.get("type") for r in records], ["bananas_1kg"])


class NearFamilyTests(unittest.TestCase):
    def test_one_generic_word_apart_is_the_same_product(self) -> None:
        # Koordination 14.12.2026: „Ristorante Salame“ (kaufDA) = „Ristorante Pizza Salame“ (Barcode-Artikel).
        offer = family_key("Ristorante Salame", "Dr. Oetker")
        self.assertTrue(near_family(offer, family_key("Ristorante Pizza Salame", "Dr. Oetker")))
        self.assertFalse(near_family(offer, family_key("Ristorante Pizza Salame Mozzarella Pesto", "Dr. Oetker")))
        self.assertFalse(near_family(offer, family_key("Ristorante Pizza Salame", "Wagner")))
        self.assertTrue(near_family(family_key("Gouda jung", "Milbona"), family_key("Gouda jung Käse", "Milbona")))


if __name__ == "__main__":
    unittest.main()
