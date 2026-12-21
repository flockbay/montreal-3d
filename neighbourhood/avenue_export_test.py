import json
import math
import unittest

from neighbourhood import avenue_export


class AvenueExportTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.drawings, cls.report = avenue_export.export()
        cls.records = cls.report["records"]
        cls.by_number = {d["name"][:4]: d for d in cls.drawings}

    def test_full_municipal_stretch(self):
        self.assertEqual(len(self.drawings), 54)
        self.assertEqual(len(self.by_number), 53)
        self.assertEqual(self.records.keys(), self.by_number.keys())
        self.assertEqual(
            len({(d["roof"], tuple(d["a"]), tuple(d["b"])) for d in self.drawings}), 54
        )
        self.assertTrue(all(v.isdigit() for v in self.report["sources"]))
        self.assertGreater(len(self.report["sources"]), 50)
        self.assertEqual(
            set(self.report["sources"]),
            {s for r in self.records.values() for s in r["sources"]},
        )
        for d in self.drawings:
            self.assertEqual(
                d.keys() - {"path", "paths", "rampRails", "drive"},
                {
                    "name",
                    "roof",
                    "a",
                    "b",
                    "brick",
                    "iron",
                    "height",
                    "boxes",
                    "rods",
                    "flight",
                    "wall",
                },
            )
            self.assertTrue(
                all(len(b) in (7, 8) and min(b[3:6]) > 0 for b in d["boxes"])
            )
            self.assertTrue(all(math.dist(a, b) > 0 for a, b, *_ in d["rods"]))
            self.assertTrue(all(l < r and y < z for l, r, y, z in d["wall"]))
            self.assertNotIn("data:", json.dumps(d, allow_nan=False))

    def test_review_selection(self):
        self.assertEqual(
            {
                k
                for k, r in self.records.items()
                if r["choice"] == "first" and r["verdict"] == "first"
            },
            {"7462", "7476", "7490"},
        )
        self.assertEqual(self.records["7469"]["choice"], "visual")
        self.assertEqual(self.records["7489"]["parts"], ["enclosed"])
        self.assertTrue(any(len(b) == 8 for b in self.by_number["7397"]["boxes"]))

    def test_projections(self):
        narrow, broad = sorted(
            (d for d in self.drawings if d["name"].startswith("7359")),
            key=lambda d: math.dist(d["a"], d["b"]),
        )
        self.assertNotIn("path", narrow)
        self.assertIn("path", broad)
        self.assertTrue(broad["flight"])
        self.assertFalse(narrow["flight"])
        self.assertGreater(max(b[0] for b in self.by_number["7480"]["boxes"]), 3.0)

    def test_ramps_keep_the_slope_start_and_rail_endpoints(self):
        ramps = [d for d in self.drawings if "rampRails" in d]
        self.assertTrue(ramps)
        for d in ramps:
            i, j = d["rampRails"]
            z = [p[2] for a, b, *_ in d["rods"][i:j] for p in [a, b]]
            _, y, mid, _, h, depth, _ = d["boxes"][d["path"]]
            self.assertAlmostEqual(min(z), mid - depth / 2)
            self.assertAlmostEqual(max(z), mid + depth / 2)
            if "drive" in d:
                self.assertAlmostEqual(y + h / 2, 0, delta=0.06)
                self.assertLess(d["drive"][2], y + h / 2)
            else:
                self.assertTrue(math.isfinite(y))

    def test_shared_wings_keep_stair_direction_and_landings(self):
        from neighbourhood import stairwell

        wings = 0
        for k, bay in zip(stairwell.TEST, stairwell.BAYS, strict=True):
            d = self.by_number[k]
            self.assertEqual(
                d["brick"], self.by_number[next(iter(stairwell.TEST))]["brick"]
            )
            self.assertGreater(len(d["flight"]), 1)
            for upper, lower in zip(d["flight"], d["flight"][1:]):
                self.assertTrue(0 < upper[0][1] - lower[0][1] < 0.32)
                self.assertAlmostEqual(lower[0][1], lower[1][1])
                self.assertGreater(math.dist(*lower), 0.5)
            start, end = d["flight"][0][0], d["flight"][-1][0]
            self.assertAlmostEqual(start[1], bay["upper"])
            self.assertAlmostEqual(end[1], bay["lower"])
            self.assertEqual(start[0] > end[0], bay["mirror"])
            self.assertIn("path", d)
            wings += sum(1 for b in d["boxes"] if b[6] == d["brick"] and b[4] > 8)
            self.assertIn("compressed recess", self.records[k]["flags"])
        self.assertEqual(wings, 4)

    def test_paired_side_access(self):
        d = self.by_number["7342"]
        self.assertLess(d["boxes"][d["path"]][0], -2.0)
        self.assertEqual(self.records["7342"]["choice"], "side entry")
        self.assertTrue(any(len(b) == 8 and b[0] < -2 for b in d["boxes"]))

    def test_side_thresholds_have_support(self):
        for k in ("7444", "7462", "7352"):
            d = self.by_number[k]
            plan = self.records[k]["plan"]
            l, _, r, g = plan["wall"]
            for _, a, _, b, t in avenue_export.kit_batch.doors(plan):
                if not 0 < g - t < 135:
                    continue
                u = ((a + b - l - r) / 2) * math.dist(d["a"], d["b"]) / (r - l)
                self.assertTrue(
                    any(
                        abs(x - u) < w / 2
                        and abs(y + h / 2 - (g - t) / 100) < 0.04
                        and z - depth / 2 < 0.1
                        and z + depth / 2 > 0.15
                        for x, y, z, w, h, depth, *_ in d["boxes"]
                    ),
                    k,
                )

    def test_neighbouring_flights_turn_apart(self):
        left, right = (self.by_number[k] for k in ("7347", "7341"))
        self.assertEqual(left["a"], right["b"])
        # Both flights leave a door on the same party line and turn back
        # towards their respective homes before reaching grade.
        for d, sign in [(left, 1), (right, -1)]:
            half = math.dist(d["a"], d["b"]) / 2
            run = d["flight"]
            self.assertLess(max(sign * p[0] for pair in run for p in pair), half)
            self.assertGreater(sign * (run[0][0][0] - run[-1][0][0]), 0.9)
            self.assertLess(run[-1][0][1], 0.01)

    def test_only_cut_between_openings(self):
        with self.assertRaisesRegex(ValueError, "intersects"):
            list(avenue_export.panels(self.records["7359"]["plan"], 560))

    def test_private_audit(self):
        for r in self.records.values():
            self.assertEqual(len(r["inputSignature"]), 64)
            self.assertLess(abs(r["gradeOffset"]), 2)
            self.assertEqual(r["sourceType"], "municipal")
            self.assertEqual(
                set(r["evidence"]),
                {"wall", "openings", "depth", "thresholds", "finish"},
            )
        self.assertEqual(
            self.records["7444"]["evidence"]["thresholds"], "includes inferred steps"
        )
        self.assertIn("compressed", self.records["7426"]["evidence"]["depth"])

    def test_pairs_leave_ground_approach_clear(self):
        for k, side in [("7341", -1), ("7347", 1)]:
            row = self.by_number[k]
            x, _, _, w, *_ = row["boxes"][row["path"]]
            for pair in row["flight"]:
                for u, y, _ in pair:
                    if y < 2:
                        self.assertGreater((u - x) * side - w / 2, 0.15, k)

    def test_divided_porch_has_a_clear_route_for_each_door(self):
        from neighbourhood.avenue_access import corridors

        row = self.by_number["7469"]
        self.assertEqual(len(list(corridors([row]))), 2)
        self.assertIn("estimated rise count", self.records["7469"]["flags"])
        for i in [row["path"], *row["paths"]]:
            x, y, z, w, h, depth, *_ = row["boxes"][i]
            self.assertTrue(
                any(
                    abs(x - b[0]) < 0.02
                    and b[4] > 0.1
                    and abs(b[2] + b[5] / 2 - z + depth / 2) < 0.01
                    for b in row["boxes"]
                )
            )
            self.assertFalse(
                any(
                    a[0] < x < b[0] and 0.8 < a[1] < 1.4 and abs(a[2] - 1.87) < 0.02
                    for a, b, *_ in row["rods"]
                )
            )
        self.assertNotIn("paths", self.by_number["7444"])

    def test_offset_camera_identifies_an_unrailed_left_approach(self):
        row = self.by_number["7469"]
        self.assertIn("867775238825798", self.records["7469"]["sources"])
        sloped = [
            a[0]
            for a, b, *_ in row["rods"]
            if a[2] >= 1.87 and b[2] > a[2] and b[1] < a[1]
        ]
        self.assertTrue(sloped)
        self.assertGreater(min(sloped), -0.1)
        self.assertEqual(self.records["7469"]["plan"]["approaches"][0][-1], 2)
