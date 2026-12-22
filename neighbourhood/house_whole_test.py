import unittest

import cv2 as cv
import numpy as np

from neighbourhood import house_detail, house_whole
from neighbourhood.house_surface import CHOICES


class Reader(unittest.TestCase):
    def test_the_reader_is_offered_every_wall_surface_with_a_description(self):
        self.assertEqual(house_whole.SCHEMA["properties"]["surfaces"]["properties"]["wall"]["enum"], list(CHOICES))
        for name in CHOICES:
            self.assertIn(f"`{name}`", house_whole.system())


class SharpCrops(unittest.TestCase):
    def scene(self, width, move=0):
        """Bricks of random colours, seen at a given width, from a camera `move` metres to the side."""
        cells = np.random.default_rng(3).integers(0, 255, (40, 80, 3), dtype="uint8")
        wall = cv.resize(cells, (2400, 1200), interpolation=cv.INTER_NEAREST)
        shifted = cv.warpAffine(wall, np.float32([[1, 0, move * 240], [0, 1, 0]]), (2400, 1200))
        return cv.resize(shifted, (width, width // 2), interpolation=cv.INTER_AREA)

    def error(self, a, b):
        middle = (slice(100, -100), slice(300, -300))
        return np.abs(a[middle].astype(float) - b[middle]).mean()

    def test_a_sharp_crop_moves_onto_the_crop_of_the_first_reading(self):
        moved = house_detail.aligned(self.scene(800, 0.6), self.scene(1600, 0.6), self.scene(800))
        self.assertLess(self.error(moved, self.scene(1600)), 12)

    def test_a_matching_crop_stays_as_it_is_and_a_foreign_one_is_left_out(self):
        large = self.scene(1600)
        self.assertIs(house_detail.aligned(self.scene(800), large, self.scene(800)), large)
        blank = np.full((400, 800, 3), 90, "uint8")
        self.assertEqual(house_detail.aligned(self.scene(800), large, blank).std(), 0)


if __name__ == "__main__":
    unittest.main()
