import unittest

try:
    import numpy as np
    from PIL import Image, ImageDraw

    import label_overlay as lo
except ImportError:  # nur lokal: die Bildwerkzeuge (scipy, scikit-image) fehlen im Preis-Job
    raise unittest.SkipTest("label_overlay braucht numpy, scipy und scikit-image")


def green_quad(quad, size=(400, 400)):
    image = Image.new("RGB", size, (235, 235, 235))
    ImageDraw.Draw(image).polygon(quad, fill=(0, 177, 64))
    return image


class LabelOverlayTest(unittest.TestCase):
    def test_corners_follow_the_green_panel(self):
        quad = [(60, 110), (330, 70), (350, 260), (80, 300)]
        mask, _ = lo.green_panel(np.asarray(green_quad(quad)).astype(float))
        corners = lo.corners_and_edges(mask)[0]
        for found, expected in zip(corners, quad):
            self.assertLess(np.hypot(*(found - np.array(expected))), 6)  # Ecken leicht gerundet

    def test_overlay_replaces_all_green(self):
        image = green_quad([(60, 110), (330, 70), (350, 260), (80, 300)])
        result, issues = lo.overlay(image, lo.LABELS["milk_35"], None)
        self.assertEqual(issues, [])
        result = np.asarray(result).astype(int)
        r, g, b = result[..., 0], result[..., 1], result[..., 2]
        self.assertEqual(int(((g - np.maximum(r, b)) > 35).sum()), 0)

    def test_every_label_fits_without_overlap(self):
        for key, spec in lo.LABELS.items():
            art = lo.design(spec, 280, 150)
            self.assertEqual(art.size, (560, 300), key)

    def test_frame_centres_with_margin(self):
        image = Image.new("RGB", (400, 400), "white")
        ImageDraw.Draw(image).rectangle((0, 300, 399, 399), fill="#884422")  # Ware unten, bis an den Rand
        framed = np.asarray(lo.frame(image, 400)).astype(int)
        ys, xs = np.nonzero((255 - framed).max(axis=2) > 10)
        self.assertAlmostEqual((xs.max() - xs.min() + 1) / 400, 0.88, delta=0.01)
        self.assertAlmostEqual((ys.min() + ys.max()) / 2, 199.5, delta=2)

    def test_missing_panel_is_an_error(self):
        with self.assertRaises(ValueError):
            lo.green_panel(np.full((50, 50, 3), 240.0))

    def test_loose_card_beside_the_pack_is_found(self):
        mask = np.zeros((200, 200), bool)
        mask[60:140, 30:90] = True
        card = mask.astype(float)  # nur das Kärtchen selbst ist „Produkt“
        pack = np.zeros((200, 200))
        pack[20:180, 20:100] = 1.0  # Fläche sitzt auf einer Packung
        self.assertTrue(lo.outside_pack(mask, card))
        self.assertFalse(lo.outside_pack(mask, pack))


if __name__ == "__main__":
    unittest.main()
