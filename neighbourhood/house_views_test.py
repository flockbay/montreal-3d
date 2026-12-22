import unittest

import numpy as np

from neighbourhood import house_views as hv


def wall(key, x0, x1, depth, parent=None):
    # Seen from the street, image left is point b.
    row = {"id": key, "a": [x1, depth], "b": [x0, depth], "height": 8, "width": x1 - x0}
    return {**row, "parent": parent} if parent else row


class HouseViewsTest(unittest.TestCase):
    def test_curb_ends_the_first_sidewalk(self):
        wall = dict(id="f", a=[4.0, 0.0], b=[0.0, 0.0], width=4.0)
        walk = [hv.sh.box(-5, 1.5, 9, 3), hv.sh.box(-5, 3, 9, 4.2), hv.sh.box(-5, 9, 9, 11)]
        self.assertAlmostEqual(hv.curb([wall], walk), 4.2, 1)
        self.assertIsNone(hv.curb([wall], []))

    def test_overexposed_photo_stays_white(self):
        white = np.full((4, 4, 3), 255, "uint8")
        np.testing.assert_array_equal(hv.brighten(white), white)

    def test_brick_beside_a_balcony_roof_is_the_front(self):
        walls = [["q1", 0.0, 1.7, -2.1], ["f", 1.7, 5.0, 0.0], ["q0", 5.0, 7.1, -2.1], ["q2", 7.1, 7.6, -0.7]]
        self.assertAlmostEqual(hv.backdrop({"walls": walls, "width": 7.6}), -2.1)

    def test_a_sliver_beside_the_wall_changes_nothing(self):
        for walls in ([["f", 0, 7.1, 0.0], ["q", 7.1, 7.6, 2.2]], [["q", 0, 0.6, -0.9], ["f", 0.6, 7.7, 0.0]]):
            self.assertIsNone(hv.backdrop({"walls": walls, "width": 7.7}))

    def test_walls_of_one_address_form_one_house(self):
        rows = [wall("f1", 0, 4, 0), wall("f1p1", 4, 7, 2, "f1"), wall("f2", 7, 9, 0)]
        self.assertEqual({k: len(v) for k, v in hv.houses(rows).items()}, {"f1": 2, "f2": 1})

    def test_layout_orders_walls_left_to_right_with_street_depth(self):
        plan = hv.layout([wall("f1", 4, 9, 0), wall("f1p1", 0, 4, 2, "f1")])
        self.assertAlmostEqual(plan["width"], 9)
        self.assertEqual([w[0] for w in plan["walls"]], ["f1p1", "f1"])
        self.assertAlmostEqual(abs(plan["walls"][0][3]), 2)

    def test_consensus_moves_reference_to_median_camera(self):
        moves = [np.array([[1, 0, dx], [0, 1, 0]], float) for dx in (0, 10, 12)]
        # The other views sit ten pixels right on the reference, so the reference moves back.
        np.testing.assert_allclose(hv.consensus(moves, np.array([50, 50])), [-10, 0])

    def test_the_middle_picture_ignores_what_a_photo_does_not_show(self):
        stack = np.full((3, 4, 4, 3), 90, "uint8")
        stack[0] = 0
        stack[1, :, :2] = 0
        stack[2, :, 0] = 0
        merged = hv.middle(stack)
        self.assertEqual(merged[0, :, 0].tolist(), [0, 90, 90, 90])

    def test_side_views_come_from_both_directions(self):
        views = [{"angle": a, "clear": 0.5, "id": str(a)} for a in (-0.8, 0, 0.7)]
        self.assertEqual(
            {n: v["angle"] for n, v in hv.pick(views)}, {"front": 0, "left": -0.8, "right": 0.7}
        )


if __name__ == "__main__":
    unittest.main()
