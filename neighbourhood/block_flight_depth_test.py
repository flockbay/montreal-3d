import json
import unittest
from pathlib import Path

from neighbourhood import block_flight_depth as depth


class MultiView(unittest.TestCase):
    def test_repeated_camera_does_not_establish_parallax(self):
        hit = next(
            x
            for x in json.loads(Path("runs/blocks-flights/dense.json").read_bytes())
            if x["address"].startswith("7410–7412 ")
        )
        self.assertIsNone(
            depth.fit([hit, hit, hit], depth.scene("dense")[hit["address"]])
        )

    def test_predict_slope_at_unseen_camera(self):
        fits = depth.reconstruct("dense")
        name = "7410–7412 avenue De Chateaubriand"
        model = fits[name]
        self.assertGreaterEqual(model["support"], 3)
        self.assertGreater(model["depth"], 0)
        self.assertLess(model["depth"], 2.3)
        seen = depth.scene("audit")
        observed = next(
            x
            for x in json.loads(Path("runs/blocks-flights/audit.json").read_bytes())
            if x["address"] == name
        )
        self.assertLess(
            depth.error(model, seen[name], observed),
            depth.error(model, seen[name], observed, flat=True),
        )
        with self.assertRaises(ValueError):
            depth.error(
                model,
                depth.scene("dense")[name],
                next(
                    x
                    for x in json.loads(
                        Path("runs/blocks-flights/dense.json").read_bytes()
                    )
                    if x["address"] == name
                ),
            )

    def test_oblique_projection_and_landing_support(self):
        name = "7410–7412 avenue De Chateaubriand"
        model = depth.reconstruct("dense")[name]
        wall = depth.scene("dense")[name]
        cam = wall["cameras"][model["ids"][0]]
        x, y = depth.project(cam, cam[0], cam[1], 1.1)
        self.assertAlmostEqual(x, cam[0])
        self.assertAlmostEqual(y, cam[1])
        with self.assertRaises(ValueError):
            depth.project(cam, 3, 2, cam[2])
        crops = json.loads(Path("runs/blocks-dense/crops.json").read_bytes())
        views = [r for r in crops if r["address"] == name]
        best = depth.landing(model, wall, views)
        self.assertIsNotNone(best)
        self.assertTrue(2.8 < best["y"] < 5)
        self.assertTrue(0 < best["x"] < wall["width"])
        self.assertGreaterEqual(best["views"], 3)
        self.assertIsNone(depth.landing(model, wall, views[:1]))

    def test_flight_fit_rejects_repeated_fragments_from_one_view(self):
        name = "7410–7412 avenue De Chateaubriand"
        hits = [
            r
            for r in json.loads(Path("runs/blocks-flights/dense.json").read_bytes())
            if r["address"] == name
        ]
        self.assertIsNone(depth.fit(hits + hits, depth.scene("dense")[name]))

    def test_monitor_landing_on_reserved_views(self):
        report = depth.comparison()
        name = "7410–7412 avenue De Chateaubriand"
        tests = report[name]["points"]
        self.assertEqual(len(tests), 2)
        self.assertEqual(sum(len(r["points"]) for r in report.values()), 5)
        self.assertTrue(
            all(r["camera"] not in report[name]["fit"]["ids"] for r in tests)
        )
        self.assertEqual(len(report["7406–7410 rue Saint-Denis"]["points"]), 0)
        self.assertTrue(
            any(not r["agrees"] for row in report.values() for r in row["lines"])
        )

    def test_an_observation_used_only_for_the_slab_is_still_a_fit_view(self):
        name = "7410–7412 avenue De Chateaubriand"
        crop = next(
            r
            for r in json.loads(Path("runs/blocks-dense/crops.json").read_bytes())
            if r["address"] == name
        )
        with self.assertRaisesRegex(ValueError, "Shared"):
            depth.comparison(
                [{"address": name, "camera": crop["id"], "point": [0.3, 0.4]}]
            )

    def test_projection_needs_an_inclined_edge_under_the_landing(self):
        import cv2 as cv
        import numpy as np

        wall = {"width": 8, "height": 8, "cameras": {"pic": (4, 2, 12)}}
        row = {"id": "pic"}
        entry = {
            "fit": {"depth": 2, "slope": 1, "intercept": 0, "flat": 1},
            "landing": {"x": 4, "y": 4},
        }
        # (4,4) and (2,2) map to (4,4.4) and (1.6,2) in the rectified photo.
        gray = np.full((400, 400), 120, dtype=np.uint8)
        mask = np.ones_like(gray)
        self.assertEqual(depth.support(gray, mask, wall, row, entry), 0)
        cv.line(gray, (200, 180), (80, 300), 255, 3)
        self.assertGreater(depth.support(gray, mask, wall, row, entry), 0.85)
        self.assertEqual(depth.support(gray, mask, wall, row, entry, flat=True), 0)
        self.assertEqual(depth.support(gray, mask * 0, wall, row, entry), 0)

    def test_no_slab_when_no_visible_response(self):
        import tempfile

        import cv2 as cv
        import numpy as np

        with tempfile.TemporaryDirectory() as work:
            f = Path(work) / "plain.png"
            cv.imwrite(str(f), np.ones((200, 200), dtype=np.uint8))
            rows = [
                {"file": str(f), "mask": str(f), "cosine": 1, "building": 1, "id": i}
                for i in range(3)
            ]
            wall = {
                "width": 8,
                "height": 8,
                "cameras": {i: (i + 3, 2, 12) for i in range(3)},
            }
            model = {"high": 3.5, "slope": 1, "intercept": 0, "depth": 1}
            self.assertIsNone(depth.landing(model, wall, rows))
