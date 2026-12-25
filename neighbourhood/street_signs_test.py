import math
import unittest

import numpy as np

from neighbourhood.street_signs import Streets, apart, beyond_kerb, facing, grouped, on_right

# One street that runs east, five metres to each kerb.
TWO_WAY = Streets([[[[0, 0], [100, 0]], 5, 5, 0, 0, 0, 0]])
ONE_WAY = Streets([[[[0, 0], [100, 0]], 5, 5, 0, 0, 0, 1]])
EAST, WEST = 0, math.pi


class StreetSigns(unittest.TestCase):
    def test_a_sign_faces_the_traffic_on_its_side(self):
        # Those who drive east keep to the south, which lies at positive z.
        south, north = np.array([50, 6]), np.array([50, -6])
        self.assertLess(apart(facing(TWO_WAY.beside(south, 16), south, None, "max30"), WEST), 0.01)
        self.assertLess(apart(facing(TWO_WAY.beside(north, 16), north, None, "max30"), EAST), 0.01)

    def test_one_way_streets_turn_their_signs_to_the_only_traffic(self):
        at = np.array([50, -6])
        near = ONE_WAY.beside(at, 16)
        self.assertLess(apart(facing(near, at, EAST + 1.4, "max30"), WEST), 0.01)
        self.assertLess(apart(facing(near, at, WEST - 1.4, "noEntry"), EAST), 0.01)

    def test_a_post_never_stands_on_the_road(self):
        spot = beyond_kerb(TWO_WAY, np.array([50, 3.5]))
        self.assertAlmostEqual(spot[1], 5.55)

    def test_signs_seen_twice_hang_once_and_use_the_post_that_is_there(self):
        found = [("max30", np.array([50, 6.0]), WEST, 9), ("max30", np.array([53, 6.0]), WEST, 4), ("school", np.array([50.5, 6.2]), WEST, 5)]
        posts = grouped(found, TWO_WAY, {"lamps": ([[51, 5.8, 0]], 4)})
        self.assertEqual(len(posts), 1)
        spot, on, hung = posts[0]
        self.assertEqual((list(spot), on, [k for k, _ in hung]), ([51, 5.8], "lamps", ["school", "max30"]))

    def test_the_side_of_a_sign_is_that_of_its_drivers(self):
        self.assertTrue(on_right(TWO_WAY, np.array([50, 6]), WEST))
        self.assertFalse(on_right(TWO_WAY, np.array([50, -6]), WEST))


if __name__ == "__main__":
    unittest.main()
