import unittest

import numpy as np
from shapely.geometry import Polygon, box

from neighbourhood.forecourts import finish, outline


class Forecourts(unittest.TestCase):
    def test_grass_dark_pavement_and_brick(self):
        self.assertEqual(finish([[89, 132, 64]] * 12, 5, 3, None), "lawn")
        self.assertEqual(finish([[75, 77, 76]] * 12, 2, 7, None), "aggregate")
        self.assertEqual(finish([[156, 90, 72]] * 12, 2, 3, None), "brick")

    def test_avoid_paving_over_a_tree_shadow(self):
        self.assertEqual(finish([[36, 41, 48]] * 12, 5, 3, "green"), "lawn")
        self.assertEqual(finish([[36, 41, 48]] * 12, 5, 3, "paved"), "aggregate")

    def test_join_to_perpendicular_sidewalk(self):
        from neighbourhood.forecourts import corner

        walks = [box(-3, -4, 12, -3), box(-3, -3, -0.28, 12)]
        a, b = np.array([0.0, 0.0]), np.array([8.0, 0.0])
        start, end = corner(a, b, 3, walks)
        patch = outline(start, end, 3, walks)
        self.assertAlmostEqual(patch.area, 8.28 * 3)
        self.assertAlmostEqual(patch.intersection(walks[1]).area, 0)
        self.assertAlmostEqual(patch.distance(walks[1]), 0)
        self.assertTrue(np.allclose(end, b))

    def test_apron_stops_at_angled_sidewalk_and_skips_neighbour(self):
        walk = Polygon([(0, -3), (10, -4), (10, -8), (0, -8)])
        neighbour = box(0, -6, 2, 0)
        shape = outline(
            np.array([0.0, 0.0]), np.array([10.0, 0.0]), 3.5, [walk, neighbour]
        )
        self.assertAlmostEqual(shape.area, 28.8, places=3)
        self.assertAlmostEqual(shape.intersection(walk).area, 0)
        self.assertAlmostEqual(shape.intersection(neighbour).area, 0)
