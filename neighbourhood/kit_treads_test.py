import unittest

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import kit, kit_treads


def frames(blank=False):
    views = []
    for i, angle in enumerate([-6, 0, 7, 12]):
        pose = [angle, 2.4, 16]
        img = np.full((1360, 1200, 3), 48, np.uint8)
        if not blank:
            for j in range(20):
                x, y = arch.project(
                    np.array([335, 435]), 439 + 18 * j, 1.04 + 0.19 * j, pose, [0, 0]
                )
                cv.line(
                    img,
                    (round(x[0]), round(y + 400)),
                    (round(x[1]), round(y + 400)),
                    (196, 196, 196),
                    4,
                )
            img[1100:] = 68
        views.append(
            {
                "id": str(i),
                "pose": pose,
                "registered": True,
                "shift": [0, 0],
                "image": img,
            }
        )
    return views


def front():
    return {
        "wall": [200, -400, 962, 799],
        "openings": [["glazed", 341, 190, 429, 443]],
        "flank": 385,
        "access": [336, 434],
        "decks": [[390, 770, 90, 1.3, "plain"], [327, 750, 443, 1.68, "access"]],
        "flight": [20, 98, [[385, 443, 168], [360, 799, 505]]],
        "posts": False,
        "stone": "#927879",
        "brick": "#765a52",
        "trim": "#453723",
        "iron": "#271f12",
    }


class TreadTests(unittest.TestCase):
    def test_recover_top_and_run_without_seeing_bottom(self):
        plan = front()
        fit = kit_treads.fit(plan, frames(), 530)
        self.assertAlmostEqual(fit["start"], 104, delta=12)
        self.assertAlmostEqual(fit["end"], 484, delta=26)
        self.assertEqual(fit["count"], 20)
        self.assertAlmostEqual(fit["level"], 439, delta=5)
        refined = kit_treads.apply(plan, fit)
        self.assertEqual(refined["flight"][2][0][2], fit["start"])
        self.assertEqual(refined["decks"][1][3], 1.68)
        self.assertEqual(refined["openings"][0][4], fit["level"])
        self.assertLess(refined["flight"][2][-1][2], 530)
        self.assertEqual(plan, front())
        kit.construct(refined, 7.62, {})

    def test_no_vote_from_cars_or_the_same_view_repeated(self):
        self.assertIsNone(kit_treads.fit(front(), frames(True), 530))
        self.assertIsNone(kit_treads.fit(front(), [frames()[1]] * 4, 530))

    def test_no_aliasing_a_full_step_below_the_shared_landing(self):
        plan = front()
        level, _, _, n, _ = kit_treads.candidates(plan, 530)
        self.assertTrue((abs(level - 443) * 2 < (799 - level) / n).all())
