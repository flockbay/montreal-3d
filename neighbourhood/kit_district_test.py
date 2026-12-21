import unittest

from neighbourhood import kit_district as dk


class DistrictTest(unittest.TestCase):
    def test_split(self):
        face, options, reserve = dk.inventory(8)
        self.assertEqual(face["address"], "7371–7375 avenue Henri-Julien")
        self.assertGreaterEqual(len(options), 2)
        self.assertGreaterEqual(len(reserve), 1)
        self.assertFalse(set(options) & set(reserve))
        self.assertEqual(len(options), len(set(options)))

    def test_cameras(self):
        face, options, reserve = dk.inventory(8)
        row = dk.pair(face, options, reserve)
        self.assertEqual(len(row["views"]), 2)
        self.assertNotIn(row["reserved"], {v["id"] for v in row["views"]})
        self.assertEqual(row["views"][0]["shift"], [0, 0])
        self.assertTrue(all(v["registered"] for v in row["views"]))

    def test_district_split(self):
        import copy

        rows = dk.examples()
        dk.validate(rows)
        self.assertGreaterEqual(len({r["face"]["street"] for r in rows.values()}), 3)
        broken = copy.deepcopy(rows)
        broken["hj7400"]["reserved"] = rows["sh8013"]["views"][0]["id"]
        with self.assertRaises(ValueError):
            dk.validate(broken)

    def test_fit(self):
        row = dk.examples()["sh8013"]
        points = [[520, 46, 772, 46], [420, 58, 676, 58]]
        m = dk.slab(row, points)
        self.assertTrue(0.7 < m["projection"] < 1.9)
        self.assertTrue(1.7 < m["span"] < 2.5)
        self.assertTrue(m["residual"] < 6)
        self.assertIsNone(dk.slab(row, [points[0], [420, 58, 800, 58]]))

    def test_bay(self):
        row = dk.examples()["vi1855"]
        b = dk.bay(row, [[188, -318, 372, 476], [212, -320, 396, 472]])
        self.assertAlmostEqual(b["span"], 1.84, places=2)
        self.assertAlmostEqual(b["height"], 7.93, places=2)
        self.assertIsNone(dk.bay(row, [[188, -318, 372, 476], [512, -320, 696, 472]]))

    def test_component_library(self):
        import json

        samples = dk.library()
        self.assertEqual(set(samples), set(dk.examples()))
        self.assertEqual(sum(len(r["slabs"]) for r in samples.values()), 11)
        self.assertEqual(samples["be7331"]["slabs"], [])
        self.assertEqual(samples["vi1855"]["bay"]["columns"], [1, 1, 1, 2, 1])
        self.assertEqual(samples["sd7497"]["bay"]["columns"], [3] * 26)
        self.assertEqual(samples["hj7400"]["slabs"][0]["deck"][3], 1.74)
        json.dumps(samples, allow_nan=False)

    def test_glazing(self):
        from neighbourhood.block_architect import construct

        for key, n in (("vi1855", 6), ("sd7497", 78)):
            part = dk.library()[key]["bay"]
            width = dk.examples()[key]["width"]
            draft = {
                "wall": [42, -400, 1380, 850],
                "openings": [["stair", *part["opening"]]],
                "iron": "#444444",
                "stone": "#cccccc",
                "brick": "#622a20",
                "trim": "#fafafa",
                "decks": [],
            }
            model = construct(draft, width)
            before = len(model["panels"])
            dk.decorate_bay(model, draft, width, part)
            self.assertEqual(len(model["panels"]), before)
            self.assertEqual(len([b for b in model["boxes"] if b[2] == -0.03]), n)
            self.assertTrue(all(min(b[3:6]) > 0 for b in model["boxes"]))
            with self.assertRaises(ValueError):
                dk.decorate_bay(model, draft | {"openings": []}, width, part)

    def test_overlapping_reserve(self):
        face, options, _ = dk.inventory(8)
        with self.assertRaises(ValueError):
            dk.pair(face, options, options[:1])

    def test_unregistered(self):
        rows = dk.examples()
        rows["sd7497"]["views"][1]["registered"] = False
        with self.assertRaises(ValueError):
            dk.validate(rows)

    @unittest.skipUnless(
        (dk.DIST / "hj7400-0.jpg").exists(), "Private district crops required"
    )
    def test_working_crops(self):
        for k, row in dk.examples().items():
            images = dk.working(k, row)
            self.assertEqual([v["id"] for v in images], [v["id"] for v in row["views"]])
            self.assertTrue(
                all(
                    list(v["image"].shape[:2]) == dk.crop(row)[2:][::-1] for v in images
                )
            )
