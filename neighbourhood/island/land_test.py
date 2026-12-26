import unittest

import numpy as np
import shapely as sh

from neighbourhood.island import land


class Land(unittest.TestCase):
    def test_width_is_measured_across_the_street_and_not_along_the_next_one(self):
        lines = np.array([sh.LineString([(0, 0), (100, 0)]), sh.LineString([(0, 60), (100, 60)])])
        roads = np.array([sh.box(0, -5, 100, 4), sh.box(0, 15, 100, 20)])
        np.testing.assert_allclose(land.width_of(lines, roads), [9, 0], atol=1e-6)

    def test_a_viaduct_of_two_pieces_stays_up_at_the_joint(self):
        flat = lambda p: np.zeros(len(p))
        lines = [np.array([[0.0, 0], [300, 0]]), np.array([[300.0, 0], [600, 0]])]
        a, b = land.deck_heights(lines, [1, 1], flat)
        self.assertEqual(a[0, 2], 0)
        self.assertAlmostEqual(a[-1, 2], 5.6)
        self.assertAlmostEqual(b[0, 2], a[-1, 2])
        self.assertEqual(b[-1, 2], 0)

    def test_a_bridge_over_a_valley_is_straight(self):
        valley = lambda p: -8 * np.sin(np.pi * p[:, 0] / 60)
        (p,) = land.deck_heights([np.array([[0.0, 0], [60, 0]])], [1], valley)
        np.testing.assert_allclose(p[:, 2], 0, atol=1e-6)
        self.assertAlmostEqual(p[:, 3].max(), 8, delta=0.4)

    def test_a_spike_goes_and_a_cliff_stays(self):
        level = np.zeros((40, 40), "f")
        level[:, 20:] = 30
        level[10, 10] = -40
        found = land.without_spikes(level)
        self.assertEqual(found[10, 10], 0)
        self.assertTrue((found[:, 20:] == 30).all())


if __name__ == "__main__":
    unittest.main()
