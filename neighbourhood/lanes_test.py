import unittest

import shapely as sh

from neighbourhood.lanes import KINDS, SHARES, THINGS, along, cut, drawn


class Lanes(unittest.TestCase):
    def test_a_fence_stops_at_garages_and_gates(self):
        self.assertEqual(cut(10, [(2, 5), (4, 6)]), [(0.0, 2), (6, 10)])
        self.assertEqual(cut(10, [(-3, 11)]), [])
        self.assertEqual(cut(10, [(0.3, 9.8)]), [])

    def test_a_wall_on_the_lot_line_takes_the_place_of_the_fence(self):
        [(a, b)] = along(sh.LineString([(0, 0), (10, 0)]), [sh.box(3, 0.2, 6, 4)], 0.35)
        self.assertAlmostEqual(a, 2.7, 1)
        self.assertAlmostEqual(b, 6.3, 1)

    def test_every_draw_gives_a_known_kind(self):
        for shares in (SHARES, THINGS):
            self.assertAlmostEqual(sum(shares.values()), 1, 2)
            self.assertEqual({drawn(shares, i / 1000) for i in range(1000)}, set(shares))
        self.assertEqual(set(KINDS), set(SHARES))


if __name__ == "__main__":
    unittest.main()
