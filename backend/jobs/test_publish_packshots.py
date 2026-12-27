"""Bild-Verknüpfungen (publish_packshots.py): ein KI-Bild einer anderen GTIN nur bei passender Packung."""
import unittest
from unittest.mock import Mock, call, patch

from publish_packshots import (alternative_photos, basic_article, brand_goods, brand_key, brand_words, checked_packs,
                               import_approved_photos, keyed_row, publish_keyed,
                               link_target, main, mirror_changes, mirror_paths, off_package, off_photo_changes, same_pack,
                               valid_link_target)


def pack(total, unit="ml"):
    return {"total": str(total), "unit": unit, "count": 1, "amount": str(total)}


class PublishSearchIndexTests(unittest.TestCase):
    def test_refreshes_image_flags_after_syncing_links(self):
        calls = Mock()
        calls.sync_links.return_value = "Bildzuordnungen geprüft"
        calls.post.return_value.json.return_value = 2
        with (patch.dict("publish_packshots.os.environ", {"SUPABASE_URL": "https://test/",
                                                          "SUPABASE_SERVICE_ROLE_KEY": "key"}),
              patch("publish_packshots.APPROVED") as approved,
              patch("publish_packshots.requests.get") as get,
              patch("publish_packshots.publish_neutral", return_value=({"eigen_a"}, 0)),
              patch("publish_packshots.publish_basics", return_value=(set(), 0)),
              patch("publish_packshots.sync_off_photos", return_value=("Fotos geprüft", {"4056489030829"})),
              patch("publish_packshots.mirror_off_photos", return_value="Fotos kopiert"),
              patch("publish_packshots.sync_links", calls.sync_links),
              patch("publish_packshots.requests.post", calls.post)):
            approved.read_text.return_value = '{"approved": {}}'
            get.return_value.json.return_value = []
            main()

        self.assertEqual(calls.mock_calls, [
            call.sync_links("https://test", "key", set(), {"eigen_a"}, {"4056489030829"}),
            call.post("https://test/rest/v1/rpc/catalog_search_refresh_images", json={},
                      headers={"apikey": "key", "Authorization": "Bearer key"}, timeout=60),
            call.post().raise_for_status(),
            call.post().json(),
        ])


class PublishKeyedTests(unittest.TestCase):
    def test_studio_replacement_preserves_old_files(self):
        url = "https://test/storage/v1/object/public/packshots/ki/neutral-eigen_a-rold"
        old = {"key": "eigen_a", "image_url": url + ".jpg", "thumb_url": url + "-400.jpg"}
        with (patch("publish_packshots.requests.get") as get, patch("publish_packshots.requests.post") as post,
              patch("publish_packshots.requests.delete") as delete, patch("publish_packshots.upload") as upload,
              patch("publish_packshots.download_run") as download):
            get.return_value.json.side_effect = [[old], []]
            download.return_value.rglob.return_value = iter(["eigen_a-ki.jpg"])
            publish_keyed("https://test", "key", None, approved={"eigen_a": {"run": "new"}},
                          table="neutral_packshots", column="key", prefix="neutral", label="Test")
            upload.assert_called_once()
            self.assertTrue(post.call_args.kwargs["json"][0]["image_url"].endswith("-rnew.jpg"))
            delete.assert_not_called()

    def test_existing_images_after_first_page_are_not_uploaded_again(self):
        approved = {f"x{i:04}": {"run": "studio-test"} for i in range(1098)}
        rows = [{"key": name, "image_url": f"https://test/storage/v1/object/public/packshots/ki/neutral-{name}-rstudio-test.jpg",
                 "thumb_url": ""} for name in approved]
        with (patch("publish_packshots.requests.get") as get, patch("publish_packshots.requests.post"),
              patch("publish_packshots.requests.delete") as delete, patch("publish_packshots.download_run") as download):
            get.return_value.json.side_effect = [rows[:1000], rows[1000:], []]
            publish_keyed("https://test", "key", None, approved=approved, table="neutral_packshots",
                          column="key", prefix="neutral", label="Test")
            self.assertEqual([call.kwargs["params"]["offset"] for call in get.call_args_list], [0, 1000, 1098])
            download.assert_not_called()
            delete.assert_not_called()


