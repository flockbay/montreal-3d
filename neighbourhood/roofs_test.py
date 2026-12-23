import unittest

import numpy as np

from neighbourhood.roofs import albedo


class Albedo(unittest.TestCase):
    def test_brighter_pixels_reflect_more_and_stay_possible(self):
        light = np.array([albedo([g, g, g]).mean() for g in range(0, 256, 15)])
        self.assertTrue((np.diff(light) >= 0).all())
        self.assertGreaterEqual(light.min(), 0)
        self.assertLessEqual(light.max(), 1)


if __name__ == "__main__":
    unittest.main()
