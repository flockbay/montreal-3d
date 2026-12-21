import os
import unittest

import cv2 as cv

from neighbourhood import kit, kit_piers, kit_storefront
from neighbourhood.block_architect import cells
from neighbourhood.kit_storefront_test import pair


def working(w):
    views = pair()
    for view in views:
        dx, dy = view["shift"]
        for x in [394, 512, 886, 1004]:
            cv.rectangle(
                view["image"],
                (x + dx - w // 2, 842 + dy),
                (x + dx + w // 2, 1190 + dy),
                (175,) * 3,
                -1,
            )
    return views


class PierTest(unittest.TestCase):
    def test_masonry_piers_split_two_glass_bays_into_six_openings(self):
        plan = kit_storefront.draw(10, pair(), 2, 9.3)
        views = working(28)
        value = kit_piers.measure(plan, views)
        self.assertAlmostEqual(value["width"], 28, delta=5)
        after = kit_piers.apply(plan, value)
        self.assertEqual(len(after["openings"]), 8)
        self.assertEqual(len(plan["openings"]), 4)
        self.assertTrue(list(cells(after)))
        self.assertEqual(len(kit.construct(after, 10, {})["panels"]), 8)

    def test_a_thin_glazing_bar_is_not_a_pier(self):
        plan = kit_storefront.draw(10, pair(), 2, 9.3)
        self.assertIsNone(kit_piers.measure(plan, working(6)))
        self.assertIsNone(kit_piers.measure(plan, [working(28)[0], working(6)[1]]))

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "Local images required")
    def test_two_commercial_layouts(self):
        from neighbourhood import kit_district, kit_storefront_trial

        rows, _, results = kit_storefront_trial.replay()
        for k, n in [("front-142", 0), ("front-144", 4)]:
            views = kit_district.working(k, rows[k])
            part = kit_piers.measure(results[k]["plan"], views)
            self.assertEqual(len(part["centers"]) if part else 0, n)

    def test_material_comes_from_illuminated_unclipped_wall(self):
        plan = kit_storefront.draw(10, pair(), 2, 9.3)
        source = working(28)
        source[0]["image"] = source[0]["image"] // 2
        colors = kit_piers.palette(plan, source)
        self.assertEqual(colors["brick"], "#8c553c")
        self.assertEqual(colors["stone"], "#aca69e")
        source[1]["image"][:] = 255
        self.assertEqual(kit_piers.palette(plan, source)["brick"], "#462a1e")

    def test_replay_does_not_change_frozen_shops(self):
        from neighbourhood import kit_piers_trial

        _, source, results = kit_piers_trial.replay()
        self.assertEqual(set(results), set(source))
        self.assertFalse(results["front-142"]["piers"])
        self.assertFalse(results["front-142"]["wing"])
        self.assertEqual(results["front-144"]["piers"]["support"], 7)
        self.assertTrue(results["front-144"]["wing"])

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "Local check views required")
    def test_development_comparison_exposes_landing_regression(self):
        from neighbourhood import kit_piers_check

        first, second = kit_piers_check.cards()
        self.assertEqual(first["counts"], [[2, 7, 3], [9, 0, 0]])
        self.assertEqual(second["counts"], [[5, 0, 0], [5, 0, 0]])
        self.assertLess(second["cornerErrors"][0], second["cornerErrors"][1])
        for c in [first, second]:
            self.assertLess(c["toneErrors"][1], c["toneErrors"][0])
