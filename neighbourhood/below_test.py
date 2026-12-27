import tempfile
import unittest
from pathlib import Path

import shapely as sh

from neighbourhood import below

# The middle of a map 80 m east and 16 m north of the first area's.
EAST, NORTH = next(iter(below.AREAS.values()))["origin"]
MIDDLE = (EAST + 80, NORTH + 16)


class Below(unittest.TestCase):
    def setUp(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "below.json.gz"
            below.write([(9, -2, -3.5), (40, 0, 1)], [sh.box(EAST + 78, NORTH + 10, EAST + 84, NORTH + 40), sh.box(EAST + 900, NORTH, EAST + 910, NORTH + 9)], path)
            self.found = below.read(path)

    def test_an_area_takes_the_nodes_that_lie_on_its_grid(self):
        size = (32, 16)
        heights = below.lowered([500] * 15, self.found, MIDDLE, size)
        # Columns 8 to 12 and rows -3 to -1.
        self.assertEqual([k for k, h in enumerate(heights) if h != 500], [6])
        self.assertEqual(heights[6], -350)

    def test_the_roadway_goes_on_below_a_bridge_on_the_ground_of_the_quarter_alone_and_only_once(self):
        record = {"heights": [500] * 15, "road": [], "boundary": [[[-16, -8], [16, -8], [16, 8], [-16, 8]]]}
        once = below.with_passages(record, self.found, MIDDLE, (32, 16))
        self.assertEqual(len(once["road"]), 1)
        self.assertEqual(sh.Polygon(once["road"][0][0]).bounds, (-2, -8, 4, 6))
        self.assertEqual(below.with_passages(once, self.found, MIDDLE, (32, 16)), once)


if __name__ == "__main__":
    unittest.main()
