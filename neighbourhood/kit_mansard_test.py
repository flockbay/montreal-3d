import unittest

import numpy as np

from neighbourhood import kit_mansard as kit


class SurveyTest(unittest.TestCase):
    def cloud(self, drop):
        x, z = np.meshgrid(np.arange(0.3, 6, 0.12), np.arange(-4, 0.68, 0.08))
        y = 8 + np.minimum(z * 0.13, -drop * z)
        return np.column_stack([x.ravel(), z.ravel(), y.ravel()])

    def test_two_pitches(self):
        p = kit.profile(self.cloud(2.8), 6)
        self.assertAlmostEqual(p["fall"], 2.8, delta=0.2)
        self.assertAlmostEqual(p["upper"], 0.13, delta=0.025)
        self.assertAlmostEqual(p["break"], 0, delta=0.08)

    def test_shallow_eave_or_sparse_cloud(self):
        self.assertIsNone(kit.profile(self.cloud(0.5), 6))
        self.assertIsNone(kit.profile(self.cloud(2.8)[::100], 6))
        self.assertIsNone(kit.profile(self.cloud(0), 6))


class RoofTest(unittest.TestCase):
    def test_dual_pitch_geometry(self):
        from neighbourhood import block_architect as arch

        plan, w, r = kit.prototype()
        kit.apply(plan, w, r)
        model = arch.construct(plan, w)
        n = len(model["boxes"])
        kit.decorate(model, plan, w, r)
        roof = model["boxes"][n:]
        self.assertGreater(len(roof), 15)
        self.assertTrue(all(min(box[3:6]) > 0 for box in roof))
        self.assertTrue(any(len(box) == 8 and box[7] < -1 for box in roof))
        self.assertTrue(any(len(box) == 8 and box[7] > 0 for box in roof))
        self.assertEqual(len(kit.landmarks(plan, w, r)), 2)

    def test_rising_upper_plane_has_closed_returns(self):
        plan, w, roof = kit.prototype()
        m = {"boxes": []}
        kit.decorate(m, plan, w, roof | {"upper": -0.15})
        side = [b for b in m["boxes"] if b[6] == plan["brick"]]
        self.assertGreater(max(b[1] for b in side), roof["height"] + 0.4)
        self.assertTrue(all(b[5] > 0 for b in side))

    def test_abstains_when_uncalibrated(self):
        plan, w, _ = kit.prototype()
        self.assertIsNone(kit.fit(plan, w, []))

    def test_incomplete_roof(self):
        plan, w, r = kit.prototype()
        with self.assertRaises(ValueError):
            kit.decorate({"boxes": []}, plan, w, r | {"break": -2})
        with self.assertRaises(ValueError):
            kit.decorate({"boxes": []}, plan, w, r | {"fall": 0})
        with self.assertRaises(ValueError):
            kit.decorate({"boxes": []}, plan, w, r | {"height": float("nan")})

    def test_working_views(self):
        import json
        from pathlib import Path

        import cv2

        from neighbourhood import block_avenue

        root = Path(__file__).resolve().parents[1] / "runs/assemblies/architect/avenue"
        if not (root / "source.json").exists():
            self.skipTest("Local working views required")
        views = json.loads((root / "source.json").read_bytes())
        rows = block_avenue.frozen()
        from neighbourhood.block_grade import LAS

        targets = root.parents[2] / "blocks-dense/targets.json"
        if not LAS.exists() or not targets.exists():
            self.skipTest("Municipal point cloud and wall anchors required")
        faces = [
            f
            for f in json.loads(targets.read_bytes())
            if f["address"] in {views[k]["name"] for k in ("7410", "7394")}
        ]
        survey = kit.surveys(faces)
        self.assertEqual(len(survey), 2)
        for k in ("7410", "7394"):
            profile = survey[views[k]["name"]]
            plan = rows[k]["first"] | rows[k]["changes"]
            v = views[k]["views"]
            for i, view in enumerate(v):
                view["image"] = cv2.imread(str(root / f"{k}-{i}.jpg"))
            v[0]["roofProfile"] = profile
            result = kit.fit(plan, rows[k]["width"], v)
            if k == "7394":
                self.assertIsNone(result)
            else:
                self.assertIsNotNone(result)
                self.assertTrue(1.68 < result["drop"] < 1.99)
                self.assertTrue(7.7 < result["height"] < 8)
                v[1]["image"] *= 0
                self.assertIsNone(kit.fit(plan, rows[k]["width"], v))
