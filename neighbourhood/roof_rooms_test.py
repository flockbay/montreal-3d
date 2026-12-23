import json
import unittest
from pathlib import Path

import numpy as np
import shapely as sh

from neighbourhood.roof_rooms import FRONT, SIDE, candidates, corners, judge

EXAMPLES = json.loads(Path(__file__).with_name("roof_rooms_examples.json").read_text())


def survey(footprint, grid):
    """What the building step sees of a one metre height grid that starts at the origin."""
    h = np.array(grid, float)
    xs, zs = np.arange(h.shape[1]) + 0.5, np.arange(h.shape[0]) + 0.5
    core = sh.contains_xy(footprint.buffer(-1.2), *np.meshgrid(xs, zs)) & np.isfinite(h)

    def height(x, z):
        r, c = int(np.floor(z)), int(np.floor(x))
        return h[r, c] if 0 <= r < h.shape[0] and 0 <= c < h.shape[1] else np.nan

    return candidates(core, h, xs, zs), height


def judged(footprint, homes, fronts, grid, sharp=lambda room: 9.0, residential=True):
    found, height = survey(footprint, grid)
    return [judge(room, footprint, homes, fronts, height, sharp, residential) for room in found]


class RoofRooms(unittest.TestCase):
    def setUp(self):
        self.footprint = sh.box(0, 0, 40, 14)
        self.homes = [sh.box(x, 0, x + 8, 14) for x in range(0, 40, 8)]
        self.fronts = [((0, 0), (40, 0))]
        self.flat = np.full((14, 40), 7.0)

    def test_a_taller_home_in_a_row_is_not_a_room(self):
        self.flat[:, 16:24] = 10
        for kept, reason in judged(self.footprint, self.homes, self.fronts, self.flat):
            self.assertIsNone(kept, reason)

    def test_a_stair_head_stays_behind_the_front_and_inside_the_walls(self):
        self.flat[1:7, 9:13] = 9.6
        [(kept, reason)] = judged(self.footprint, [self.footprint], self.fronts, self.flat)
        self.assertIsNone(reason)
        room = sh.Polygon(corners(kept))
        self.assertGreaterEqual(room.distance(sh.LineString(self.fronts[0])), FRONT - 0.1)
        self.assertGreaterEqual(room.distance(self.footprint.exterior), SIDE - 0.1)
        self.assertAlmostEqual(kept[5], 2.6)
        self.assertAlmostEqual(kept[6], 7.0)

    def test_height_noise_without_edges_in_the_photograph_is_not_a_room(self):
        self.flat[5:9, 18:22] = 9.6
        [(kept, reason)] = judged(self.footprint, [self.footprint], self.fronts, self.flat, lambda room: 0.2)
        self.assertIsNone(kept)
        self.assertEqual(reason, "nothing in the photograph")

    def test_surveyed_roofs_that_once_carried_whole_storeys(self):
        for case in EXAMPLES:
            grid = [[np.nan if v is None else v / 10 for v in row] for row in case["decimetres"]]

            def sharp(room):
                return min(case["seen"], key=lambda s: np.hypot(s[0][0] - room[0], s[0][1] - room[1]))[1]

            results = judged(sh.Polygon(case["footprint"]), [sh.Polygon(p) for p in case["homes"]], case["fronts"], grid, sharp, case["residential"])
            with self.subTest(building=case["building"]):
                self.assertTrue(results)
                self.assertEqual(sum(kept is not None for kept, _ in results), case["rooms"])


if __name__ == "__main__":
    unittest.main()
