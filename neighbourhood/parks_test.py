import unittest

import numpy as np
import shapely as sh

from neighbourhood import park_shapes as shapes
from neighbourhood import parks


class ParkTest(unittest.TestCase):
    def photo(self, paint):
        photo = parks.Aerial.__new__(parks.Aerial)
        photo.origin = np.array([0.0, 0.0])
        photo.rgb = np.full((400, 500, 3), (70, 90, 60), "f")
        paint(photo.rgb)
        return photo

    def test_line_templates_have_the_official_sizes(self):
        size = np.ptp(np.array(shapes.tennis(23.77, 10.97)[0]), 0)
        self.assertAlmostEqual(max(size), 23.77, places=2)
        self.assertAlmostEqual(min(size), 10.97, places=2)

    def test_offset_matches_the_viewer(self):
        x, z = shapes.offset((5, 6, np.pi / 2), 2, 1)
        self.assertAlmostEqual(x, 6)
        self.assertAlmostEqual(z, 4)

    def test_paving_keeps_a_lawn_but_covers_a_parked_car(self):
        def paint(rgb):
            rgb[50:350, 50:450] = (130, 130, 125)
            rgb[200:300, 100:200] = (70, 90, 60)
            rgb[100:115, 300:322] = (150, 40, 40)

        found = parks.plazas(self.photo(paint), sh.box(1, 1, 98, 78))
        self.assertTrue(found.contains(sh.Point(62, 21.5)))
        self.assertFalse(found.contains(sh.Point(30, 50)))
        self.assertTrue(found.contains(sh.Point(70, 60)))

    def test_a_small_grey_patch_is_not_a_plaza(self):
        def paint(rgb):
            rgb[100:150, 100:150] = (130, 130, 125)

        self.assertTrue(parks.plazas(self.photo(paint), sh.box(1, 1, 98, 78)).is_empty)

    def test_surfaces_never_overlap(self):
        park = parks.Park(None)
        park.surface("asphalt", sh.box(0, 0, 10, 10))
        park.surface("clay", sh.box(5, 0, 12, 10))
        (_, a), (_, b) = park.surfaces
        self.assertLess(a.intersection(b).area, 1e-6)

    def test_triangles_cover_the_surface(self):
        t = np.array(parks.triangles(sh.box(1, 1, 20, 13))).reshape(-1, 3, 2) / 100
        self.assertAlmostEqual(sum(sh.Polygon(p).area for p in t), 19 * 12, delta=0.5)

    def test_the_stadium_keeps_its_ground_free(self):
        walls, dug, yard, replaced = parks.landmark_ground()
        u, v = parks.json.loads(parks.STADIUM.read_text())["rogers"]
        site = parks.json.loads(parks.STADIUM.read_text())["site"]
        for court in ((0, 0), (u, v)):
            spot = sh.Point(shapes.offset(site, *court))
            self.assertTrue(walls.contains(spot))
            self.assertTrue(dug.contains(spot))
        self.assertGreater(yard.difference(walls).area, 1500)
        self.assertGreater(walls.area, 20000)
        self.assertIn(2657, replaced)


if __name__ == "__main__":
    unittest.main()
