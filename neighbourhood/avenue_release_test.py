import gzip
import json
import unittest
from pathlib import Path

import shapely as sh

from neighbourhood.avenue_release import upper_floor, merge, attribution


class AvenueRelease(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        public = Path("street/public/district")
        district = json.loads(gzip.decompress((public / "district.bin").read_bytes()))
        cls.roof = next(r for r in district["buildings"] if r["id"] == 35)
        cls.faces = [f for f in cls.roof["faces"] if "De Chateaubriand" in f["address"]]
        cls.previous = json.loads(
            gzip.decompress((public / "facades.bin").read_bytes())
        )

    def test_upper_floors_stay_on_roof_and_back_their_own_wall(self):
        outline = sh.Polygon(self.roof["rings"][0], self.roof["rings"][1:])
        for face in self.faces:
            rings = upper_floor(face, self.roof)
            poly = sh.Polygon(rings[0], rings[1:])
            self.assertTrue(poly.is_valid)
            self.assertLess(poly.difference(outline).area, 0.001)
            self.assertGreater(poly.area, 2)
            self.assertLess(poly.distance(sh.LineString([face["a"], face["b"]])), 0.02)

    def test_publishing_twice_preserves_other_streets(self):
        others = [d for d in self.previous if "De Chateaubriand" not in d["name"]]
        self.assertEqual(len(others), 46)
        merged = merge(self.previous, [dict(f, name=f["address"]) for f in self.faces])
        self.assertEqual(merged[:46], others)
        self.assertEqual(
            merge(merged, [dict(f, name=f["address"]) for f in self.faces]), merged
        )

    def test_credits_keep_existing_photographers_and_unique_sources(self):
        source = "Ville de Montréal"
        result = attribution(source, ["123", "456", "123"])
        self.assertTrue(result.startswith(source))
        self.assertEqual(result.count("pKey=123&"), 1)
        self.assertEqual(attribution(result, ["456", "123"]), result)
        with self.assertRaises(ValueError):
            attribution(source, ["private/frame.jpg"])

    def test_entire_roof_is_covered_once_with_steps_between_neighbours(self):
        from neighbourhood.avenue_release import partition

        outline = sh.Polygon(self.roof["rings"][0], self.roof["rings"][1:])
        rows = [dict(f) for f in self.faces]
        partition(rows, self.roof)
        rings = [f["upper"] for f in rows] + rows[0]["remaining"]
        polys = [sh.Polygon(r[0], r[1:]) for r in rings]
        self.assertAlmostEqual(sum(p.area for p in polys), outline.area, places=3)
        self.assertLess(sh.union_all(polys).symmetric_difference(outline).area, 0.001)

    def test_garage_apron_uses_rendered_wall_coordinates(self):
        from neighbourhood.avenue_release import driveways

        row = json.loads(Path("neighbourhood/block_avenue.json").read_text())["7489"]
        (apron,) = driveways(row["first"], row["width"])
        self.assertLess(apron[0], 0)
        self.assertAlmostEqual(apron[1], 264 * row["width"] / 760, 5)

    def test_unserved_door_gets_a_walk_clipped_to_the_yard(self):
        from neighbourhood.avenue_release import paving

        record = json.loads(Path("runs/chateau/provenance.json").read_text())[
            "records"
        ]["7437"]
        (walk,) = paving(record, has_path=False)
        self.assertLess(abs(walk[0]), 0.1)
        self.assertGreaterEqual(walk[1], 1)
        self.assertEqual(paving(record, has_path=True), [])
