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

    def test_nearby_grades_can_compete_without_changing_first_fit(self):
        for n in [1, 2]:
            views = photos(n)
            result = steps.options(DOOR, views)
            self.assertEqual(result[0], steps.concrete(DOOR, views))
            self.assertGreater(len(result), 1)
            self.assertEqual(len(result), len({r["grade"] for r in result}))

    def test_withhold_when_nearby_grades_disagree_on_rise_count(self):
        def choice(score, n):
            return {"score": score, "slab": {"rises": 2}, "flight": {"rises": n}}

        a, b = choice(1.3, 4), choice(1.29, 5)
        self.assertIsNone(steps.consistent([a, b]))
        self.assertEqual(steps.consistent([choice(1.2, 5), a]), a)

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "Local images required")
    def test_shared_grade_competes_on_both_working_views(self):
        from neighbourhood import kit_district, kit_storefront, kit_storefront_trial

        rows, _ = kit_storefront_trial.cohort()
        row = rows["front-142"]
        raw = kit_storefront.draw(
            row["width"], kit_district.working("front-142", row), 2, row["height"]
        )
        fit = steps.joint(raw, kit_storefront_trial.approach_views(row))
        self.assertEqual(fit["flight"]["rises"], 5)
        self.assertEqual(fit["slab"]["rises"], 2)
        self.assertLessEqual(abs(fit["flight"]["level"] - raw["openings"][-1][-1]), 12)
        self.assertGreater(fit["spread"][1], fit["spread"][0])

    def test_coupled_entrance_gallery_preserves_nonstair_shop(self):
        from neighbourhood import kit_shop_grade

        rows, source, parts, corrected = kit_shop_grade.replay()
        self.assertEqual([k for k, c in corrected.items() if c], ["front-142"])
        self.assertEqual(sum(bool(p) for p in parts.values()), 2)
        self.assertEqual(len(rows), len(source))
        self.assertEqual(corrected["front-142"]["plan"]["entry"][2], 5)
