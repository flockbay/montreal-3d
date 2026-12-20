import math
import unittest

import shapely as sh

from neighbourhood import jarry


class ParkSurvey(unittest.TestCase):
    def test_mutual_ends_close_a_trail_but_not_a_long_gap(self):
        lines = [
            sh.LineString([(0, 0), (50, 0)]),
            sh.LineString([(0, 3), (50, 3)]),
            sh.LineString([(80, 0), (120, 0)]),
        ]
        trails = jarry.path_surface(lines)
        self.assertAlmostEqual(trails.area, 150)

    def test_benches_face_the_path(self):
        path = sh.box(0, 0, 20, 4)
        for point, expected in [(sh.Point(5, 7), 0), (sh.Point(-3, 2), math.pi / 2)]:
            angle = jarry.facing(point, path)
            self.assertAlmostEqual(math.cos(angle), math.cos(expected))
            self.assertAlmostEqual(math.sin(angle), math.sin(expected))

    def test_pond_and_field_do_not_turn_into_pavement(self):
        paths, pond = jarry.surfaces()
        self.assertTrue(26000 < paths.area < 29000)
        self.assertTrue(8800 < pond.area < 9100)
        self.assertGreater(len(paths.interiors), 25)
        self.assertTrue(pond.contains(sh.Point(295025, 5043970)))
        self.assertFalse(paths.contains(sh.Point(294770, 5043970)))
        self.assertLess(pond.intersection(paths).area, 1)
        self.assertTrue(paths.is_valid and pond.is_valid)

    def test_active_objects_only_and_none_in_water(self):
        paths, pond = jarry.surfaces()
        records = jarry.furniture(paths, pond)
        self.assertEqual(
            {k: len(v) for k, v in records.items()},
            {"BNC": 155, "FAB": 10, "TPN": 70, "POU": 94, "SUV": 18},
        )
        for items in records.values():
            for x, z, a in items:
                self.assertFalse(sh.contains_xy(pond, 295300 + x, 5045000 - z))
                self.assertTrue(abs(a) <= math.pi + 0.001)
