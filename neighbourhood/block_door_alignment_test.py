import unittest

import numpy as np

from neighbourhood.block_door_alignment import consensus_shift, displacement


class DoorAlignment(unittest.TestCase):
    def test_shift_follows_scale_at_the_opening(self):
        wall = {"width": 10.0, "h": 8.0}
        box = {"x": 0.75, "w": 0.1, "y": 0.5, "h": 0.25}
        source = np.array([[x, y] for x in (1, 2, 3) for y in (2, 3, 4)])
        target = source * 1.1 + [0.5, -0.3]
        points = np.stack([source, target], axis=1)
        np.testing.assert_allclose(displacement(points, wall, box), [0.8, 0], atol=1e-5)

    def test_unrelated_wall_points_do_not_extrapolate(self):
        wall = {"width": 10.0, "h": 8.0}
        box = {"x": 0.75, "w": 0.1, "y": 0.5, "h": 0.25}
        source = np.array([[x, y] for x in (-4, -3, -2) for y in (2, 3, 4)])
        points = np.stack([source, source], axis=1)
        self.assertIsNone(displacement(points, wall, box))

    def test_two_independent_views_must_agree(self):
        self.assertIsNone(consensus_shift([[0, 0]]))
        self.assertIsNone(consensus_shift([[0, 0], [0.5, 0]]))
        np.testing.assert_allclose(consensus_shift([[0.1, 0], [0.3, 0.1]]), [0.2, 0.05])
