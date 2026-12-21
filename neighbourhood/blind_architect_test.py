import json
import tempfile
import unittest
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import blind_architect as architect
from neighbourhood import block_architect


class BlindArchitectTest(unittest.TestCase):
    def elevation(self, directory, openings):
        image = np.full((520, 480, 3), (91, 100, 155), np.uint8)
        for x, head, width, height in openings:
            left, top = round(240 + x * 30), round(476 - head * 30)
            right, bottom = left + round(width * 30), top + round(height * 30)
            cv.rectangle(image, (left, top), (right, bottom), (42, 39, 38), -1)
            cv.rectangle(image, (left, top), (right, bottom), (229, 222, 225), 2)
        views = []
        for i in range(2):
            path = Path(directory) / f"training-{i}.jpg"
            self.assertTrue(cv.imwrite(str(path), image))
            views.append(dict(id=str(i), tall=str(path), x=i * 3, z=11, h=2))
        return dict(height=7, width=8, views=views)

    def test_unequal_floors_and_entry(self):
        openings = [
            (-3.3, 6, 1.2, 1.5),
            (1.5, 6, 1.7, 1.5),
            (-3.3, 3, 1.2, 1.5),
            (-0.6, 3, 1, 2.3),
            (1.5, 3, 1.7, 1.5),
        ]
        with tempfile.TemporaryDirectory() as directory:
            row = self.elevation(directory, openings)
            result = architect.infer(row)
            self.assertEqual(
                result, architect.infer({**row, "reserved": None, "name": "hidden"})
            )
        self.assertEqual(result["evidence"], ["0", "1"])
        self.assertTrue(0 < result["confidence"] <= 1)
        self.assertTrue(1 <= len(result["alternatives"]) <= 2)
        json.dumps(result, allow_nan=False)
        for plan in [result["plan"], *result["alternatives"]]:
            model = block_architect.construct(plan, 8)
            self.assertTrue(all(min(b[3:6]) > 0 for b in model["boxes"]))
            self.assertNotIn("flight", plan)
            self.assertNotIn("ramp", plan)
        model = block_architect.construct(result["plan"], 8)
        self.assertEqual(
            [p["kind"] for p in model["panels"]],
            [
                "window",
                "window",
                "window",
                "door",
                "window",
            ],
        )
        for p, (x, y, width, height) in zip(model["panels"], openings, strict=True):
            self.assertAlmostEqual(p["u"], -x - width / 2, delta=0.2)
            self.assertAlmostEqual(p["y"], y - height / 2, delta=0.3)
            self.assertAlmostEqual(p["w"], width, delta=0.25)

    def test_third_storey_and_balcony_without_exterior_stair(self):
        with tempfile.TemporaryDirectory() as directory:
            pairs = [(x, y, 1, 1.5) for x in (-3, 2) for y in (3, 6, 9)]
            row = self.elevation(directory, pairs + [(-0.5, 6, 1, 2.2)])
            for view in row["views"]:
                image = cv.imread(view["tall"])
                for y in (476 - 113, 476 - 143):
                    cv.line(image, (192, y), (288, y), (25, 25, 25), 3)
                self.assertTrue(cv.imwrite(view["tall"], image))
            plan = architect.infer(row)["plan"]
        self.assertEqual(len(plan["openings"]), 7)
        self.assertEqual(len(plan["decks"]), 1)
        self.assertNotIn("entry", plan)
        self.assertNotIn("flight", plan)
        panels = block_architect.construct(plan, 8)["panels"]
        self.assertEqual([p["kind"] for p in panels].count("door"), 1)
        self.assertAlmostEqual(panels[3]["y"], 4.9, delta=0.25)

    def test_blank_wall_is_uncertain(self):
        with tempfile.TemporaryDirectory() as directory:
            result = architect.infer(self.elevation(directory, []))
        self.assertEqual(result["plan"]["openings"], [])
        self.assertLess(result["confidence"], 0.25)
        self.assertTrue(result["notes"])
