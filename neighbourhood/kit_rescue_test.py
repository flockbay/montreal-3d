import unittest

import numpy as np

from neighbourhood import kit_rescue as rescue


class RegistrationTest(unittest.TestCase):
    def setUp(self):
        self.pts = np.array([[50, 170], [90, 300], [120, 600], [305, 240], [600, 260]])
        self.shifts = np.array([[246, 15], [253, 12], [251, 14], [242, 10], [250, 12]])

    def test_wide_offset_beats_repeated_features_in_one_window(self):
        pts = np.vstack([self.pts, [[800, 500]] * 17])
        shifts = np.vstack([self.shifts, [[-107, -23]] * 17])
        self.assertEqual(rescue.cluster(pts, shifts), [250, 12, 5])

    def test_ignore_narrow_strip_and_competing_planes(self):
        self.assertIsNone(rescue.cluster(self.pts * [1, 0.1], self.shifts))
        self.assertIsNone(
            rescue.cluster(
                np.vstack([self.pts, self.pts + 20]),
                np.vstack([self.shifts, self.shifts - [220, 0]]),
            )
        )

    def test_textureless_pair(self):
        image = np.zeros((400, 400), dtype=np.uint8)
        self.assertIsNone(rescue.align(image, image))
