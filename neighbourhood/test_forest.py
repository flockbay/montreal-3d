import unittest
from neighbourhood import forest


class ForestTests(unittest.TestCase):
    def test_inventory(self):
        data = forest.compile_trees()
        self.assertEqual(len(data["records"]), 15011)
        self.assertEqual(len(data["species"]), 304)
        used = 0
        for species, dbh, year, planted, height, radius, canopy in data["records"]:
            self.assertTrue(data["species"][species][0])
            self.assertGreater(dbh, 0)
            self.assertTrue(1 < height <= 40)
            self.assertTrue(0 < radius <= 13)
            self.assertLessEqual(year, 2026)
            if planted > 2015:
                self.assertFalse(canopy)
            used += bool(canopy)
        self.assertGreater(used, 1000)
        self.assertLessEqual(used, 9060)

    def test_beds_follow_vegetation(self):
        cover = forest.lawns()
        beds = forest.beds(cover)
        self.assertGreater(len(beds), 1000)
        for x, z, angle, width in beds:
            self.assertGreater(cover[int(z + 1792), int(x + 2048)], 70)
            self.assertTrue(0 < width < 4)

    def test_approach_clearance(self):
        cover = forest.lawns()
        # The Saint-Denis flight ends in a previously green part of the garden.
        beds = forest.beds(cover)
        self.assertFalse(
            any(abs(x - 206.17) < 0.35 and abs(z - 564.61) < 0.75 for x, z, *_ in beds)
        )
