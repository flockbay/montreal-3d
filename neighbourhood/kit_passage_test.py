import unittest

import numpy as np

from neighbourhood import kit_passage


def images(depth=1.6):
    views = []
    for i, a in enumerate([-3, -1, 7]):
        image = np.full((1360, 900, 3), 106, np.uint8)
        image[800:1200, 310:460] = 14
        for x in range(310, 460):
            camera = a * 100 + 200
            edge = 310 if camera > 460 else 460
            level = 620 + 180 * max(9 / (9 + depth), (x - camera) / (edge - camera))
            image[round(400 + level) : 1200, x] = 95
        views.append(
            {
                "id": str(i),
                "pose": [a, 2.4, 9],
                "shift": [0, 0],
                "registered": True,
                "image": image,
            }
        )
    return views


class PassageTests(unittest.TestCase):
    def test_find_back_edge_of_floor_from_two_returns(self):
        o = ["solid", 310, 400, 460, 780]
        part = kit_passage.fit(o, images())
        self.assertAlmostEqual(part["depth"], 1.6, delta=0.1)
        self.assertAlmostEqual(part["grade"], 800, delta=3)
        plan = {
            "openings": [o],
            "wall": [200, -100, 950, 860],
            "brick": "#643e38",
            "stone": "#756654",
            "iron": "#191818",
            "trim": "#434339",
        }
        model = kit_passage.build(plan, 7.5, part)
        self.assertFalse(any(b[4] > 3 and b[2] > -0.1 for b in model["boxes"]))
        self.assertTrue(any(b[4] > 1.8 and b[2] < -1.4 for b in model["boxes"]))
        self.assertEqual(plan["wall"][3], 860)

    def test_decline_ordinary_doors_and_flat_silhouettes(self):
        o = ["solid", 310, 400, 460, 780]
        self.assertIsNone(kit_passage.fit(["solid", 310, 550, 460, 780], images()))
        self.assertIsNone(kit_passage.fit(o, images(0)))
        self.assertIsNone(kit_passage.fit(o, images()[:1]))

    def test_occluded_oblique_view_cannot_vote_for_shallow_floor(self):
        vs = images()
        oblique = images(0.6)[1] | {"id": "far", "pose": [-14, 2.4, 9]}
        self.assertIsNone(
            kit_passage.profile(
                ["solid", 310, 400, 460, 780],
                oblique,
                np.arange(765, 841)[:, None, None],
                np.arange(0, 3.01, 0.025)[None, :, None],
            )
        )
        self.assertAlmostEqual(
            kit_passage.fit(["solid", 310, 400, 460, 780], vs + [oblique])["depth"],
            1.6,
            delta=0.1,
        )
