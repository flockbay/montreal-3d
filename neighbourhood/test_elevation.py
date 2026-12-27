from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from affine import Affine
import numpy as np
import rasterio
import shapely as sh

from neighbourhood import elevation as e


class ElevationTest(unittest.TestCase):
    def test_the_picture_of_the_roofs_comes_from_the_photo_of_the_area(self):
        with TemporaryDirectory() as folder:
            photo, ground, dest = (Path(folder) / f"{n}.tif" for n in ("photo", "ground", "aerial"))
            shades = np.add.outer(np.arange(500), np.arange(600)).astype("uint8")
            look = dict(driver="GTiff", crs="EPSG:2950")
            with rasterio.open(photo, "w", width=600, height=500, count=3, dtype="uint8", transform=Affine(0.2, 0, 1000, 0, -0.2, 2000), **look) as out:
                out.write(np.stack([shades, shades, shades // 2]))
            with rasterio.open(ground, "w", width=50, height=40, count=1, dtype="float32", transform=Affine(1, 0, 1020.3, 0, -1, 1980.7), **look) as out:
                out.write(np.zeros((1, 40, 50), "f"))
            e.extract_aerial(dest, photo, ground)
            with rasterio.open(dest) as found, rasterio.open(ground) as area:
                self.assertEqual(found.res, (0.4, 0.4))
                self.assertTrue(sh.box(*found.bounds).covers(sh.box(*area.bounds)))
                x, y = 1040.2, 1959.8
                row, col = found.index(x, y)
                with rasterio.open(photo) as src:
                    v, u = src.index(x, y)
                    wanted = src.read(1)[v // 2 * 2 : v // 2 * 2 + 2, u // 2 * 2 : u // 2 * 2 + 2].mean()
                self.assertAlmostEqual(found.read(1)[row, col], wanted, delta=1)

    def test_a_photo_that_misses_a_part_of_the_area_is_refused(self):
        with TemporaryDirectory() as folder:
            photo, ground = (Path(folder) / f"{n}.tif" for n in ("photo", "ground"))
            for path, left in ((photo, 1000), (ground, 990)):
                with rasterio.open(path, "w", driver="GTiff", crs="EPSG:2950", width=40, height=40, count=1, dtype="uint8", transform=Affine(1, 0, left, 0, -1, 2000)) as out:
                    out.write(np.zeros((1, 40, 40), "uint8"))
            with self.assertRaisesRegex(ValueError, "does not cover"):
                e.extract_aerial(Path(folder) / "aerial.tif", photo, ground)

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