class SamePackTests(unittest.TestCase):
    def test_other_bottle_sizes_do_not_share_an_image(self) -> None:
        # Fall vom 10.12.2026: 2-l- und 12-l-Angebote zeigten die 0,33-l-Flasche.
        self.assertFalse(same_pack(pack(2000), pack(330)))
        self.assertFalse(same_pack(pack(12000), pack(330)))
        self.assertFalse(same_pack(pack(1500), pack(1250)))

    def test_same_size_and_close_variety_weights_share_an_image(self) -> None:
        self.assertTrue(same_pack(pack(100, "g"), pack(100, "g")))
        self.assertTrue(same_pack(pack(540, "g"), pack(487, "g")))  # andere Pizza-Sorte derselben Reihe

    def test_liquids_in_grams_or_millilitres_match(self) -> None:
        self.assertTrue(same_pack(pack(500, "ml"), pack(570, "g")))  # Heinz Curry-Ketchup
        self.assertTrue(same_pack(pack(250, "g"), pack(250, "ml")))
        self.assertFalse(same_pack(pack(10000, "ml"), pack(500, "g")))

    def test_missing_or_different_units_never_match(self) -> None:
        self.assertFalse(same_pack(pack(10, "each"), pack(10, "g")))
        self.assertFalse(same_pack(None, pack(500, "g")))
        self.assertFalse(same_pack(pack(500, "g"), {"unit": "g"}))


class BasicArticleTests(unittest.TestCase):
    """Neutrale Bilder nur für Basics ganz ohne Marke; auch Handelsmarken sind Marken (Betreiberentscheidung
    11.12.2026 mittags, nach „Freeway Cola“ mit neutraler Dose)."""

    def test_articles_without_any_brand_get_the_neutral_image(self) -> None:
        brands = brand_words()
        self.assertTrue(basic_article(None, "unknown", "Speisekartoffeln", brands))
        self.assertTrue(basic_article("", "unknown", None, brands))
        for name in ("Erdbeeren", "Bio Lachsfilet", "Kindermilch", "Zitronen", "Pink Lady Tafeläpfel"):
            self.assertTrue(basic_article(None, "unknown", name, brands), name)

    def test_store_brands_are_brands_too(self) -> None:
        brands = brand_words()
        for brand in ("Milbona", "ja!", "K-Classic", "Gut & Günstig", "Rewe Beste Wahl", "Gutes Land", "dmBio",
                      "Freeway"):
            self.assertFalse(basic_article(brand, "unknown", "x", brands), brand)
            self.assertFalse(basic_article(brand, "manufacturer", "x", brands), brand)
        self.assertFalse(basic_article(None, "private_label", "Butter", brands))

    def test_manufacturer_brands_never_get_a_neutral_image(self) -> None:
        for brand in ("Dr. Oetker", "Haribo", "Zott", "Coca-Cola", "Landliebe"):
            self.assertFalse(basic_article(brand, "unknown", "x", brand_words()), brand)

    def test_a_brand_in_the_name_counts_as_brand(self) -> None:
        brands = brand_words()
        for name in ("Pepsi", "Monster Energy Absolutely Zero", "Nutella", "Golden Toast Toastbrot", "Freeway Cola",
                     "Feine Welt Salame Milano", "Beste Ernte Grüne Jalapeños", "Bio Bio Cherry Tomaten",
                     "Sweet Corner Mega Bärchen", "Müllermilch", "Milbona Butter"):
            self.assertFalse(basic_article(None, "unknown", name, brands), name)

    def test_brand_spelling_does_not_matter(self) -> None:
        self.assertEqual(brand_key("Gut & Günstig"), brand_key("gut&günstig"))
        self.assertFalse(basic_article(None, "unknown", "REWE BESTE WAHL Butter", brand_words()))


