import math
import unittest

import shapely as sh

from neighbourhood import house_roofs as hr

LOOK = dict(color="#665544", trim="#ffffff", wall="#884433")
HOUSE = sh.box(-4, -12, 4, 0)


def slopes(faces):
    return [p for color, p in faces if color == LOOK["color"]]


def plan_area(points):
    return sh.Polygon([(x, z) for x, _, z in points]).area


class HouseRoofsTest(unittest.TestCase):
    def test_every_shape_covers_the_house_once_and_peaks_at_its_rise(self):
        for kind, count in (("hip", 4), ("gable_to_street", 2), ("gable_to_sides", 2)):
            faces = slopes(hr.pitched(HOUSE, dict(kind=kind, rise=2, overhang=0.4, **LOOK), 6))
            self.assertEqual(len(faces), count, kind)
            self.assertAlmostEqual(sum(map(plan_area, faces)), 8.8 * 12.8, 1)
            self.assertAlmostEqual(max(y for f in faces for _, y, _ in f), 8, 2)

    def test_a_footprint_beside_its_front_still_gets_a_roof(self):
        d = dict(a=[4, 0], b=[-4, 0], height=6, pitched=dict(kind="hip", rise=1.5, overhang=0, **LOOK))
        hr.cover(d, sh.Polygon([(-9, -9), (-4.5, -9), (-4.5, -1), (-9, -1)]))
        self.assertGreater(sum(map(plan_area, slopes(d["sheets"]))), 30)

    def test_notched_footprint_stays_covered(self):
        shape = HOUSE.difference(sh.box(2, -12, 4, -9))
        faces = slopes(hr.pitched(shape, dict(kind="hip", rise=1.5, overhang=0, **LOOK), 3))
        self.assertAlmostEqual(sum(map(plan_area, faces)), shape.area, 1)

    def test_side_gables_are_closed_and_the_front_wall_is_left_to_the_facade(self):
        sides = [p for c, p in hr.pitched(HOUSE, dict(kind="gable_to_sides", rise=2, overhang=0.3, **LOOK), 6) if c == LOOK["wall"]]
        self.assertTrue(sides and all(abs(abs(x) - 4) < 1e-6 for p in sides for x, _, _ in p))
        street = [p for c, p in hr.pitched(HOUSE, dict(kind="gable_to_street", rise=2, overhang=0.3, **LOOK), 6) if c == LOOK["wall"]]
        self.assertTrue(street and all(z < -11 for p in street for _, _, z in p))

    def test_spire_meets_above_its_bay(self):
        faces = hr.pointed([(-1, 0), (-0.5, 1), (0.5, 1), (1, 0)], 7, 1.5, "#333333")
        self.assertAlmostEqual(max(y for _, p in faces for _, y, _ in p), 8.5)

    def test_wall_strips_follow_the_gable(self):
        gable = dict(left=200, right=1000, peak=600, eave=400, top=100)
        strips = hr.under_gable((200, 100, 1000, 860), gable, 2)
        area = sum((r - l) * (b - t) for l, t, r, b in strips)
        self.assertTrue(math.isclose(area, 800 * 460 + 800 * 300 / 2, rel_tol=0.01))

    def test_uneven_gable_reaches_each_of_its_feet(self):
        gable = dict(left=200, right=600, peak=300, eave=500, eaves=(500, 300), top=100)
        self.assertEqual([hr.profile(gable, x) for x in (200, 300, 600)], [500, 100, 300])


if __name__ == "__main__":
    unittest.main()
