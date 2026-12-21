import os
import unittest

import cv2 as cv
import numpy as np

from neighbourhood import kit_shop_steps as steps
from neighbourhood.block_architect import project

DOOR = ["side", 280, 490, 440, 782]


def photos(n):
    views = []
    for i, x in enumerate([-3, 17]):
        view = {"id": str(i), "pose": [x, 2.4, 15], "registered": True, "shift": [0, 0]}
        image = np.full((945, 1900, 3), 140, np.uint8)

        def riser(a, b, y, z, view=view, image=image):
            u, v = project(
                np.array([a, b]), np.array([y, y + 18]), z, view["pose"], view["shift"]
            )
            l, r = np.rint(u + 300).astype(int)
            t, g = np.rint(v - 200).astype(int)
            cv.rectangle(image, (l, t), (r, g), (92,) * 3, -1)

        if n == 2:
            riser(280, 440, 792, 0.1)
        riser(255, 465, 792 + (n - 1) * 18, 1.22)
        views.append(view | {"image": image})
    return views


class StepsTest(unittest.TestCase):
    def test_one_or_two_rises_at_a_low_entry(self):
        for n in [1, 2]:
            result = steps.concrete(DOOR, photos(n))
            self.assertEqual(result["rises"], n)
            self.assertAlmostEqual(result["level"], 792, delta=5)
            self.assertAlmostEqual(result["grade"], 792 + n * 18, delta=5)
            self.assertAlmostEqual(result["depth"], 1.22, delta=0.16)
            self.assertAlmostEqual(result["width"], 210, delta=24)

    def test_rejects_shadow_on_one_view_only(self):
        views = photos(2)
        views[1]["image"][:] = 130
        self.assertIsNone(steps.concrete(DOOR, views))
        self.assertIsNone(steps.concrete(DOOR, views[:1]))

    def test_one_landing_edge_does_not_establish_the_ground(self):
        views = photos(1)
        self.assertIsNone(
            steps.approach({"openings": [DOOR], "wall": [200, 0, 1200, 860]}, views)
        )

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "Requires local photographs")
    def test_independent_doors_meet_the_same_grade(self):
        from neighbourhood import kit
        from neighbourhood import kit_storefront_trial as trial

        rows, prior = trial.cohort()
        k = "front-142"
        p = trial.predict(k, rows[k], prior[k])
        self.assertEqual(p["steps"]["slab"]["rises"], 2)
        self.assertGreaterEqual(p["steps"]["flight"]["rises"], 3)
        plan = p["plan"]
        self.assertEqual(plan["decks"][0][2], plan["openings"][-1][4])
        self.assertEqual(p["steps"]["slab"]["grade"], plan["wall"][-1])
        self.assertTrue(kit.construct(plan, rows[k]["width"], {})["treads"])
