import unittest

import numpy as np

from neighbourhood import drive_match as match


class DriveMatchTest(unittest.TestCase):
    def picture(self, along, across, rise, side):
        """The move and growth between a true camera and one recorded elsewhere, for a wall beside a road.

        The drive runs toward +y, which is south. `side` 1 is a wall to the west, seen with north on its right.
        """
        recorded, true = np.array([0.0, 0.0, 2.4]), np.array([-across, along, 2.4 + rise])
        wall = -10.0 * side
        points = [(5.0, 1.0), (15.0, 6.0), (9.0, 4.0)]
        back = []
        for y, z in points:
            ray = np.array([wall, y, z]) - true
            hit = recorded + ray * (wall - recorded[0]) / ray[0]
            back.append((-side * (hit[1] - 10), hit[2]))
        src = np.column_stack([np.array(back), np.ones(3)])
        dst = np.array([(-side * (y - 10), z) for y, z in points])
        move = np.linalg.solve(src, dst).T
        right, up = move @ [0, recorded[2], 1] - [0, recorded[2]]
        return (right, up, move[0, 0]), side * 10.0, 10.0

    def test_finds_how_far_the_camera_was_misplaced(self):
        for side in (1, -1):
            found, foot, depth = self.picture(5, -3.5, -1.2, side)
            along, across, rise = match.correction((0, 0), found, foot, depth, side)
            np.testing.assert_allclose([along, across, rise], [5, -3.5, -1.2], atol=1e-6)

    def test_a_frame_follows_the_matches_right_around_it(self):
        order = [str(i) for i in range(12)]
        found = {k: [(5 + (i > 5) * 4, -3, -1.2)] for i, k in enumerate(order[:10])}
        found["1"] = [(40, 9, 3)]
        result = match.smoothed(found, order)
        self.assertEqual([result[k][0] for k in ("1", "3", "8")], [5, 5, 9])
        # One match alone is no proof, and far matches say nothing about this place.
        self.assertNotIn("11", result)
        self.assertEqual(match.smoothed({"4": [(5, -3, -1.2)]}, order), {})


if __name__ == "__main__":
    unittest.main()
