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
            views.append({"id": str(i), "tall": str(path), "x": i * 3, "z": 11, "h": 2})
        return {"height": 7, "width": 8, "views": views}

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

    def test_only_add_flight_for_consistent_tread_evidence(self):
        views = [{"x": x, "h": 2.4, "z": 16} for x in (-2, 2)]
        plan = {"decks": [[360, 780, 500, 1.36, "plain"]]}
        photos = []
        for view in views:
            image = np.full((340, 240, 3), 120, np.uint8)
            for i in range(20):
                depth = 1.36 + i * 0.2
                camera = 120 + view["x"] * 30
                x = round(camera + (63 - camera) * 16 / (16 - depth))
                y = round(268 + (-36 + i * 5.4) * 16 / (16 - depth))
                cv.line(image, (x - 13, y), (x + 13, y), (12, 12, 12), 2)
            photos.append(image)
        architect.stairs(plan, photos[:1], views[:1])
        self.assertNotIn("flight", plan)
        architect.stairs(plan, photos, views)
        self.assertEqual(plan["decks"][0][-1], "access")
        self.assertEqual(plan["flight"][2][0][1:], [500, 136])
        self.assertEqual(plan["flight"][2][-1][1], 860)
        self.assertAlmostEqual(plan["flight"][2][0][0], 410, delta=20)

    def test_blank_wall_is_uncertain(self):
        with tempfile.TemporaryDirectory() as directory:
            result = architect.infer(self.elevation(directory, []))
        self.assertEqual(result["plan"]["openings"], [])
        self.assertLess(result["confidence"], 0.25)
        self.assertTrue(result["notes"])
