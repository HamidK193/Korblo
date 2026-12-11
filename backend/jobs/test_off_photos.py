"""Geprüfte Open-Food-Facts-Fotos (off_photos.py): ein anderes Foto desselben Produkts darf das
abgeschnittene Vorderseitenfoto ersetzen, solange es bei Open Food Facts noch da ist."""
import unittest

from off_photos import chosen_image, product_folder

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


if __name__ == "__main__":
    unittest.main()
