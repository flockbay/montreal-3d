import unittest

import numpy as np

from neighbourhood.crown_sizes import expected, radius, shares
from neighbourhood.yard_trees import BOX, PIXEL, SHAPE


class CrownSizesTest(unittest.TestCase):
    def test_expected_width_follows_the_trunk_and_the_habit(self):
        self.assertGreater(expected("Acer saccharinum", 60), expected("Acer saccharinum", 30))
        self.assertLess(expected("Quercus robur 'Fastigiata'", 30), expected("Quercus robur", 30) / 2 + 0.1)

    def test_a_canopy_is_shared_between_the_trees_under_it(self):
        yy, xx = np.mgrid[: SHAPE[0], : SHAPE[1]]
        canopy = (np.hypot(yy - 1000, xx - 1000) * PIXEL < 6) | (np.hypot(yy - 1000, xx - 1040) * PIXEL < 6)
        places = [(BOX[0] + u * PIXEL, BOX[1] + 1000 * PIXEL) for u in (1000, 1040)]
        area = shares(places, [6, 6], canopy)
        self.assertAlmostEqual(area.sum(), canopy.sum() * PIXEL**2, delta=1)
        self.assertAlmostEqual(area[0] / area[1], 1, delta=0.05)

    def test_measured_canopy_moves_the_width_within_reason(self):
        self.assertGreater(radius(5, np.pi * 7**2, 60, 1980, 16), 5.5)
        self.assertLess(radius(5, np.pi * 3**2, 60, 1980, 16), 5)
        self.assertLessEqual(radius(9, None, 60, 1980, 10), 6.2)


if __name__ == "__main__":
    unittest.main()
