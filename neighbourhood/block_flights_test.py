"""Check exterior flight cues on geometry, occlusion and municipal images."""

import json
import unittest
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_flights as bf


class Flights(unittest.TestCase):
    def test_repeated_pickets_with_diagonal_stringer(self):
        wall = np.full((480, 560), 130, np.uint8)
        visible = np.ones_like(wall, bool)
        for y in [180, 246]:
            cv.line(wall, (90, y), (330, y + 177), 25, 3)
        self.assertFalse(bf.detect(wall, visible, 60))
        for x in range(91, 330, 10):
            y = round(180 + (x - 90) * 177 / 240)
            cv.line(wall, (x, y), (x, y + 66), 55, 2)
        hits = bf.detect(wall, visible, 60)
        self.assertTrue(hits)
        self.assertEqual(hits[0]["rise"], "left")
        self.assertEqual(bf.detect(cv.flip(wall, 1), visible, 60)[0]["rise"], "right")
        self.assertFalse(bf.detect(wall, ~visible, 60))

    def test_no_detection_on_horizontal_balcony(self):
        wall = np.full((480, 560), 125, np.uint8)
        for y in (260, 330):
            cv.line(wall, (30, y), (420, y), 25, 3)
        for x in range(30, 420, 10):
            cv.line(wall, (x, 260), (x, 330), 50, 2)
        self.assertFalse(bf.detect(wall, np.ones_like(wall, bool), 60))

    def test_henri_julien_white_flight(self):
        rows = json.loads(Path("runs/blocks-dense/crops.json").read_text())
        candidates = [
            r
            for r in rows
            if r["address"].startswith("7345") and r["address"].endswith("Henri-Julien")
        ]
        self.assertTrue(candidates)
        self.assertTrue(
            any(hit["rise"] == "right" for row in candidates for hit in bf.process(row))
        )

    def test_front_flight_needs_sloping_side_support(self):
        wall = np.full((480, 560), 115, np.uint8)
        visible = np.ones_like(wall, bool)
        for i in range(10):
            x, y = 96 + 4 * i, 253 + 13 * i
            cv.line(wall, (x, y), (x + 67, y), 225, 3)
        self.assertFalse(bf.detect(wall, visible, 60))
        cv.line(wall, (92, 240), (138, 389), 234, 4)
        hits = bf.detect(wall, visible, 60)
        self.assertTrue(hits)
        self.assertEqual(hits[0]["cue"], "treads")
        self.assertGreaterEqual(hits[0]["repeat"], 6)
        self.assertFalse(bf.detect(wall, ~visible, 60))

    def test_pose_conflict_and_disjoint_validation(self):
        a = {
            "address": "range",
            "id": "first",
            "rise": "left",
            "cue": "pickets",
            "score": 7.1,
            "top": [0.2, 0.3],
            "bottom": [0.4, 0.5],
        }
        b = {**a, "id": "second", "rise": "right"}
        c = {**a, "id": "third"}
        with self.assertRaises(ValueError):
            bf.compare([a], [a], {"first"}, {"first"})
        result = bf.compare([a, b], [c], {"first", "second"}, {"third"})
        self.assertEqual(result["both"], 1)
        self.assertEqual(result["fit_conflicts"], 1)
        self.assertEqual(result["same_rise"], 0)
        agreed = bf.compare([a], [c], {"first"}, {"third"})
        self.assertEqual(agreed["same_rise"], 1)

    def test_interrupted_parallel_edges(self):
        wall = np.full((480, 560), 130, np.uint8)
        for y in [180, 246]:
            for x in range(90, 318, 34):
                cv.line(
                    wall,
                    (x, y + round((x - 90) * 0.74)),
                    (x + 26, y + round((x - 90 + 26) * 0.74)),
                    25,
                    2,
                )
        for x in range(91, 330, 10):
            y = round(180 + (x - 90) * 0.74)
            cv.line(wall, (x, y), (x, y + 66), 55, 2)
        self.assertTrue(bf.detect(wall, np.ones_like(wall, bool), 60))

    def test_multiple_transforms_of_one_camera_count_once(self):
        first = {
            "address": "a",
            "id": "1",
            "rise": "right",
            "cue": "pickets",
            "score": 6,
        }
        result = bf.by_address([first, {**first, "score": 5}])
        self.assertEqual(result["a"]["support"], 1)

    def test_mismatched_masks(self):
        import tempfile

        with tempfile.TemporaryDirectory() as tmp:
            im, mask = Path(tmp) / "im.jpg", Path(tmp) / "mask.png"
            cv.imwrite(str(im), np.zeros((124, 120, 3), np.uint8))
            cv.imwrite(str(mask), np.ones((215, 210), np.uint8))
            self.assertEqual(
                bf.process(
                    {
                        "file": str(im),
                        "mask": str(mask),
                        "cosine": 1,
                        "building": 0.9,
                        "width": 8,
                    }
                ),
                [],
            )

    def test_reject_stale_detections(self):
        stale = {
            "address": "a",
            "id": "other",
            "rise": "right",
            "cue": "pickets",
            "score": 5,
        }
        with self.assertRaisesRegex(ValueError, "Unexpected panorama"):
            bf.compare([stale], [], {"first"}, {"other"})

    def test_compare_reports_photo_agreement_and_location_difference(self):
        first = {
            "address": "a",
            "id": "1",
            "rise": "right",
            "cue": "pickets",
            "score": 5,
            "top": [0.5, 0.4],
            "bottom": [0.2, 0.7],
        }
        second = {**first, "id": "2"}
        third = {**first, "id": "3", "top": [0.7, 0.45], "bottom": [0.4, 0.75]}
        report = bf.compare([first, second], [third], {"1", "2"}, {"3"})
        self.assertEqual(report["repeated_rise"], ["a"])
        self.assertEqual(report["center_displacement"], {"a": {"x": 0.2, "y": 0.05}})
        report = bf.compare(
            [first, {**second, "rise": "front"}], [third], {"1", "2"}, {"3"}
        )
        self.assertFalse(report["repeated_rise"])
        self.assertFalse(report["center_displacement"])
