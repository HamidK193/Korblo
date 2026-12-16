import unittest
from unittest.mock import MagicMock

import off_products_agent as agent


def response(status: int, payload: dict) -> MagicMock:
    result = MagicMock(status_code=status)
    result.json.return_value = payload
    return result


class SisterSourceTest(unittest.TestCase):
    def setUp(self):
        self.pause, agent.REQUEST_PAUSE_SECONDS = agent.REQUEST_PAUSE_SECONDS, 0

    def tearDown(self):
        agent.REQUEST_PAUSE_SECONDS = self.pause

    def test_beauty_product_comes_from_open_beauty_facts_with_its_credit(self):
        photo = "https://images.openbeautyfacts.org/images/products/408/450/097/9208/front_en.4.400.jpg"
        session = MagicMock()
        session.get.side_effect = [
            response(404, {"status": 0, "status_verbose": "product found with a different product type: beauty"}),
            response(200, {"status": 1, "product": {"code": "4084500979208", "product_name": "Duschgel",
                                                     "image_front_url": photo}}),
        ]
        product = agent.fetch_product(session, "4084500979208")
        self.assertTrue(session.get.call_args.args[0].startswith("https://world.openbeautyfacts.org/"))
        row = agent.product_row("4084500979208", product, "2026-12-16T00:00:00+00:00", {"4084500979208": photo})
        self.assertEqual((row["image_url"], row["image_reviewed"]), (photo, True))
        self.assertEqual(row["image_attribution"], "Open Beauty Facts contributors")
        self.assertEqual(row["source_url"], "https://world.openbeautyfacts.org/product/4084500979208")

    def test_unknown_product_stays_missing(self):
        session = MagicMock()
        session.get.return_value = response(404, {"status": 0, "status_verbose": "product not found"})
        self.assertIsNone(agent.fetch_product(session, "4000000000000"))
        self.assertEqual(session.get.call_count, 1)


if __name__ == "__main__":
    unittest.main()
