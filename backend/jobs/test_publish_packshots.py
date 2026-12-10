"""Bild-Verknüpfungen (publish_packshots.py): ein KI-Bild einer anderen GTIN nur bei passender Packung."""
import unittest

from publish_packshots import same_pack


def pack(total, unit="ml"):
    return {"total": str(total), "unit": unit, "count": 1, "amount": str(total)}


class SamePackTests(unittest.TestCase):
    def test_other_bottle_sizes_do_not_share_an_image(self) -> None:
        # Fall vom 10.12.2026: 2-l- und 12-l-Angebote zeigten die 0,33-l-Flasche.
        self.assertFalse(same_pack(pack(2000), pack(330)))
        self.assertFalse(same_pack(pack(12000), pack(330)))
        self.assertFalse(same_pack(pack(1500), pack(1250)))

    def test_same_size_and_close_variety_weights_share_an_image(self) -> None:
        self.assertTrue(same_pack(pack(100, "g"), pack(100, "g")))
        self.assertTrue(same_pack(pack(540, "g"), pack(487, "g")))  # andere Pizza-Sorte derselben Reihe

    def test_missing_or_different_units_never_match(self) -> None:
        self.assertFalse(same_pack(pack(500, "g"), pack(500, "ml")))
        self.assertFalse(same_pack(None, pack(500, "g")))
        self.assertFalse(same_pack(pack(500, "g"), {"unit": "g"}))


if __name__ == "__main__":
    unittest.main()
