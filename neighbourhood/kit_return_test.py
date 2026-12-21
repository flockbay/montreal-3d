import os
import unittest

import cv2 as cv
import numpy as np

from neighbourhood import kit_return
from neighbourhood.block_architect import project


def example(depth=-0.42):
    plan = {
        "wall": [60, -200, 1170, 860],
        "openings": [
            ["sash", 200, 20, 284, 210],
            ["wide", 365, 20, 600, 210],
            ["wide", 250, 420, 570, 795],
        ],
        "details": [],
        "brick": "#bb7542",
        "stone": "#b5afa5",
    }
    views = []
    for i, pose in enumerate([[25, 2.4, 12], [13, 2.4, 14]]):
        im = np.full((1360, 1600, 3), 135, np.uint8)
        shift = [200, 0]
        for x, top, bottom, z in [
            (0, 210, 1200, depth),
            (60, 420, 610, depth),
            (196, 840, 1200, 0),
        ]:
            u, y = project(x, np.array([top, bottom]) - 400, z, pose, shift)
            cv.line(
                im,
                (round(u), round(y[0] + 400)),
                (round(u), round(y[1] + 400)),
                (30,) * 3,
                6,
            )
        views.append(
            {
                "id": str(i),
                "registered": True,
                "image": im,
                "shift": shift,
                "pose": pose,
            }
        )
    return plan, views


class ReturnTest(unittest.TestCase):
    def test_recover_offset_from_seam_and_jamb(self):
        fit = kit_return.measure(*example())
        self.assertAlmostEqual(fit["depth"], 0.42, delta=0.07)
        self.assertAlmostEqual(fit["jamb"], 60, delta=11)
        self.assertAlmostEqual(fit["seam"], 0, delta=11)
        self.assertAlmostEqual(fit["corner"], 196, delta=10)

    def test_parallel_or_flat_evidence_is_insufficient(self):
        self.assertIsNone(kit_return.measure(*example(0)))
        plan, views = example()
        self.assertIsNone(kit_return.measure(plan, [views[0], views[0]]))
        views[1]["image"][:] = 0
        self.assertIsNone(kit_return.measure(plan, views))

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "Local photographs required")
    def test_left_wing_is_behind_the_shop(self):
        from neighbourhood import kit_crop, kit_storefront_trial

        rows, _, fits = kit_storefront_trial.replay()
        for k in ["front-142", "front-144"]:
            fit = kit_return.measure(fits[k]["plan"], kit_crop.expand(rows[k]))
            if k == "front-142":
                self.assertIsNone(fit)
            else:
                self.assertTrue(0.18 < fit["depth"] < 0.9)
                self.assertLess(fit["jamb"], fit["corner"] - 80)

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "Local photos required")
    def test_wing_surface_and_window_share_a_depth(self):
        from neighbourhood import kit, kit_crop, kit_storefront_trial
        from neighbourhood.kit_trial import match

        rows, _, fits = kit_storefront_trial.replay()
        k = "front-144"
        width = rows[k]["width"]
        plan = fits[k]["plan"]
        before = kit.signature(plan)
        part = kit_return.measure(plan, kit_crop.expand(rows[k]))
        model = kit_return.build(plan, width, part)
        self.assertEqual(before, kit.signature(plan))
        self.assertTrue(
            all(cell[0] >= (part["corner"] - 200) / 100 for cell in model["wallCells"])
        )
        x = width / 2 - (part["jamb"] + 38 - 200) / 100
        self.assertTrue(
            any(
                abs(b[0] - x) < 0.05 and abs(b[2] + part["depth"]) < 0.05
                for b in model["boxes"]
            )
        )
        view = {"pose": [2, 2.4, 11], "shift": [0, 0]}
        near = kit_return.project(plan, part, view)
        other = kit_return.project(plan, part, {"pose": [19, 2.4, 11], "shift": [0, 0]})
        self.assertEqual(near[1:], other[1:])
        self.assertGreater(other[0][1] - near[0][1], 45)
        self.assertEqual(match(near, near)["window"]["missed"], 0)
