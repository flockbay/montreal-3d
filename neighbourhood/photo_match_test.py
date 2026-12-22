import unittest

import numpy as np

from neighbourhood import photo_match as match


class PhotoMatchTest(unittest.TestCase):
    def setUp(self):
        self.src = np.random.default_rng(1).uniform(0, 500, (60, 2)).astype("f")

    def test_finds_the_move_and_growth_despite_wrong_pairs(self):
        dst = self.src * 1.1 + [40, -12]
        dst[:20] = dst[:20][::-1]
        count, move, grown = match.similarity(self.src, dst.astype("f"), 3)
        self.assertGreaterEqual(count, 40)
        self.assertAlmostEqual(grown, 1.1, places=3)
        np.testing.assert_allclose(move[:, 2], [40, -12], atol=0.1)

    def test_refuses_few_points_and_tilted_or_shrunken_pictures(self):
        self.assertIsNone(match.similarity(self.src[:5], self.src[:5], 3))
        self.assertIsNone(match.similarity(self.src, self.src * 0.5, 3))
        self.assertIsNone(match.similarity(self.src, (self.src @ [[0.98, 0.17], [-0.17, 0.98]]).astype("f"), 3))


if __name__ == "__main__":
    unittest.main()
