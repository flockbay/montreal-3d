import copy
import unittest

import numpy as np

from neighbourhood import kit
from neighbourhood import kit_sidelights as sl


def entrance(pair=False, mask=False):
    views = []
    for i, dx in enumerate((-30, 68)):
        im = np.full((1360, 1280, 3), 80, np.uint8)
        x = 612 + dx
        im[850:1100, x - 84 : x + 84] = 200
        im[854:878, x - 77 : x + 77] = 30
        for u, r in [(-40, 24), (40, 24)] if pair else [(-65, 8), (0, 27), (65, 8)]:
            im[905:1066, x + u - r : x + u + r] = 50
        if mask and i:
            im[:, x - 23 : x + 40] = 180
        views.append(
            {
                "id": str(i),
                "image": im,
                "pose": [-5 + 15 * i, 2.4, 15],
                "shift": [dx, 0],
                "registered": True,
            }
        )
    return views


class SidelightTest(unittest.TestCase):
    def test_recovers_single_leaf_and_two_narrow_side_panes(self):
        for mask in (False, True):
            part = sl.fit(entrance(mask=mask), 600, 700)
            self.assertAlmostEqual(part["center"], 612, delta=6)
            self.assertAlmostEqual(part["glass"], 54, delta=10)
            self.assertAlmostEqual(part["pitch"], 65, delta=6)
            self.assertAlmostEqual(part["pane"], 16, delta=6)

    def test_rejects_paired_leaves_and_missing_views(self):
        self.assertIsNone(sl.fit(entrance(pair=True), 612, 700))
        self.assertIsNone(sl.fit(entrance()[:1], 612, 700))
        views = entrance()
        views[1]["image"][:] = 100
        self.assertIsNone(sl.fit(views, 612, 700))

    def test_assembly_has_one_opening_three_panes_and_a_transom(self):
        plan = {
            "brick": "#875634",
            "wall": [200, -250, 1100, 790],
            "openings": [["double", 522, 450, 678, 700]],
            "door": "#d9d5ce",
            "trim": "#ffffff",
            "stone": "#c7b698",
            "iron": "#767472",
        }
        initial = copy.deepcopy(plan)
        revised = sl.apply(plan, sl.fit(entrance(), 600, 700))
        model = kit.construct(revised, 9, {})
        self.assertEqual(plan, initial)
        self.assertEqual([p["kind"] for p in model["panels"]], ["door"])
        panes = [p for p in model["boxes"] if p[6] == "#383b3b"]
        self.assertEqual(len(panes), 4)
        self.assertEqual(len([p for p in panes if p[3] < 0.25]), 2)

    def test_single_leaf_only_on_a_wide_entrance(self):
        views = entrance()
        plan = {"openings": [["panel", 530, 450, 680, 700]]}
        self.assertIsNone(sl.detect(plan, views, []))
        plan["openings"][0][0] = "double"
        self.assertIsNotNone(sl.detect(plan, views, []))
        plan["openings"].append(["double", 732, 450, 888, 700])
        self.assertIsNone(sl.detect(plan, views, []))

    def test_invalid_geometry_cannot_extend_past_the_door(self):
        plan = {
            "brick": "#875634",
            "wall": [200, -250, 1100, 790],
            "openings": [["sidelights", 522, 450, 678, 700]],
            "door": "#d9d5ce",
            "trim": "#ffffff",
            "stone": "#c7b698",
            "iron": "#767472",
            "sidelights": {"pitch": 104, "pane": 18, "glass": 52},
        }
        with self.assertRaisesRegex(ValueError, "Invalid sidelight dimensions"):
            kit.construct(plan, 9, {})
