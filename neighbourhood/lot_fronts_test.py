import unittest

from neighbourhood.lot_fronts import missing

MAIN = ((0, 0), (3, 0))


class LotFrontsTest(unittest.TestCase):
    def test_short_setback_beside_the_named_wall_completes_the_front(self):
        self.assertEqual(missing([MAIN], [MAIN, ((3, -1.5), (4.4, -1.5))]), [((3, -1.5), (4.4, -1.5))])

    def test_side_walls_back_walls_and_deep_wings_stay_out(self):
        side, back, deep = ((3, 0), (3, -1.5)), ((3, -12), (0, -12)), ((3, -6), (5, -6))
        self.assertEqual(missing([MAIN], [side, back, deep]), [])

    def test_a_wall_behind_the_named_one_stays_out(self):
        self.assertEqual(missing([MAIN], [((1, -3), (2, -3))]), [])


if __name__ == "__main__":
    unittest.main()
