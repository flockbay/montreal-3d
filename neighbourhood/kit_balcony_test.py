import unittest
from copy import deepcopy

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import kit_balcony as kit


class BalconyTest(unittest.TestCase):
    def setUp(self):
        self.plan = {
            "wall": [200, 0, 1000, 840],
            "openings": [["glazed", 500, 99, 580, 312]],
            "decks": [[404, 712, 312, 1.1, "plain"]],
            "details": [[558, 323, 308, 11, 112, 5, "#d0ddcc"]],
            "iron": "#292929",
            "brick": "#815535",
            "trim": "#ddddee",
            "stone": "#bbbbbb",
            "cap": "#525252",
            "posts": False,
        }
        self.views = []
        for x in (3.5, 10):
            pose, shift = [x, 2.4, 13], [2, 0]
            image = np.full((1360, 1200, 3), 80, np.uint8)

            def point(x, y, pose=pose, shift=shift):
                u, v = arch.project(x, y, 1.64, pose, shift)
                return round(u), round(v + 400)

            cv.rectangle(image, point(406, 312), point(700, 330), (210, 210, 210), -1)
            cv.line(image, point(406, 212), point(700, 212), (230, 230, 230), 4)
            for post in np.linspace(406, 700, 23):
                cv.line(image, point(post, 212), point(post, 312), (230, 230, 230), 2)
            self.views.append(
                {"image": image, "pose": pose, "shift": shift, "registered": True}
            )

    def test_recovers_dimensions_and_moves_attached_trim(self):
        saved = deepcopy(self.plan)
        result = kit.fit(self.plan, 8, self.views)
        self.assertIsNotNone(result)
        self.assertEqual(self.plan, saved)
        kit.apply(self.plan, 8, result)
        l, r, y, z, style = self.plan["decks"][0]
        self.assertEqual(style, "plain")
        self.assertAlmostEqual(z, 1.64, delta=0.09)
        self.assertAlmostEqual(l, 406, delta=9)
        self.assertAlmostEqual(r, 700, delta=9)
        self.assertAlmostEqual(y, 312, delta=5)
        self.assertAlmostEqual(self.plan["details"][0][4], z * 100 + 2, delta=1)
        model = arch.construct(self.plan, 8)
        self.assertTrue(model["rods"])
        marks = kit.landmarks(self.plan, 8, result)
        self.assertEqual(len(marks), 2)
        self.assertAlmostEqual(marks[0][0][2], 1.1)
        self.assertAlmostEqual(marks[1][1][2], z)
        self.assertEqual(len(result["bounds"]), 6)
        self.assertLessEqual(result["confidence"], 1)
        self.assertGreater(result["confidence"], 0)

    def test_rejects_missing_evidence(self):
        self.assertIsNone(kit.fit(self.plan, 8, self.views[:1]))
        self.assertIsNone(kit.fit(self.plan, 8, self.views[:1] * 2))
        self.views[1]["registered"] = False
        self.assertIsNone(kit.fit(self.plan, 8, self.views))
        self.views[1]["registered"] = True
        self.views[1]["image"][:] = 0
        self.assertIsNone(kit.fit(self.plan, 8, self.views))

    def test_leaves_access_stairs_and_canopies_alone(self):
        for style in ("access", "low", "canopy", "roof", "awning"):
            self.plan["decks"][0][-1] = style
            self.assertIsNone(kit.fit(self.plan, 8, self.views))

    def test_flat_wall_no_door(self):
        self.plan["openings"] = []
        self.assertIsNone(kit.fit(self.plan, 8, self.views))

    def test_posts_reaching_from_below_must_intersect_slab(self):
        self.plan["details"].append([450, 450, 8, 284, 190, 8, "#aaaabb"])
        self.assertIsNone(kit.fit(self.plan, 8, self.views))

    def test_rail_height_is_local_to_deck(self):
        fit = kit.fit(self.plan, 8, self.views)
        kit.apply(self.plan, 8, fit)
        model = arch.construct(self.plan, 8)
        kit.decorate(model, self.plan, 8, fit)
        m = fit["decks"][0]
        self.assertAlmostEqual(
            max(p[1] for r in model["rods"] for p in r[:2]),
            (860 - m["after"][2] + m["height"]) / 100,
        )
