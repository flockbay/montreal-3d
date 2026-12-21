import unittest

import numpy as np

from neighbourhood import kit_flank


class FlankTests(unittest.TestCase):
    def test_transom_flanking_window_moves_the_window_inward(self):
        h = np.zeros((340, 300), np.float32)
        v = h.copy()
        v[145:204, [55, 77, 91, 117]] = 1
        h[145, 55:78] = 1
        h[145, 91:118] = 1
        h[191, 91:118] = 1
        self.assertFalse(kit_flank.side(v, h, 145, 1, 50, 142))
        h[153, 55:78] = 1
        door, sash = kit_flank.side(v, h, 145, 1, 50, 142)
        self.assertAlmostEqual(door, 66, delta=2)
        self.assertAlmostEqual(sash, 104, delta=2)
        self.assertEqual(
            kit_flank.side(v[:, ::-1], h[:, ::-1], 145, -1, 249, 157),
            (299 - door, 299 - sash),
        )

    def test_repeat_detection_needs_both_jambs_in_several_views(self):
        h = np.zeros((340, 300), np.float32)
        v = h.copy()
        h[64, 130:152] = 1
        v[59:115, 130] = 1
        self.assertFalse(kit_flank.portal(v, h, 60, 142))
        v[59:115, 152] = 1
        self.assertAlmostEqual(kit_flank.portal(v, h, 60, 142), 141, delta=2)

    def test_path_must_start_at_the_side_door_and_end_before_the_sidewalk(self):
        deck = [410, 720, 430, 1.24, "plain"]
        path = kit_flank.path(deck, 270, 800, 510, 35)
        self.assertEqual(path[2][0], [270, 430, 124])
        self.assertEqual(path[2][-1], [305, 800, 510])
        self.assertIsNone(kit_flank.path(deck, 270, 800, 275, 0))
        self.assertIsNone(kit_flank.path(deck, 270, 825, 890, 0))

    def test_threshold_requires_vertical_drop_on_multiple_views(self):
        images = np.full((5, 340, 300, 3), 110, np.uint8)
        images[0, 289:, 110:161] = 23
        self.assertIsNone(kit_flank.threshold(images, 130, 230))
        images[1:4, 289:, 110:161] = 23
        self.assertAlmostEqual(kit_flank.threshold(images, 130, 230), 289, delta=1)
