import unittest
from unittest.mock import patch

from neighbourhood import markings as m
from neighbourhood.district import layer
import numpy as np


class MarkingsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # The crossings of the pilot alone, whether or not a neighbour's are there beside them.
        cls.enterClassContext(patch.object(m, "in_view", layer))
        m.pavements.cache_clear()
        m.junctions.cache_clear()
        cls.junctions = {e["ids"][0]: e for e in m.crossings()}
        m.crop([cls.junctions[i] for i in (509, 609, 229, 343, 344)])

    def test_joined_intersections_keep_their_source_ids(self):
        points = m.crossings()
        self.assertEqual(len(points), 375)
        self.assertEqual(sum(len(p["ids"]) for p in points), 1335)

    def test_pixel_center_positions_against_source_grid(self):
        from rasterio import open

        with open("runs/lidar/quebec.jp2") as src:
            entry = m.crossings()[0]
            self.assertEqual(
                m.point(entry, 0, 0),
                tuple(round(float(a), 3) for a in src.xy(entry["row"], entry["col"])),
            )
            self.assertLess(
                np.linalg.norm(np.subtract(m.point(entry, 120, 120), entry["center"])),
                0.15,
            )

    def test_individual_white_bars_must_form_a_row(self):
        img = np.full((240, 240, 3), 90, np.uint8)
        for i in range(9):
            img[58:70, 90 + i * 5 : 92 + i * 5] = 185
        img[58:70, 145:147] = 200
        groups = m.zebras(img, np.ones((240, 240), np.uint8))
        self.assertEqual(len(groups), 1)
        self.assertEqual(len(groups[0]), 9)
        self.assertEqual(m.zebras(img, np.zeros((240, 240), np.uint8)), [])

    def test_single_lane_stripe_is_not_a_parallel_crossing(self):
        img = np.full((240, 240, 3), 90, np.uint8)
        img[62:64, 80:160] = 165
        mask = np.ones((240, 240), np.uint8)
        self.assertEqual(m.parallel(img, mask), [])
        img[76:78, 80:160] = 173
        self.assertEqual(len(m.parallel(img, mask)), 1)
        self.assertEqual(m.parallel(img, np.zeros_like(mask)), [])

    def test_real_junctions_when_crops_are_available(self):
        for i, method in [(509, m.zebras), (609, m.parallel)]:
            p = self.junctions[i]
            image = m.cv.imread(str(m.photo(p)))
            found = method(image, m.road_mask(p))
            self.assertGreaterEqual(len(found), 2)
            self.assertLessEqual(len(found), 4)

    def test_parallel_expressway_lanes_do_not_become_crosswalks(self):
        p = self.junctions[229]
        self.assertEqual(m.measure(p), [])

    def test_export_contains_only_observed_strokes(self):
        p = self.junctions[509]
        found = m.measure(p)
        self.assertGreaterEqual(sum(len(r["lines"]) for r in found), 38)
        for r in found:
            self.assertEqual(r["kind"], "zebra")
            for x, z, u, v, w in r["lines"]:
                self.assertLess(
                    np.hypot(x - p["center"][0] + 295300, z + p["center"][1] - 5045000),
                    34,
                )
                self.assertGreater(np.hypot(u - x, v - z), 1.6)
                self.assertLess(w, 0.8)

    def test_partial_views_of_the_same_line_are_deduplicated(self):
        for fid, expected in [(343, 3), (344, 2)]:
            e = self.junctions[fid]
            self.assertEqual(len(m.measure(e)), expected)

    def test_road_check_uses_world_coordinates(self):
        groups = m.measure(self.junctions[509])
        report = m.road_agreement(groups)
        self.assertGreater(report["mean_fraction"], 0.98)
        self.assertGreater(report["min_fraction"], 0.9)
        self.assertIsNone(m.road_agreement([]))
