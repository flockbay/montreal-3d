import unittest

from neighbourhood.house_corners import District, side_walls


def district(ring, others=(), road=((-30, -40), (-6, -40), (-6, 40), (-30, 40))):
    buildings = [{"id": 1, "rings": [ring]}] + [{"id": i + 2, "rings": [r]} for i, r in enumerate(others)]
    return District({"buildings": buildings, "road": [[list(road)]]})


# A front on the south side, seen from the south: the viewer's left is to the west (y grows south).
FRONT = {"id": "f0", "roof": 1, "name": "1", "a": [8.0, 0.0], "b": [0.0, 0.0], "width": 8.0, "height": 9}


class SideWalls(unittest.TestCase):
    def test_square_corner(self):
        found = side_walls(FRONT, district([[0, 0], [8, 0], [8, -14], [0, -14]]))
        self.assertEqual(list(found), ["left"])
        wall = found["left"]
        self.assertEqual((wall["a"], wall["b"], wall["cut"]), ([0, 0], [0, -14], None))

    def test_neighbour_hides_the_side(self):
        other = [[-5, 2], [-2, 2], [-2, -20], [-5, -20]]
        self.assertEqual(side_walls(FRONT, district([[0, 0], [8, 0], [8, -14], [0, -14]], [other])), {})

    def test_cut_corner(self):
        front = {**FRONT, "b": [2.0, 0.0], "width": 6.0}
        found = side_walls(front, district([[2, 0], [8, 0], [8, -14], [0, -14], [0, -2]]))
        self.assertEqual(found["left"]["cut"], [[2, 0], [0, -2]])
        self.assertEqual(found["left"]["width"], 12)

    def test_yard_behind_is_left_out(self):
        ring = [[0, 0], [8, 0], [8, -14], [4, -14], [4, -9], [0, -9]]
        self.assertEqual(side_walls(FRONT, district(ring))["left"]["width"], 9)


if __name__ == "__main__":
    unittest.main()
