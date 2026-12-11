"""Geprüfte Open-Food-Facts-Fotos (off_photos.py): ein anderes Foto desselben Produkts darf das
abgeschnittene Vorderseitenfoto ersetzen, solange es bei Open Food Facts noch da ist."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import off_photos
from off_photos import chosen_image, linked_gtins, product_folder

HOST = "https://images.openfoodfacts.org/images/products/"
FRONT = HOST + "400/085/600/3688/front_de.12.400.jpg"
OTHER = HOST + "400/085/600/3688/7.400.jpg"


class ChosenImageTests(unittest.TestCase):
    def test_folder_is_padded_to_thirteen_digits(self) -> None:
        self.assertEqual(product_folder("20139407"), "000/002/013/9407")
        self.assertEqual(product_folder("4000856003688"), "400/085/600/3688")

    def test_front_photo_without_other_approval(self) -> None:
        self.assertEqual(chosen_image("4000856003688", FRONT, {}), FRONT)
        self.assertEqual(chosen_image("4000856003688", FRONT, {"4000856003688": FRONT}), FRONT)

    def test_approved_other_photo_of_the_same_product_wins(self) -> None:
        approved = {"4000856003688": OTHER}
        self.assertEqual(chosen_image("4000856003688", FRONT, approved), OTHER)
        self.assertEqual(chosen_image("4000856003688", None, approved, {"7": {}, "8": {}}), OTHER)

    def test_deleted_photo_falls_back_to_the_front_photo(self) -> None:
        self.assertEqual(chosen_image("4000856003688", FRONT, {"4000856003688": OTHER}, {"8": {}}), FRONT)

    def test_photo_of_another_product_is_never_used(self) -> None:
        foreign = HOST + "400/085/600/9999/7.400.jpg"
        self.assertEqual(chosen_image("4000856003688", FRONT, {"4000856003688": foreign}), FRONT)
        self.assertIsNone(chosen_image("4000856003688", None, {"4000856003688": "http://x/7.400.jpg"}))


class LinkedGtinTests(unittest.TestCase):
    def test_only_gtin_targets_count(self) -> None:
        links = {"links": {"a": {"gtin": "4006581012162", "reason": "gleiches_produkt"},
                           "b": {"neutral": "honey", "reason": "neutral"}, "c": {"gtin": None}}}
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "links.json"
            path.write_text(json.dumps(links), encoding="utf-8")
            with mock.patch.object(off_photos, "PACKSHOT_LINKS", path):
                self.assertEqual(linked_gtins(), {"4006581012162"})


if __name__ == "__main__":
    unittest.main()