class BrandGoodsTests(unittest.TestCase):
    """Markenware ist kein Basic (Betreiberentscheidung 11.12.2026): auch ohne Marke kein neutrales Bild."""

    def test_brand_goods_get_no_neutral_image(self) -> None:
        for category, subcategory, name in [
            ("Süßes & Snacks", "Schokolade & Riegel", "Vollmilchschokolade"),
            ("Süßes & Snacks", "Bonbons & Fruchtgummi", "Gummibärchen"),
            ("Süßes & Snacks", "Kekse & Waffeln", "Butterkekse"),
            ("Süßes & Snacks", "Chips, Nüsse & Trockenobst", "Paprika-Chips"),
            ("Tiefkühl", "Eis", "Vanilleeis"),
            ("Frühstück", "Kaffee", "Gemahlener Kaffee"),
            ("Frühstück", "Tee & Kakao", "Trinkkakao-Pulver"),
            ("Kochen & Backen", "Backzutaten", "Backkakao"),
            ("Getränke", "Bier", "Bier-Kasten 20 × 0,5 l"),
            ("Getränke", "Limonade & Softdrinks", "Cola, Dose 0,33 l"),
            ("Getränke", "Spirituosen", "Rum-Cola, Dose 0,33 l"),
        ]:
            self.assertTrue(brand_goods(category, subcategory, name), name)

    def test_basics_keep_their_neutral_image(self) -> None:
        for category, subcategory, name in [
            ("Süßes & Snacks", "Chips, Nüsse & Trockenobst", "Studentenfutter"),
            ("Süßes & Snacks", "Chips, Nüsse & Trockenobst", "Apfelchips"),
            ("Frühstück", "Tee & Kakao", "Pfefferminztee"),
            ("Kochen & Backen", "Backzutaten", "Weizenmehl"),
            ("Getränke", "Saft & Schorle", "Apfelsaft"),
            ("Obst & Gemüse", "Obst", "Erdbeeren"),
            ("Milch, Molkerei & Eier", "Sahne & Schmand", "Kaffeesahne im Becher"),
            (None, None, None),
        ]:
            self.assertFalse(brand_goods(category, subcategory, name), name)


class OffPhotoTests(unittest.TestCase):
    """Echte Open-Food-Facts-Fotos gelten nur, solange genau das geprüfte Foto geliefert wird."""

    def test_reviewed_photo_is_approved_and_others_are_withdrawn(self) -> None:
        rows = {
            "1": {"image_url": "https://x/a.jpg", "image_reviewed": False},  # neu geprüft
            "2": {"image_url": "https://x/b2.jpg", "image_reviewed": True},  # OFF hat ein neues Foto
            "3": {"image_url": "https://x/c.jpg", "image_reviewed": True},   # nicht mehr in der Liste
            "4": {"image_url": "https://x/d.jpg", "image_reviewed": True},   # bleibt
            "5": {"image_url": None, "image_reviewed": False},
        }
        approved = {"1": "https://x/a.jpg", "2": "https://x/b.jpg", "4": "https://x/d.jpg", "5": "https://x/e.jpg"}
        self.assertEqual(off_photo_changes(rows, approved), (["1"], ["2", "3"]))

    def test_import_only_when_off_still_delivers_the_approved_photo(self):
        matching, changed = "3274080005003", "4006381333931"
        image = "https://images.openfoodfacts.org/images/products/327/408/000/5003/front_fr.1.400.jpg"
        stale = "https://images.openfoodfacts.org/images/products/400/638/133/3931/front_de.1.400.jpg"
        products = [
            {"code": matching, "product_name": "", "quantity": "1 l", "image_front_url": image},
            {"code": changed, "product_name": "Anderes Foto", "image_front_url": stale.replace(".1.", ".2.")},
        ]
        with (patch("publish_packshots.fetch_product", side_effect=products),
              patch("publish_packshots.time.sleep"),
              patch("publish_packshots.requests.post") as post):
            imported = import_approved_photos("https://database.example", "key", {
                matching: {"image_url": image, "name": "Mineralwasser"},
                changed: {"image_url": stale},
            })
        self.assertEqual(list(imported), [matching])
        self.assertTrue(imported[matching]["image_reviewed"])
        self.assertEqual(imported[matching]["name"], "Mineralwasser")
        self.assertEqual(post.call_args.kwargs["json"], [imported[matching]])
        self.assertIn("ignore-duplicates", post.call_args.kwargs["headers"]["Prefer"])


class LinkTargetTests(unittest.TestCase):
    """Ein Angebot ohne Barcode zeigt das KI-Bild der verknüpften GTIN, sonst ihr geprüftes echtes Foto."""

    def test_ai_image_wins_over_the_photo(self) -> None:
        self.assertEqual(link_target("1", {"1"}, {"1"}), {"gtin": "1", "photo_gtin": None})

    def test_reviewed_photo_when_no_ai_image(self) -> None:
        self.assertEqual(link_target("2", {"1"}, {"2"}), {"gtin": None, "photo_gtin": "2"})

    def test_nothing_without_ai_image_or_reviewed_photo(self) -> None:
        self.assertIsNone(link_target("3", {"1"}, {"2"}))


