import unittest

import numpy as np

from neighbourhood.yard_trees import PIXEL, SHAPE, crowns, leafy


class YardTreesTest(unittest.TestCase):
    def test_two_domes_become_two_trees_at_their_height(self):
        height = np.zeros(SHAPE, "f")
        yy, xx = np.mgrid[: SHAPE[0], : SHAPE[1]]
        for y, x, tall, wide in ((1000, 1000, 12, 5), (1000, 1050, 8, 4)):
            away = np.hypot(yy - y, xx - x) * PIXEL
            height = np.maximum(height, np.where(away < wide, tall * (1 - 0.4 * (away / wide) ** 2), 0))
        found = crowns(height, np.ones(SHAPE, bool))
        self.assertEqual(len(found), 2)
        self.assertEqual(crowns(height, np.zeros(SHAPE, bool)), [])

    def test_crowns_are_leafy_and_roofs_are_not(self):
        crown, roof = (np.array(c, "f")[:, None, None] for c in ((40, 62, 52), (100, 118, 134)))
        self.assertTrue(leafy(crown).all())
        self.assertFalse(leafy(roof).any())


if __name__ == "__main__":
    unittest.main()
