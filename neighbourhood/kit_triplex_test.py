import unittest

import numpy as np

from neighbourhood import kit_triplex as triplex


class Triplex(unittest.TestCase):
    def test_repeated_tall_windows_locate_shifted_facade_without_roof(self):
        v, h = (np.zeros((340, 330), np.float32) for _ in range(2))
        for x in (45, 209):
            for y in (38, 121, 204):
                v[y : y + 48, [x - 20, x + 20]] = 1
                h[[y, y + 48], x - 20 : x + 21] = 1
        found = triplex.outer(9.2, v, h)
        self.assertAlmostEqual(found["center"], 508, delta=8)
        self.assertAlmostEqual(found["sash"], 160, delta=8)
        self.assertAlmostEqual(found["flank"], 328, delta=8)
        for y, expected in zip(found["heads"], [-248, 84, 416], strict=True):
            self.assertAlmostEqual(y, expected, delta=8)
        self.assertAlmostEqual(found["height"], 192, delta=8)

    def test_no_pattern_in_a_blank_wall(self):
        e = np.zeros((340, 320), np.float32)
        self.assertIsNone(triplex.outer(9, e, e))

    def test_no_pattern_from_only_one_wing(self):
        v, h = (np.zeros((340, 330), np.float32) for _ in range(2))
        for y in (38, 121, 204):
            v[y : y + 48, [60, 100]] = 1
            h[[y, y + 48], 60:101] = 1
        self.assertIsNone(triplex.outer(9, v, h))


class SharedCorners(unittest.TestCase):
    def test_common_span_and_depth_only_if_edges_agree(self):
        from neighbourhood.kit_posts_test import balconies

        for z in (1.42, 2.02):
            hint = [
                [389, 806, 73, z + 0.06, "plain"],
                [397, 792, 397, z - 0.15, "plain"],
            ]
            decks = triplex.joint(balconies(z), hint)
            for (l, r, h, projection, _), y in zip(decks, [71, 395], strict=True):
                self.assertAlmostEqual(l, 400, delta=16)
                self.assertAlmostEqual(r, 800, delta=16)
                self.assertAlmostEqual(h, y, delta=7)
                self.assertAlmostEqual(projection, z, delta=0.14)
        self.assertFalse(triplex.joint(balconies(missing=True), hint))
        self.assertFalse(
            triplex.joint(balconies(), [hint[0], [278, 800, 390, 2.02, "plain"]])
        )

    def test_repeated_door_jambs_distinguish_pair_from_triple(self):
        g = {"center": 600, "flank": 300, "sash": 128, "heads": [-200, 120, 440]}
        v = np.zeros((340, 330), np.float32)
        for i, level in enumerate(g["heads"]):
            y = (level + 400) // 4
            for x in [[120, 180], [120, 150, 180], []][i]:
                v[y : y + 60, [x - 11, x + 11]] = 1
        self.assertEqual(triplex.portals(g, v), (600, 120))
        v[50:110, [139, 161]] = 1
        self.assertIsNone(triplex.portals(g, v))

    def test_jamb_fit_tolerates_offset_from_window_center_and_still_rejects_centered_top_door(
        self,
    ):
        g = {"center": 600, "flank": 310, "sash": 128, "heads": [-200, 120, 440]}
        v = np.zeros((340, 330), np.float32)
        for i, level in enumerate(g["heads"][:2]):
            y = (level + 400) // 4
            for x in [[129, 189], [129, 159, 189]][i]:
                v[y : y + 60, [x - 11, x + 11]] = 1
        self.assertEqual(triplex.portals(g, v), (636, 120))

    def test_flat_photo_with_no_sill_does_not_invent_door(self):
        blank = np.zeros((340, 320), np.float32)
        self.assertIsNone(triplex.entrance(640, 416, blank, blank))


class StreetViews(unittest.TestCase):
    def test_stair_rank_uses_views_that_see_both_sides_of_the_wall(self):
        views = [
            {"id": i, "pose": [x, 2.4, 15]} for i, x in enumerate((-15, -8, 2, 12, 24))
        ]
        self.assertEqual([v["id"] for v in triplex.frontal(views, 600)], [1, 2, 3])

    def test_narrow_side_panes_in_complementary_views(self):
        from copy import deepcopy

        from neighbourhood.kit_sidelights_test import entrance

        vs = entrance()
        others = deepcopy(vs)
        for i, v in enumerate(others):
            v["id"] = "side" + str(i)
        vs[0]["image"][:] = 80
        self.assertTrue(triplex.sidepanes(vs + others, 600, 700))
        self.assertIsNone(triplex.sidepanes(entrance(pair=True), 600, 700))


class Crest(unittest.TestCase):
    def test_both_traces_must_recover_the_same_stack(self):
        from neighbourhood.kit_posts_test import balconies

        hint = [[358, 829, 71, 1.65, "plain"], [443, 754, 395, 2.0, "plain"]]
        self.assertFalse(triplex.joint(balconies(), hint))
        recovered = triplex.retrace(balconies(), hint)
        self.assertEqual(len(recovered), 2)
        for l, r, _, z, _ in recovered:
            self.assertAlmostEqual(l, 400, delta=14)
            self.assertAlmostEqual(r, 800, delta=14)
            self.assertAlmostEqual(z, 1.94, delta=0.14)
        self.assertFalse(triplex.retrace(balconies(missing=True), hint))
        self.assertFalse(
            triplex.retrace(balconies(), [hint[0], [640, 880, 395, 1.9, "plain"]])
        )

    def test_crest_must_agree_with_flanking_windows_and_portals(self):
        self.assertEqual(triplex.axis(690, 658, 687), 684)
        self.assertIsNone(triplex.axis(690, 675, 570))
        self.assertIsNone(triplex.axis(650, 592, 650))
