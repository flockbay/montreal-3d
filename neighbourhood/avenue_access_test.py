import gzip
import json
import math
import unittest
from pathlib import Path

import shapely as sh

from neighbourhood import avenue_access as access

ROOT = Path(__file__).resolve().parents[1]


class EntranceTest(unittest.TestCase):
    def test_street_rails_leave_stair_and_entrance_routes_open(self):
        rows = json.loads((ROOT / "runs/chateau/avenue.json").read_bytes())
        district = json.loads(
            gzip.decompress((ROOT / "street/public/district/district.bin").read_bytes())
        )
        baseline = {row["name"] for row in rows if list(access.fence_runs(row))}
        self.assertTrue(baseline)

        walks = sh.STRtree([sh.Polygon(r[0], r[1:]) for r in district["walk"]])

        def blocked():
            paths = sh.union_all(list(access.corridors(rows, walks)))
            return {
                row["name"][:4]
                for row in rows
                for _, _, a, b, *_ in access.fence_runs(row)
                if sh.LineString(
                    [access.point(row, a), access.point(row, b)]
                ).intersects(paths)
            }

        before = blocked()
        self.assertTrue(before)
        access.clear_entrances(rows, district)
        self.assertFalse(blocked())
        survivors = {row["name"] for row in rows if list(access.fence_runs(row))}
        self.assertTrue(survivors)
        self.assertTrue(survivors <= baseline)

    def test_fence_cannot_block_a_neighbouring_flight(self):
        white = "#eee"
        rods = [
            [[-2, 0.1, 3], [2, 0.1, 3], 0.02, white],
            [[-2, 0.7, 3], [2, 0.7, 3], 0.036, white],
            [[-2, 0, 3], [-2, 0.7, 3], 0.036, white],
            [[2, 0, 3], [2, 0.7, 3], 0.036, white],
        ]
        fence = {"a": [2, 0], "b": [-2, 0], "rods": rods, "flight": []}
        stairs = {
            "a": [6, 0],
            "b": [2, 0],
            "rods": [],
            "flight": [
                [[-2.5, 0.3, 2], [-1.5, 0.3, 2]],
                [[-2.5, 0, 2.5], [-1.5, 0, 2.5]],
            ],
        }
        heights = [0] * (513 * 449)
        for i in range(len(heights)):
            if i % 513 > 256:
                heights[i] = 32
        access.clear_entrances(
            [stairs, fence], {"heights": heights, "walk": [], "road": []}
        )
        self.assertLess(max(b[0] for a, b, *_ in fence["rods"]), 1.5)
        self.assertGreater(max(b[1] for a, b, *_ in fence["rods"]), 0.7)

    def test_flight_fit_keeps_landing_and_stair_width(self):
        district = json.loads(
            gzip.decompress((ROOT / "street/public/district/district.bin").read_bytes())
        )
        rows = json.loads((ROOT / "runs/chateau/avenue.json").read_bytes())
        initial = {r["name"][:4]: r["flight"] for r in rows if r["flight"]}
        result = access.clear_entrances(rows, district)
        shifted = {
            r["name"][:4]: r
            for r in rows
            if r["flight"] and r["flight"] != initial[r["name"][:4]]
        }
        self.assertEqual(
            set(shifted), {k[:4] for k, issue in result.items() if issue["shift"] > 0}
        )
        for issue in result.values():
            self.assertGreater(issue["overlap"], 0)
            self.assertTrue(issue["shift"] > 0 or issue.get("review"))
        for number, row in shifted.items():
            original = initial[number]
            self.assertEqual(row["flight"][0], original[0])
            self.assertEqual(len(original), len(row["flight"]))
            for (a, b), (p, q) in zip(original, row["flight"]):
                self.assertAlmostEqual(math.dist(a, b), math.dist(p, q))
                self.assertEqual(a[:2], p[:2])
            self.assertLess(row["flight"][-1][0][2], original[-1][0][2])
            walks = sh.STRtree([sh.Polygon(r[0], r[1:]) for r in district["walk"]])
            for pair in row["flight"]:
                for p in pair:
                    x = sh.Point(access.point(row, p))
                    self.assertEqual(len(walks.query(x, predicate="intersects")), 0)

    def test_sidewalk_centre_and_tangent_both_reach_the_stair_exit(self):
        rows = json.loads((ROOT / "runs/chateau/audit/input.json").read_bytes())
        district = json.loads(
            gzip.decompress((ROOT / "street/public/district/district.bin").read_bytes())
        )
        access.clear_entrances(rows, district)
        row = next(r for r in rows if r["name"].startswith("7443"))
        route = sh.LineString(
            [access.point(row, [-2.62, 0, 2.51]), access.point(row, [0, 0, 4.55])]
        )
        self.assertTrue(list(access.fence_runs(row)))
        for _, _, a, b, *_ in access.fence_runs(row):
            self.assertGreater(
                sh.LineString([access.point(row, a), access.point(row, b)]).distance(
                    route
                ),
                0.35,
            )
        angled = {
            "a": [2, 0],
            "b": [-2, 0],
            "flight": [
                [[-0.8, 0.2, 1], [0.2, 0.2, 0.6]],
                [[-0.5, 0, 1.2], [0.5, 0, 0.8]],
            ],
        }
        routes = sh.union_all(list(access.corridors([angled])))
        self.assertTrue(routes.contains(sh.Point(access.point(angled, [0.75, 0, 1.5]))))

    def test_garden_follows_sidewalk_and_keeps_both_walks_clear(self):
        from neighbourhood.avenue_access import gardens

        rows = json.loads((ROOT / "runs/chateau/avenue.json").read_bytes())
        district = json.loads(
            gzip.decompress((ROOT / "street/public/district/district.bin").read_bytes())
        )
        records = json.loads((ROOT / "runs/chateau/provenance.json").read_text())[
            "records"
        ]
        row = next(d for d in rows if d["name"].startswith("7469"))
        gardens(rows, records, district)
        paths = sh.union_all(list(access.corridors(rows)))
        edge = sh.STRtree([sh.Polygon(p[0], p[1:]) for p in district["walk"]])
        self.assertGreater(len(row["hedges"]), 2)
        for x, z, h in row["hedges"]:
            p = sh.Point(x, z)
            self.assertGreater(p.distance(paths), 0.3)
            self.assertGreater(edge.query_nearest(p, return_distance=True)[1][0], 0.31)
        self.assertTrue(row["rods"])
        rails = [
            sh.LineString([access.point(row, a), access.point(row, b)])
            for a, b, *_ in row["rods"]
            if a[2] > 3 and b[0] > a[0]
        ]
        self.assertTrue(rails)
        self.assertFalse(sh.union_all(rails).intersects(paths))
        sides = [
            (a, b)
            for a, b, *_ in row["rods"]
            if a[2] > 3 and abs(a[2] - b[2]) > 0.6 and a[0] == b[0]
        ]
        self.assertEqual(sides, [])
        self.assertTrue(all(a[0] > 0 for _, _, a, b, *_ in access.fence_runs(row)))

        # Exercise clearance for an enclosure with returns on both sides of each bed.
        records["7469"]["garden"].pop("bounds")
        records["7469"]["garden"]["returns"] = 1.42
        with self.assertRaisesRegex(ValueError, "panel limits"):
            access.gardens([row], records, district)
        records["7469"]["garden"]["bounds"] = [[0, 1]]
        access.gardens([row], records, district)
        self.assertFalse(
            any(a[2] > 3 and abs(a[2] - b[2]) > 0.6 for a, b, *_ in row["rods"])
        )
        records["7469"]["garden"]["returnEdges"] = ["left", "right"]
        access.gardens([row], records, district)
        sides = [
            (a, b)
            for a, b, *_ in row["rods"]
            if a[2] > 3 and abs(a[2] - b[2]) > 0.6 and a[0] == b[0]
        ]
        self.assertGreaterEqual(len(sides), 4)
        for a, b in sides:
            line = sh.LineString([access.point(row, a), access.point(row, b)])
            self.assertFalse(line.intersects(paths))
            self.assertFalse(len(edge.query(line, predicate="intersects")))
        self.assertTrue(row["hedges"])

    def test_shallow_hedge_leaves_a_gate_and_a_clear_approach(self):
        rows = json.loads((ROOT / "runs/chateau/avenue.json").read_bytes())
        record = json.loads(
            (ROOT / "neighbourhood/avenue_observations.json").read_bytes()
        )
        district = json.loads(
            gzip.decompress((ROOT / "street/public/district/district.bin").read_bytes())
        )
        row = next(d for d in rows if d["name"].startswith("7364"))
        row["paving"] = [[2.67, 1.05]]
        access.gardens([row], record, district)
        self.assertTrue(row.get("hedges"))
        axis = [
            (a - b) / math.dist(row["a"], row["b"]) for a, b in zip(row["a"], row["b"])
        ]
        for x, z, _ in row["hedges"]:
            u = sum(
                (p - (a + b) / 2) * d
                for p, a, b, d in zip([x, z], row["a"], row["b"], axis)
            )
            self.assertGreater(abs(u - 2.67), 0.9)
            self.assertGreater(abs(u + 2.85), 0.65)
