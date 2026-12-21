import unittest

import shapely as sh

from neighbourhood import house_release as hr
from neighbourhood.house_drawing import draw
from neighbourhood.blind_review import compile_mesh
from neighbourhood.house_drawing_test import HOUSE, opening, reading

ROW = {"id": "f1", "roof": 1, "a": [8.0, 0.0], "b": [0.0, 0.0], "width": 8.0}


class HouseReleaseTest(unittest.TestCase):
    def compiled(self, x0, x1, bottom=-0.6):
        garage = opening("g", "garage", "garage", x0, x1, bottom, 1.4)
        plan = draw(HOUSE, reading(openings=[garage]))[0]["f1"]
        return compile_mesh(ROW, plan), plan

    def test_driveway_sits_under_its_garage_door(self):
        d, plan = self.compiled(1, 3.4)
        hr.sink(d, plan)
        ((u, width, floor),) = d["drives"]
        # The photo's left end is wall end b, four metres left of the middle.
        self.assertAlmostEqual(u, 2.2 - 4, 1)
        self.assertAlmostEqual(width, 2.4, 1)
        self.assertAlmostEqual(floor, -0.6, 2)
        lowest = min(b[1] - b[4] / 2 for b in d["boxes"] if abs(b[0] - u) < 0.01 and b[2] < 0)
        self.assertAlmostEqual(lowest, floor, 2)

    def test_level_garage_needs_no_cut(self):
        d, plan = self.compiled(1, 3.4, 0)
        hr.sink(d, plan)
        self.assertNotIn("drives", d)

    def test_fronts_sharing_a_roof_split_it_between_them(self):
        rows = [
            {"a": [8, 0], "b": [0, 0], "height": 8, "wall": []},
            {"a": [16, 0], "b": [8, 0], "height": 10, "wall": []},
        ]
        roof = {"rings": [[[0, 0], [0, -12], [16, -12], [16, 0]]]}
        hr.sections(rows, roof)
        for row in rows:
            self.assertAlmostEqual(sh.Polygon(row["upper"][0]).area, 96, 0)
        self.assertEqual(sum(sh.Polygon(p[0]).area > 0.5 for p in rows[0]["remaining"]), 0)

    def test_rear_wing_joins_the_home_it_leans_on(self):
        rows = [
            {"a": [8, 0], "b": [0, 0], "height": 8, "wall": []},
            {"a": [16, 0], "b": [8, 0], "height": 10, "wall": []},
        ]
        deep = -hr.LOT - 6
        roof = {"rings": [[[0, 0], [0, deep], [6, deep], [6, -hr.LOT], [16, -hr.LOT], [16, 0]]]}
        hr.sections(rows, roof)
        self.assertEqual(rows[0]["remaining"], [])
        self.assertAlmostEqual(sh.Polygon(rows[0]["upper"][0]).area, 8 * hr.LOT + 36, 0)

    def test_tour_goes_up_one_side_and_back_on_the_other(self):
        names = ["7400 rue A", "7401–7405 rue A", "7410 rue A", "7411 rue A"]
        self.assertEqual([n[:4] for n in sorted(names, key=hr.walk)], ["7401", "7411", "7410", "7400"])

    def test_credit_block_is_replaced_not_repeated(self):
        once = hr.attribution("Map\n", ["rue A"], {"12"})
        self.assertEqual(hr.attribution(once, ["rue A"], {"12"}), once)


if __name__ == "__main__":
    unittest.main()
