import unittest

from affine import Affine
import numpy as np
import rasterio
import shapely as sh

from neighbourhood import elevation as e


class ElevationTest(unittest.TestCase):
    def test_crop_covers_entire_district_and_is_aligned(self):
        with rasterio.open("runs/lidar/quebec.jp2") as src, rasterio.open(
            "data/ground.tif"
        ) as target:
            x0, y0, x1, y1 = e.covering_window(src, target.bounds)
            self.assertTrue(all(n % 2 == 0 for n in (x0, y0, x1, y1)))
            a = src.transform @ Affine.translation(x0, y0) @ Affine.scale(2)
            self.assertAlmostEqual(a.a, 0.4)
            crop = rasterio.transform.array_bounds((y1 - y0) // 2, (x1 - x0) // 2, a)
            self.assertTrue(sh.box(*crop).covers(sh.box(*target.bounds)))
            self.assertTrue(sh.box(*src.bounds).covers(sh.box(*crop)))

    def test_holdout_excludes_every_spot_from_same_roof(self):
        folds = e.fold_ids(np.arange(1, 4129))
        self.assertEqual(set(folds), set(range(5)))
        self.assertTrue(np.array_equal(folds[::-1], e.fold_ids(np.arange(4128, 0, -1))))

    def test_vegetation_and_outliers_do_not_raise_wall(self):
        h = np.array([7.1] * 80 + [14.0] * 13 + [3.0] * 5 + [np.nan, 60])
        estimate = e.surface_height(h)
        self.assertAlmostEqual(estimate[0], 7.1, places=1)

    def test_green_and_shadow_rejected_for_roof_colour(self):
        patch = np.array(
            [[45, 119, 50]] * 20 + [[10, 9, 8]] * 20 + [[107, 109, 116]] * 30
        )
        self.assertEqual(e.roof_colour(patch)[0], "#6b6d74")

    def test_sparse_height_and_unobserved_colours_are_explicit(self):
        self.assertIsNone(e.surface_height(np.array([np.nan, 0.7, 0.5]))[0])
        self.assertIsNone(e.roof_colour(np.array([[9, 14, 12], [19, 96, 16]]))[0])

    def test_reference_marks_only_verify_unseen_buildings(self):
        ids = np.arange(100)
        groups = e.fold_ids(ids)
        refs = np.full(len(ids), 10.0)
        grid = np.full(len(ids), 9.6)
        values = e.calibration(groups, refs, grid)
        refs[groups == 0] = 22.0
        repeated = e.calibration(groups, refs, grid)
        self.assertAlmostEqual(values[0], repeated[0])
        self.assertAlmostEqual(values[0], 0.4)

    def test_high_confidence_requires_multiple_layers(self):
        height, source, confidence, flags = e.decide(
            8.0, 8.1, 100, 15, 0.18, 0.14, 0.15
        )
        self.assertAlmostEqual(height, 8.1, delta=0.1)
        self.assertEqual(confidence, "high")
        self.assertEqual(flags, [])
        _, _, confidence, flags = e.decide(8.0, 11.0, 100, 15, 0.18, 0.14, 0.15)
        self.assertEqual(confidence, "low")
        self.assertIn("elevation conflict", flags)
        _, _, confidence, flags = e.decide(None, None, 0, 0, None, None, None)
        self.assertEqual(confidence, "low")

    def test_masked_ground_and_roof_pixels_do_not_leak(self):
        values = np.arange(100).reshape(10, 10)
        pixel = Affine.translation(10, 10) @ Affine.scale(1, -1)
        geom = sh.box(10, 0, 12, 2)
        samples = e.sample(geom, pixel, values)
        self.assertEqual(sorted(samples.tolist()), [80, 81, 90, 91])

    def test_priority_stops_group_conflicts_visible_from_sidewalks(self):
        roofs = {
            "11": {"xy": [0, 0], "flags": ["elevation conflict"], "area": 120},
            "12": {"xy": [30, 0], "flags": ["mixed elevations"], "area": 200},
            "13": {"xy": [350, 0], "flags": ["mixed elevations"], "area": 200},
            "14": {"xy": [60, 0], "flags": ["sparse LiDAR"], "area": 10},
            "15": {"xy": [90, 150], "flags": ["elevation conflict"], "area": 200},
            "16": {"xy": [100, 0], "flags": [], "area": 200},
        }
        sidewalk = sh.box(-50, 12, 400, 14)
        stops = e.priority_stops(roofs, [sidewalk])
        self.assertEqual([s["roofs"] for s in stops], ["11 12", "13"])
        self.assertTrue(all(sidewalk.covers(sh.Point(s["x"], s["y"])) for s in stops))

    def test_coverage_separates_area_and_roof_counts(self):
        roofs = {
            "1": {
                "area": 90,
                "confidence": "high",
                "colorSource": "aerial",
                "source": "spot",
            },
            "2": {
                "area": 10,
                "confidence": "low",
                "colorSource": "fallback",
                "source": "unobserved",
            },
        }
        metrics = e.coverage(roofs)
        self.assertEqual(metrics["confidence"], {"high": 1, "low": 1})
        self.assertAlmostEqual(metrics["area_share"]["source"]["spot"], 0.9)
        self.assertAlmostEqual(metrics["area_share"]["colorSource"]["fallback"], 0.1)

    def test_estimates_off_center_ridge_under_outliers(self):
        roof = sh.box(295300, 5045000, 295314, 5045010)
        x, y = np.meshgrid(np.arange(14) + 0.5, np.arange(10) + 0.5)
        heights = np.maximum(3.2, 7.35 - 0.72 * abs(x - 8))
        heights[2:5, 3:5] = 12
        xy = np.column_stack([x.ravel() + 295300, y.ravel() + 5045000])
        model = e.pitched_roof(roof, xy, heights.ravel())
        self.assertAlmostEqual(model["ridge"], 7.35, delta=0.35)
        self.assertAlmostEqual(model["eave"], 3.2, delta=0.75)
        self.assertAlmostEqual(model["slope"], 0.72, delta=0.15)
        self.assertAlmostEqual(model["center"][0], 8.0, delta=0.5)
        self.assertAlmostEqual(abs(model["axis"][0]), 1.0, delta=0.005)
        self.assertLess(model["heldout"], model["flat"] * 0.5)

    def test_rejects_flat_and_two_step_roofs(self):
        roof = sh.box(0, 0, 16, 12)
        x, y = np.meshgrid(np.arange(16) + 0.5, np.arange(12) + 0.5)
        xy = np.column_stack([x.ravel(), y.ravel()])
        for h in [x * 0 + 7.0, np.where(x < 6.0, 4.0, 8.0)]:
            self.assertIsNone(e.pitched_roof(roof, xy, h.ravel()))

    def test_ridge_comparison_uses_only_agreed_reference_set(self):
        rows = [dict(id=i, spot=7.0, lidar=6.4) for i in range(1, 26)]
        rows[0]["spot"] = None
        rows[1]["lidar"] = 4.0
        rows[2]["lidar"] = 5.0
        pitched = {"1": {"ridge": 5.0}, "2": {"ridge": 7.2}, "3": {"ridge": 7.4}}
        result = e.evaluate(rows, pitched)
        self.assertEqual(result["ridge"]["n"], 2)
        self.assertAlmostEqual(result["ridge"]["mae"], 0.3)
        self.assertAlmostEqual(result["same_roofs_flat"]["mae"], 1.9)
        self.assertEqual(result["combined"]["n"], 24)
