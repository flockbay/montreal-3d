"""Evidence rules for door leaves and balcony railing paint."""

import unittest

import numpy as np

from neighbourhood import block_materials as bm


class Materials(unittest.TestCase):
    def setUp(self):
        self.rgb = np.full((96, 160, 3), (115, 99, 83), np.uint8)
        self.valid = np.ones((96, 160), bool)

    def test_lower_leaf_avoids_glazing_and_casing(self):
        self.rgb[1:-1] = [230, 226, 225]
        self.rgb[5:90, 14:146] = [143, 55, 35]
        self.rgb[8:57, 25:136] = [30, 65, 154]
        self.assertEqual(bm.leaf(self.rgb, self.valid), [143, 55, 35])
        self.valid[44:] = False
        self.assertIsNone(bm.leaf(self.rgb, self.valid))

    def test_bars_require_repeated_upright_contrast(self):
        self.assertIsNone(bm.railing(self.rgb, self.valid, 64))
        self.rgb[::9] = 238
        self.assertIsNone(bm.railing(self.rgb, self.valid, 64))
        self.rgb[:] = 65
        for i in range(10, 160, 10):
            self.rgb[:, i : i + 2] = [227, 221, 201]
        self.assertEqual(bm.railing(self.rgb, self.valid, 64), [227, 221, 201])
        self.valid[:, 25:] = False
        self.assertIsNone(bm.railing(self.rgb, self.valid, 64))

    def test_dark_and_light_do_not_average_to_grey(self):
        self.assertIsNone(bm.consensus([[208, 210, 200], [35, 32, 28]]))
        self.assertIsNone(bm.consensus([]))
        self.assertEqual(
            bm.consensus([[40, 40, 42], [210, 215, 215], [40, 40, 42]]), "#28282a"
        )

    def test_reject_uniform_dark_or_noisy_patches(self):
        self.rgb[:] = 45
        self.assertIsNone(bm.leaf(self.rgb, self.valid))
        self.rgb[:] = np.random.default_rng(14).integers(45, 90, self.rgb.shape)
        self.assertIsNone(bm.leaf(self.rgb, self.valid))

    def test_one_vote_per_image(self):
        repeated = {"id": "same", "box": {"kind": "door"}, "rgb": [205, 190, 180]}
        opposing = {"id": "other", "box": {"kind": "door"}, "rgb": [31, 35, 41]}
        self.assertIsNone(bm.votes([repeated, repeated, opposing], "door"))

    def test_comparison_requires_independent_images(self):
        a = {"spot": {"doorColor": "#fefefe", "ironColor": None}}
        b = {"spot": {"doorColor": "#fefbfb", "ironColor": "#112223"}}
        stats = bm.compare(a, b, {"1"}, {"2"})
        self.assertEqual(stats["doorColor"], {"common": 1, "median_mae": 2.0})
        self.assertEqual(stats["ironColor"]["common"], 0)
        with self.assertRaises(ValueError):
            bm.compare(a, b, {"1"}, {"1"})
