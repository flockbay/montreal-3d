import math
import unittest

import numpy as np

from neighbourhood.street_life import bearing, rectangle, right_of


class StreetGeometryTest(unittest.TestCase):
    def test_bearing_turns_the_way_the_drawing_does(self):
        for h in (0.0, 0.7, -2.1):
            forward = np.array([math.cos(h), -math.sin(h)])
            self.assertAlmostEqual(bearing(forward), h)

    def test_the_right_hand_side_heading_east_is_south(self):
        np.testing.assert_allclose(right_of(np.array([1.0, 0.0])), [0, 1])

    def test_a_car_covers_its_own_size_along_its_heading(self):
        box = rectangle(np.array([10.0, 5.0]), math.pi / 2, 4.6, 1.8)
        x0, z0, x1, z1 = box.bounds
        self.assertAlmostEqual(x1 - x0, 1.8, delta=0.35)
        self.assertAlmostEqual(z1 - z0, 4.6, delta=0.35)


if __name__ == "__main__":
    unittest.main()
