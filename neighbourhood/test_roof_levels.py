import unittest

import numpy as np
import shapely as sh

from neighbourhood.roof_levels import cuts, fit, partition, score, world


class RoofLevels(unittest.TestCase):
    def setUp(self):
        self.footprint = sh.box(0, 0, 21, 12)
        self.lots = [sh.box(x, -2, x + 7, 14) for x in (0, 7, 14)]
        self.xy = np.indices((21, 12)).reshape(2, -1).T + 0.5

    def test_parcel_seams_leave_no_holes_or_condo_duplicates(self):
        lines = cuts(self.footprint, self.lots + self.lots[:1])
        self.assertEqual(len(lines), 2)
        parts = partition(self.footprint, lines)
        self.assertEqual(len(parts), 3)
        self.assertEqual(sum(p.area for p in parts), self.footprint.area)
        self.assertTrue(sh.union_all(parts).equals(self.footprint))

    def test_finds_one_step_and_ignores_small_variations_and_outliers(self):
        heights = np.where(self.xy[:, 0] < 7, 7.0, 10.0)
        heights[self.xy[:, 0] > 14] += 0.2
        heights[::21] = 19.0
        result = fit(self.footprint, self.lots, self.xy, heights)
        self.assertEqual(len(result), 2)
        self.assertEqual(min(h for p, h in result), 7.0)
        self.assertTrue(all(sh.contains_xy(p, 5, 5) == (h == 7) for p, h in result))
        self.assertFalse(
            fit(self.footprint, self.lots, self.xy, np.full(len(heights), 7.0))
        )

    def test_missing_heights_do_not_create_a_level(self):
        heights = np.where(self.xy[:, 0] < 7, np.nan, 10.0)
        self.assertFalse(fit(self.footprint, self.lots, self.xy, heights))

    def test_holdout_keeps_seam_points_on_the_flat_baseline(self):
        levels = [(sh.box(0, 0, 7, 12), 7.0), (sh.box(7, 0, 21, 12), 10.0)]
        marks = [(5, 5, 7.2), (7, 5, 7.2), (9, 5, 10.2)]
        flat, split = score(levels, marks, 10, 0.2)
        np.testing.assert_allclose(flat, [3, 3, 0])
        np.testing.assert_allclose(split, [0, 3, 0])

    def test_courtyard_and_north_sign(self):
        g = world([[[1, 0], [9, 0], [9, 9], [1, 9]], [[3, 3], [3, 5], [5, 5], [5, 3]]])
        self.assertEqual(g.area, 68)
        self.assertEqual(g.bounds, (295301, 5044991, 295309, 5045000))
