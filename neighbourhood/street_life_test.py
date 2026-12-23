import math
import unittest

import numpy as np
import shapely as sh

from neighbourhood.street_life import Line, Street, bearing, one_way_lanes, parking, rectangle, right_of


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

    def test_a_boulevard_ends_at_its_median_and_nobody_parks_there(self):
        # Heading east: sidewalk 5 m to the right (south), asphalt ends 4 m to the left.
        walks = np.array([sh.box(0, 5, 100, 8)])
        street = Street(Line(np.array([[0.0, 0.0], [100.0, 0.0]])), {"highway": "secondary", "oneway": "yes"}, "k")
        street.measure(sh.STRtree(walks), walks, sh.box(0, -4, 100, 5))
        self.assertAlmostEqual(street.usual[1], 5, places=2)
        self.assertAlmostEqual(street.usual[-1], 4, places=2)
        self.assertEqual(street.medians, {-1})
        legal = parking(street, {1: [], -1: []}, {1: None, -1: None})
        self.assertEqual(set(legal), {1})

    def test_moving_cars_stay_clear_of_parked_ones(self):
        for right, left in ((4.6, 4.9), (4, 4), (7, 7), (5, 3.4)):
            for middle in one_way_lanes(right, left, True):
                self.assertLessEqual(middle + 0.95, right - 2.3)


if __name__ == "__main__":
    unittest.main()