class KeyedRowTests(unittest.TestCase):
    PATHS = {"full": "ki/neutral-x-rpc-a.jpg", "thumb": "ki/neutral-x-rpc-a-400.jpg"}

    def test_loose_only_when_set_true(self):
        row = keyed_row("key", "bananas_1kg", {"run": "pc-a", "loose": True}, "https://h/", self.PATHS)
        self.assertIs(row["loose"], True)
        self.assertEqual(row["image_url"], "https://h/ki/neutral-x-rpc-a.jpg")
        self.assertIs(keyed_row("key", "x", {"run": "pc-a"}, "https://h/", self.PATHS)["loose"], False)
        self.assertIs(keyed_row("key", "x", {"run": "pc-a", "loose": "ja"}, "https://h/", self.PATHS)["loose"], False)

    def test_extra_fields_are_copied(self):
        row = keyed_row("key", "k", {"run": "pc-a", "source_gtin": "123"}, "https://h/", self.PATHS, ("source_gtin",))
        self.assertEqual(row["source_gtin"], "123")


class CheckedPackTests(unittest.TestCase):
    def test_pack_read_on_the_photo_counts_for_off_targets(self):
        # Carpaccio Deluxe: Open Food Facts nennt nur „1pcs“, auf dem Foto steht 120 g.
        links = {"a": {"gtin": "4056489835189", "reason": "gleiches_produkt", "packung_geprueft": "120 g"},
                 "b": {"gtin": "7613035161399", "reason": "gleiches_produkt"}}
        packs = checked_packs(links, {"4056489835189", "7613035161399"})
        self.assertEqual(set(packs), {"4056489835189"})
        self.assertTrue(same_pack(pack(120, "g"), packs["4056489835189"]))

    def test_only_for_the_given_targets(self):
        links = {"a": {"gtin": "123", "reason": "sorte", "packung_geprueft": "1,2 l"}}
        self.assertEqual(checked_packs(links, set()), {})
        self.assertEqual(float(checked_packs(links, {"123"})["123"]["total"]), 1200)


class OffPackageTests(unittest.TestCase):
    def test_extras_after_comma_or_bracket_are_ignored(self):
        self.assertEqual(off_package("112g, 16 Stück")["total"], "112")
        self.assertEqual(off_package("111g (16 x 6,93g)")["total"], "111")
        self.assertEqual(float(off_package("1,5 l")["total"]), 1500)

    def test_decimal_comma_and_second_unit_are_kept_apart(self):
        # Korn & Schoko (4047247305549) und Ben & Jerry's Cookie (8711327626386) bei Open Food Facts.
        self.assertEqual(float(off_package("166,5 g (9 x 18,5 g)")["total"]), 166.5)
        self.assertEqual(float(off_package("465 ml/415 g")["total"]), 465)
        self.assertEqual(float(off_package("500 g / 2 Stück")["total"]), 500)

    def test_centilitres_become_millilitres(self):
        # Freeway Cola (20514914) steht bei Open Food Facts mit „33 cl“.
        self.assertEqual(float(off_package("33 cl")["total"]), 330)
        self.assertEqual(float(off_package("75cl")["total"]), 750)
        self.assertEqual(float(off_package("6 x 33 cl")["total"]), 1980)
        self.assertEqual(float(off_package("1,5 cl")["total"]), 15)

    def test_unclear_quantity_gives_no_package(self):
        self.assertIsNone(off_package("ca. 200 g"))
        self.assertIsNone(off_package(None))


class AlternativePhotoTests(unittest.TestCase):
    HOST = "https://images.openfoodfacts.org/images/products/400/123/456/7890/"
    FRONT = HOST + "front_de.5.400.jpg"

    def test_other_photo_of_same_product_is_taken_over(self):
        rows = {"4001234567890": {"image_url": self.FRONT}}
        self.assertEqual(alternative_photos(rows, {"4001234567890": self.HOST + "3.400.jpg"}), ["4001234567890"])

    def test_already_taken_over_is_skipped(self):
        rows = {"4001234567890": {"image_url": self.HOST + "3.400.jpg", "image_license": "CC BY-SA 3.0",
                                  "image_attribution": "Open Food Facts contributors"}}
        self.assertEqual(alternative_photos(rows, {"4001234567890": self.HOST + "3.400.jpg"}), [])

    def test_product_without_front_photo_gets_license(self):
        rows = {"4001234567890": {"image_url": self.HOST + "3.400.jpg", "image_license": None}}
        self.assertEqual(alternative_photos(rows, {"4001234567890": self.HOST + "3.400.jpg"}), ["4001234567890"])

    def test_product_without_any_photo_takes_it_over(self):
        rows = {"4001234567890": {"image_url": None}}
        self.assertEqual(alternative_photos(rows, {"4001234567890": self.HOST + "3.400.jpg"}), ["4001234567890"])

    def test_old_front_photo_needs_new_review(self):
        rows = {"4001234567890": {"image_url": self.HOST + "front_de.9.400.jpg"}}
        self.assertEqual(alternative_photos(rows, {"4001234567890": self.FRONT}), [])

    def test_photo_of_other_product_is_ignored(self):
        rows = {"4001234567890": {"image_url": self.FRONT}}
        other = "https://images.openfoodfacts.org/images/products/400/999/999/9999/3.400.jpg"
        self.assertEqual(alternative_photos(rows, {"4001234567890": other}), [])


