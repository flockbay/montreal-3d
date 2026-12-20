"""Checks for municipal crop evidence, including a real Drolet view."""

import json
import unittest
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_features as bf


class Features(unittest.TestCase):
    def setUp(self):
        self.rgb = np.full((128, 128, 3), (145, 75, 63), np.uint8)
        self.mask = np.zeros((128, 128, 6), np.float32)
        self.mask[:, :, 1] = 1
        self.labels = np.ones((128, 128), np.uint8)

    def view(self, key="0", shift=0):
        return bf.observe(
            key,
            np.roll(self.rgb, shift, axis=1),
            np.roll(self.mask, shift, axis=1),
            np.roll(self.labels, shift, axis=1),
            8,
            8,
            1.0,
        )

    def place(self):
        self.mask[18:50, 15:36, :] = [0, 0, 1, 0, 0, 0]
        self.mask[82:120, 75:92, :] = [0, 0, 0, 1, 0, 0]
        self.mask[48:62, 7:64, :] = [0, 0, 0, 0, 1, 0]

    def test_metric_geometry_and_adjoining_balcony(self):
        self.place()
        result = bf.combine([self.view()])
        rects = {box["kind"]: box for box in result["openings"]}
        self.assertEqual(set(rects), {"window", "door", "balcony"})
        door = rects["door"]
        self.assertAlmostEqual(door["x"], 75 / 128, delta=0.02)
        self.assertAlmostEqual(door["y"], 82 / 128, delta=0.02)
        self.assertAlmostEqual(door["w"], 17 / 128, delta=0.02)
        self.assertAlmostEqual(door["h"], 38 / 128, delta=0.02)
        self.assertEqual(door["support"], 1)

    def test_screen_out_foliage_and_sky(self):
        self.place()
        self.labels[:64] = 2
        self.rgb[:64] = [18, 160, 10]
        result = bf.combine([self.view()])
        self.assertEqual([o["kind"] for o in result["openings"]], ["door"])
        self.assertEqual(result["color"], "#914b3f")
        self.labels[64:] = 3
        result = bf.combine([self.view()])
        self.assertEqual(result["openings"], [])
        self.assertIsNone(result["color"])
        self.assertEqual(result["confidence"], 0.0)
        self.assertEqual(bf.combine([]), result)

    def test_repeated_geometry_support_and_conflict(self):
        self.place()
        first = self.view()
        second = self.view("1", shift=2)
        merged = bf.combine([first, second])
        self.assertGreater(merged["confidence"], bf.combine([first])["confidence"])
        self.assertEqual([o["support"] for o in merged["openings"]], [2, 2, 2])
        with self.assertRaises(ValueError):
            bf.combine([first, first])

    def test_drolet_archived_view(self):
        p = Path("runs/city-only/municipal/odd-002/860792009375719.jpg")
        probs = np.load(bf.mask_path(Path("runs/pairing/masks"), p)).astype("f") / 255
        rgb = cv.resize(cv.imread(str(p)), (128, 128))[:, :, ::-1]
        view = bf.observe("drolet", rgb, probs, self.labels, 12.8, 12.8, 1.0)
        result = bf.combine([view])
        self.assertIsNotNone(result["color"])
        self.assertGreaterEqual(
            sum(o["kind"] == "window" for o in result["openings"]), 2
        )
        self.assertTrue(
            any(
                o["x"] > 0.7 and o["y"] > 0.6 and o["kind"] == "door"
                for o in result["openings"]
            )
        )
        json.dumps(result, allow_nan=False)

    def test_score_surfaces_misaligned_openings(self):
        self.place()
        sample = self.view()
        self.assertGreater(bf.iou(bf.combine([sample]), sample), 0.95)
        self.assertLess(bf.iou(bf.combine([self.view(shift=30)]), sample), 0.1)
        self.labels[:] = 3
        self.assertIsNone(bf.iou(bf.combine([sample]), self.view()))

    def test_live_target_dimensions(self):
        work = Path("runs/blocks")
        target = json.loads((work / "targets.json").read_text())[0]
        result = bf.analyze([target], [], work)
        self.assertEqual(result[0][0]["address"], target["address"])
        self.assertEqual(result[0][0]["confidence"], 0.0)
        self.assertEqual(result[1], [])

    def test_trim_requires_visible_casing(self):
        self.place()
        self.rgb[18:49, 15:36] = [68, 84, 112]
        self.assertIsNone(bf.combine([self.view()])["trimColor"])
        for x in (15, 34):
            self.rgb[18:49, x : x + 2] = [235, 228, 218]
        self.assertEqual(bf.combine([self.view()])["trimColor"], "#ebe4da")
        self.labels[:64] = 2
        self.assertIsNone(bf.combine([self.view()])["trimColor"])

    def test_independent_images_only(self):
        self.place()
        model = {"address": "example", **bf.combine([self.view("train")])}
        with self.assertRaises(ValueError):
            bf.compare([model], {"another": [self.view("train")]})
        report = bf.compare(
            [model], {"example": [self.view("reserved"), self.view("other")]}
        )
        self.assertEqual(report["overlap"]["count"], 1)
        self.assertGreater(report["overlap"]["median"], 0.95)
        self.assertEqual(report["color_mae"]["median"], 0)
        self.assertEqual(report["repeats"]["door"]["matched"], 1)
        self.assertEqual(report["repeats"]["window"]["matched"], 1)

    def test_approximate_base_viewer(self):
        target = json.loads(Path("runs/blocks/targets.json").read_text())[6]
        generic = bf.tile(target, {"stories": 2})
        self.assertEqual(generic["color"], "#865c49")
        self.assertEqual(len(generic["openings"]), 2)
        self.assertAlmostEqual(generic["openings"][0]["w"], 112 / 192)
        self.assertAlmostEqual(generic["openings"][0]["x"], 40 / 192)

    def test_tile_scores_use_same_addresses(self):
        self.place()
        model = {"address": "example", **bf.combine([self.view("train")])}
        report = bf.compare(
            [model],
            {"example": [self.view("reserved")]},
            {"example": {"color": "#ffffff", "openings": []}},
        )
        self.assertEqual(report["tile_overlap"]["count"], report["overlap"]["count"])
        self.assertEqual(report["tile_overlap"]["median"], 0)
        self.assertGreater(report["tile_color_mae"]["median"], 99)

    def test_one_shared_color_is_fit_only(self):
        self.place()
        models = [
            {"address": str(i), "color": color, "views": [str(i)], "openings": []}
            for i, color in enumerate(["#000000", "#888888", "#ffffff"])
        ]
        report = bf.compare(models, {"0": [self.view("test")]})
        self.assertEqual(report["shared_color"], "#888888")
        self.assertEqual(report["shared_color_mae"], {"count": 1, "median": 47.67})
