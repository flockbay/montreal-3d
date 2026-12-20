import unittest

import numpy as np

from neighbourhood import block_features as bf
from neighbourhood import block_windows as windows


class ShiftedWindows(unittest.TestCase):
    def setUp(self):
        self.rows = [
            (28, 15),
            (50, 15),
            (76, 15),
            (103, 15),
            (28, 73),
            (76, 73),
            (103, 73),
        ]
        self.anchors = [
            {
                "x": x / 128,
                "y": y / 128,
                "w": 14 / 128,
                "h": 34 / 128,
                "kind": "window",
                "support": 3,
            }
            for x, y in self.rows
        ]
        self.extra = dict(self.anchors[0], x=11 / 128, support=1)

    def view(self, key, shift=0, hidden=False, extra=False):
        probs = np.zeros((128, 128, 6), np.float32)
        probs[:, :, 1] = 1
        labels = np.ones((128, 128), np.uint8)
        for x, y in self.rows + ([(11, 15)] if extra else []):
            probs[y : y + 34, x + shift : x + shift + 14] = [0, 0, 1, 0, 0, 0]
        if hidden:
            labels[:55, :26] = 0
        view = bf.observe(
            key, np.full((128, 128, 3), 110, np.uint8), probs, labels, 8, 8, 1
        )
        view["score"] = 0.3 if key == "c" else 0.9
        view["wall"] = probs[:, :, 1]
        return view

    def test_translated_row_folds_into_real_opening(self):
        views = [
            self.view("a"),
            self.view("b", 2),
            self.view("c", -17),
            self.view("d", 1),
        ]
        kept, removed = windows.resolve([*self.anchors, self.extra], views, 8, 8)
        self.assertEqual(kept, self.anchors)
        self.assertEqual(len(removed), 1)
        self.assertAlmostEqual(removed[0]["shift"], -17 / 16, places=2)

    def test_inconclusive_or_repeated_views_preserve_candidate(self):
        a = self.view("a")
        c = self.view("c", -17)
        for views in [
            [a, a, c],
            [a, self.view("b", hidden=True), c],
            [a, self.view("b"), self.view("c", extra=True)],
            [a, self.view("b", extra=True), c],
        ]:
            openings = [*self.anchors, self.extra]
            self.assertEqual(windows.resolve(openings, views, 8, 8), (openings, []))

    def test_weak_geometry_and_protected_openings(self):
        views = [self.view("a"), self.view("b"), self.view("c", -17)]
        for group in [
            [*self.anchors[:2], self.extra],
            [*self.anchors, dict(self.extra, kind="door")],
            [*self.anchors, dict(self.extra, support=2)],
        ]:
            self.assertEqual(windows.resolve(group, views, 8, 8), (group, []))

    def test_lower_quality_wall_views_cannot_overrule_clearer_source(self):
        views = [self.view("a"), self.view("b"), self.view("c", -17), self.view("d")]
        for v in views:
            v["score"] = 0.3 if v["key"] != "c" else 0.9
        group = [*self.anchors, self.extra]
        self.assertEqual(windows.resolve(group, views, 8, 8), (group, []))

    def test_trace_projects_both_corners_in_photo_coordinates(self):
        p = self.anchors[0]
        line = windows.trace(p, 8, 8, 8.5)
        self.assertEqual(line[0], line[-1])
        self.assertAlmostEqual(line[2][0] - line[0][0], 14 / 128 * 8 * 56)
        self.assertAlmostEqual(line[0][1], (0.5 + 15 / 128 * 8) * 56)
