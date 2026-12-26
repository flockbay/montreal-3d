"""python -m unittest neighbourhood.district_test"""

import unittest

import shapely as sh

from neighbourhood.district import torn_down


class TornDown(unittest.TestCase):
    street = sh.STRtree([sh.box(0, -100, 9, 100)])

    def test_a_roof_that_a_street_now_runs_through_is_gone(self):
        self.assertTrue(torn_down(sh.box(-60, -20, 12, 20), self.street))

    def test_a_roof_whose_edge_hangs_over_the_street_stays(self):
        self.assertFalse(torn_down(sh.box(-60, -20, 3, 20), self.street))
        self.assertFalse(torn_down(sh.box(-60, -20, -5, 20), self.street))


if __name__ == "__main__":
    unittest.main()
