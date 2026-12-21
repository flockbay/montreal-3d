import gzip
import math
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
        merged = merge(self.previous, [dict(f, name=f["address"]) for f in self.faces])
        self.assertEqual(merged[:46], others[:46])
        self.assertEqual(merged[46 + len(self.faces) :], others[46:])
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

    def test_no_thin_roof_remainders_above_the_front_windows(self):
        from neighbourhood.avenue_release import partition

        rows = [dict(f) for f in self.faces]
        partition(rows, self.roof)
        residual = sh.union_all([sh.Polygon(p[0], p[1:]) for p in rows[0]["remaining"]])
        for row in rows:
            a, b = row["a"], row["b"]
            centre = sh.Point([(x + y) / 2 for x, y in zip(a, b)])
            self.assertGreater(centre.distance(residual), 0.015, row["address"])

    def test_oblique_views_reverse_the_surveyed_step_and_close_the_party_wall(self):
        from neighbourhood.avenue_release import partition
        from neighbourhood.avenue_seams import fit_returns

        rows = json.loads(Path("runs/chateau/avenue.json").read_bytes())
        rows = [d for d in rows if d["roof"] == 35]
        left, right = [
            next(d for d in rows if d["name"].startswith(k)) for k in ("7469", "7465")
        ]
        original = [right["a"], right["b"]]
        report = json.loads(Path("runs/chateau/provenance.json").read_bytes())
        fits = fit_returns(rows, report["records"])
        self.assertEqual(right["survey"], original)
        self.assertGreater(fits[0]["mapped"], 1)
        self.assertTrue(-1.3 < fits[0]["fitted"] < -0.7)
        self.assertEqual(sum("survey" in d for d in rows), 1)
        partition(rows, self.roof)
        wall = sh.LineString([left["a"], right["b"]])
        self.assertLess(
            wall.difference(sh.Polygon(left["upper"][0]).buffer(0.01)).length, 0.01
        )
        rem = sh.union_all([sh.Polygon(p[0], p[1:]) for p in rows[0]["remaining"]])
        self.assertGreater(rem.distance(wall), 0.1)
        self.assertLess(sh.Polygon(right["upper"][0]).distance(wall), 0.01)

    def test_weak_or_inconsistent_parallax_can_never_move_a_wall(self):
        from neighbourhood.avenue_seams import setback

        for views in (
            [(0, 3), (0.1, 3.1), (0.2, 3.2)],
            [(-1, 2), (0, 5), (0.9, 2), (1, 6)],
        ):
            with self.assertRaises(ValueError):
                setback(views)

    def test_laser_reversal_and_shared_landing_trigger_review(self):
        from neighbourhood.avenue_seams import review

        rows = json.loads(Path("runs/chateau/avenue.json").read_bytes())
        records = json.loads(Path("runs/chateau/provenance.json").read_bytes())[
            "records"
        ]
        issues = review(rows, records, Path("runs/district/walls/tile.csv"))
        seam = next(s for s in issues["pairs"] if s["left"].startswith("7469"))
        self.assertLess(seam["laser"], -1)
        self.assertGreater(seam["mapped"], 1)
        self.assertIn("reversed", seam["issues"])
        self.assertFalse(any(k.startswith("7444") for k in issues["shared"]))
        original = json.loads(Path("neighbourhood/block_architect.json").read_bytes())[
            "7469"
        ]
        before = review(
            rows,
            records | {"7469": {"plan": original}},
            Path("runs/district/walls/tile.csv"),
        )
        self.assertTrue(any(k.startswith("7469") for k in before["shared"]))
        self.assertFalse(any(k.startswith("7469") for k in issues["shared"]))

    def test_wall_follows_the_roof_to_a_nearby_brick_corner(self):
        from neighbourhood.avenue_seams import end_returns

        rows = json.loads(Path("runs/chateau/avenue.json").read_bytes())
        rows = [d for d in rows if d["roof"] == 35]
        right = next(d for d in rows if d["name"].startswith("7459"))
        tip = end_returns(right, self.roof, rows)["b"]
        self.assertTrue(0.4 < math.dist(tip, right["b"]) < 0.6)
        for d in rows:
            if d["name"].startswith(("7359", "7473")):
                self.assertEqual(end_returns(d, self.roof, rows)["a"], d["a"])

    def test_published_wall_and_garden_follow_the_survey_and_paths(self):
        rows = {
            d["name"][:4]: d for d in self.previous if "De Chateaubriand" in d["name"]
        }
        self.assertTrue(rows["7469"]["hedges"])
        self.assertEqual(
            sum(
                a[2] > 3 and abs(a[2] - b[2]) > 0.6 and a[0] == b[0]
                for a, b, *_ in rows["7469"]["rods"]
            ),
            0,
        )
        from neighbourhood.avenue_access import fence_runs

        runs = list(fence_runs(rows["7469"]))
        self.assertEqual(len(runs), 1)
        self.assertGreater(min(runs[0][2][0], runs[0][3][0]), 0)
        middle = rows["7358"]
        self.assertAlmostEqual(
            math.dist(middle["survey"][0], middle["a"]), 0.33, delta=0.1
        )
        self.assertNotIn("survey", rows["7342"])
