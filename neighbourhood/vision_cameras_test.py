import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import cv2 as cv
import numpy as np

from neighbourhood.vision_cameras import rank


class CameraQuality(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.facade = np.full((520, 480, 3), 144, np.uint8)
        for y in (190, 300, 400):
            for x in (155, 230, 295):
                cv.rectangle(self.facade, (x, y), (x + 30, y + 55), (30, 30, 30), -1)

    def view(self, key, image, x=0):
        dest = self.root / f"{key}.png"
        self.assertTrue(cv.imwrite(str(dest), image))
        return {"id": key, "tall": str(dest), "x": x, "z": 10}

    def test_tilt_obstruction_darkness_and_flat_images_rank_below_clean_elevation(self):
        tilted = cv.warpAffine(
            self.facade, cv.getRotationMatrix2D((240, 260), 26, 1), (480, 520)
        )
        leaves = self.facade.copy()
        leaves[140:440, 115:355] = [38, 115, 44]
        views = [
            self.view("tilt", tilted),
            self.view("flat", np.full_like(tilted, 119)),
            self.view("leaves", leaves),
            self.view("dark", self.facade // 9),
            self.view("clean", self.facade),
        ]
        result = rank(views)
        self.assertEqual(result[0]["id"], "clean")
        self.assertEqual([x["tall"] for x in rank(views)], [x["tall"] for x in result])
        self.assertEqual(len(result), len(views))
        self.assertTrue(all(0 <= v["quality"] <= 1 for v in result))
        flags = {r["id"]: r["flags"] for r in result}
        self.assertIn("tilt", flags["tilt"])
        self.assertIn("dark", flags["dark"])
        self.assertIn("foliage", flags["leaves"])
        self.assertIn("low-detail", flags["flat"])
        self.assertFalse(flags["clean"])
        self.assertNotIn("flags", views[0])

    def test_ties_ignore_input_order_and_prefer_frontal(self):
        views = [
            self.view("c", self.facade, 14),
            self.view("b", self.facade),
            self.view("a", self.facade),
        ]
        self.assertEqual(rank(views), rank(views[::-1]))
        self.assertEqual([r["id"] for r in rank(views)], ["a", "b", "c"])
        self.assertEqual(rank([]), [])

    def test_misassigned_reserved_crop_is_rejected(self):
        with self.assertRaises(ValueError):
            rank([{"id": "r", "tall": "reserved/photo.jpg"}])
