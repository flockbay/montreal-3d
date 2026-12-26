import unittest

import shapely as sh

from neighbourhood.area import E, N
from neighbourhood.spots import largest, named


class Spots(unittest.TestCase):
    def test_the_pieces_of_a_park_count_together_and_the_largest_is_its_place(self):
        at = lambda x, side: sh.box(E + x, N - side, E + x + side, N)
        parks = [("A", at(0, 80)), ("B", at(200, 90)), ("A", at(400, 60)), ("C", at(600, 10))]
        first, second = largest(parks, 2)
        self.assertEqual((first["name"], first["x"], first["z"], first["scale"]), ("A", 40, 40, 170))
        self.assertEqual(second["name"], "B")

    def test_a_name_has_its_kind_and_link(self):
        self.assertEqual(named("Parc", "de la", "Paix"), "Parc de la Paix")
        self.assertEqual(named("Parc", None, "Molson"), "Parc Molson")


if __name__ == "__main__":
    unittest.main()
