import unittest

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import kit_landing


def scenes(blank=False):
    result = []
    for i, x in enumerate((-9, -3, 7, 12, 18)):
        pose = (x, 2.4, 17)
        img = np.full((1360, 1200, 3), 95, np.uint8)
        if not blank:
            for a, b, y, z in [(430, 754, 80, 1.18), (211, 746, 422, 1.54)]:
                u, v = arch.project(np.array([a, b]), y, z, pose, [0, 0])
                l, r = np.rint(u).astype(int)
                top = round(v + 400)
                cv.rectangle(img, (l, top), (r, top + 23), (205, 205, 205), -1)
                for edge in (l, r):
                    cv.line(img, (edge, top - 95), (edge, top), (38, 38, 38), 6)
            if i == 0:
                img[:, 275:512] = 42
        result.append(
            {
                "id": str(i),
                "pose": pose,
                "shift": (0, 0),
                "registered": True,
                "image": img,
            }
        )
    return result


class LandingTests(unittest.TestCase):
    def test_upper_and_lower_slabs_can_differ_in_length_and_depth(self):
        result = kit_landing.fit(scenes(), [200, -365, 962, 860], [-160, 175])
        for deck, expected in zip(
            result, [(430, 754, 80, 1.18), (211, 746, 422, 1.54)], strict=True
        ):
            for actual, want, tolerance in zip(
                deck[:4], expected, (16, 16, 8, 0.1), strict=True
            ):
                self.assertAlmostEqual(actual, want, delta=tolerance)

    def test_repeated_photo_and_blank_wall_cannot_be_triangulated(self):
        views = scenes(True)
        for group in [views, [views[0]] * 4]:
            self.assertFalse(kit_landing.fit(group, [200, -365, 962, 860], [-160, 175]))

    def test_plain_course_across_whole_wall_is_not_a_slab(self):
        views = scenes(True)
        for v in views:
            for row in (430, 820):
                v["image"][row : row + 20] = 215
        self.assertFalse(kit_landing.fit(views, [200, -365, 962, 860], [-160, 175]))
