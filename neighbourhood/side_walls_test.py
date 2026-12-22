import unittest

from neighbourhood.side_walls import add, gaps

RING = [[0, 0], [8, 0], [8, 12], [0, 12]]


def corner():
    home = {"address": "a", "a": [0, 0], "b": [8, 0], "use": "residential", "setback": 3, "projected": True}
    return {"buildings": [{"id": 1, "rings": [RING], "front": [3, 0.5, -1, -1], "faces": [home]}]}


class Sides(unittest.TestCase):
    def test_the_long_side_of_a_corner_home_goes_to_that_home(self):
        district = corner()
        self.assertEqual(add(district, {}), 1)
        side = district["buildings"][0]["faces"][1]
        self.assertEqual((side["address"], side["a"], side["b"]), ("a", [8, 0], [8, 12]))
        self.assertTrue(side["side"])
        self.assertEqual(side["setback"], 0.5)

    def test_adding_twice_changes_nothing(self):
        district = corner()
        add(district, {})
        self.assertEqual(add(district, {}), 1)
        self.assertEqual(len(district["buildings"][0]["faces"]), 2)

    def test_a_drawn_side_is_left_alone(self):
        self.assertEqual(add(corner(), {1: [([8.1, 0], [8.1, 12])]}), 0)

    def test_only_the_uncovered_part_remains_and_it_keeps_its_direction(self):
        [(a, b)] = gaps([10, 0], [0, 0], [([10, 0], [6, 0])])
        self.assertAlmostEqual(a[0], 6)
        self.assertAlmostEqual(b[0], 0)
        self.assertEqual(gaps([10, 0], [0, 0], [([10, 0], [2, 0])]), [])


if __name__ == "__main__":
    unittest.main()