class LinkTargetTests(unittest.TestCase):
    def test_each_reason_names_exactly_its_target(self) -> None:
        self.assertTrue(valid_link_target({"gtin": "4056489030829", "reason": "gleiches_produkt", "fallback": "gouda"}))
        self.assertTrue(valid_link_target({"neutral": "mustard", "reason": "neutral"}))
        self.assertTrue(valid_link_target({"kasten": "kasten_coca_cola_12x1l", "reason": "kasten"}))

    def test_wrong_or_double_targets_are_rejected(self) -> None:
        self.assertFalse(valid_link_target({"gtin": "4056489030829", "reason": "kasten"}))
        self.assertFalse(valid_link_target({"kasten": "kasten_x", "gtin": "4056489030829", "reason": "kasten"}))
        self.assertFalse(valid_link_target({"neutral": "mustard", "reason": "sorte"}))
        self.assertFalse(valid_link_target({"gtin": "abc", "reason": "sorte"}))


class MirrorTests(unittest.TestCase):
    URL = "https://images.openfoodfacts.org/images/products/405/648/903/0829/front_de.12.full.jpg"

    def test_new_or_changed_photos_are_copied_and_dropped_ones_removed(self) -> None:
        rows = {
            "1": {"image_url": self.URL, "image_mirror_source": None},  # neu freigegeben
            "2": {"image_url": self.URL, "image_mirror_source": self.URL},  # schon kopiert
            "3": {"image_url": self.URL, "image_mirror_source": "https://old.invalid/a.jpg"},  # Foto gewechselt
            "4": {"image_url": self.URL, "image_mirror_source": self.URL},  # nicht mehr freigegeben
        }
        self.assertEqual(mirror_changes(rows, {"1", "2", "3"}), (["1", "3"], ["4"]))

    def test_file_names_change_with_the_photo(self) -> None:
        first, second = mirror_paths("4056489030829", self.URL), mirror_paths("4056489030829", self.URL + "?v=2")
        self.assertTrue(first["full"].startswith("off/4056489030829-") and first["thumb"].endswith("-400.jpg"))
        self.assertNotEqual(first["full"], second["full"])


if __name__ == "__main__":
    unittest.main()


class OwnImageTests(unittest.TestCase):
    """Eigene Bilder (16.12.2026): genau ein Artikel je Bild, nie mit source_gtin (sonst Fotoquelle)."""

    def load(self, approved: dict) -> dict:
        import json
        import tempfile
        from pathlib import Path
        from unittest import mock
        import publish_packshots
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "eigene_bilder.json"
            path.write_text(json.dumps({"approved": approved}))
            with mock.patch.object(publish_packshots, "OWN_IMAGES", path):
                return publish_packshots.own_images()

    def test_valid_entry(self) -> None:
        entry = {"run": "pc-kda1", "article_id": "0094d160-1893-57a9-862a-1c61f13c7be7"}
        self.assertEqual(self.load({"eigen_0094d160189357a9862a1c61f13c7be7": entry}),
                         {"eigen_0094d160189357a9862a1c61f13c7be7": entry})

    def test_rejects_missing_article_or_photo_source(self) -> None:
        with self.assertRaises(SystemExit):
            self.load({"eigen_x": {"run": "pc-kda1"}})
        with self.assertRaises(SystemExit):
            self.load({"eigen_x": {"run": "pc-kda1", "article_id": "0094d160-1893-57a9-862a-1c61f13c7be7",
                                   "source_gtin": "4006276023527"}})

    def test_rejects_two_images_for_one_article(self) -> None:
        entry = {"run": "pc-kda1", "article_id": "0094d160-1893-57a9-862a-1c61f13c7be7"}
        with self.assertRaises(SystemExit):
            self.load({"eigen_a": entry, "eigen_b": entry})
