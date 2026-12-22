import unittest

import numpy as np

from neighbourhood import house_depth as hd

EYES = [dict(x=x, z=12.0) for x in (-5, -2, 1, 4)]


def pairs(depth):
    return [
        (2.0, a, b, hd.slide(2.0, depth, b) - hd.slide(2.0, depth, a))
        for i, a in enumerate(EYES)
        for b in EYES[i + 1 :]
    ]


def wall(mapped, depth=None, error=0.01):
    return {"p": {"mapped": mapped, "pairs": 9, **({} if depth is None else {"depth": depth, "error": error})}}


class HouseDepthTest(unittest.TestCase):
    def test_depth_comes_from_the_sideways_slide(self):
        for depth in (-1.8, 0, 1.4):
            self.assertAlmostEqual(hd.solved(pairs(depth), 2)[0], depth, 1)

    def test_offset_finds_a_moved_patch(self):
        first = np.random.default_rng(1).integers(0, 255, (120, 200), "uint8")
        moved, alike = hd.offset(first, np.roll(first, 13, 1), (80, 40, 110, 70), 30)
        self.assertEqual(moved, 13)
        self.assertGreater(alike, 0.99)

    def test_verdict_needs_a_clear_measurement(self):
        self.assertEqual(hd.verdict(wall(-2, 0.05)), "flat")
        self.assertEqual(hd.verdict(wall(1.4, 1.35)), "stepped")
        self.assertIsNone(hd.verdict(wall(-2)))
        self.assertIsNone(hd.verdict(wall(-2, 0.05, 0.4)))
        self.assertIsNone(hd.verdict(wall(0.1, 0.0)))

    def test_a_hole_on_one_plane_is_closed(self):
        self.assertTrue(hd.split([["a", 0, 3, 0], ["b", 6, 9, 0.1]]))
        self.assertFalse(hd.split([["a", 0, 3, 0], ["b", 6, 9, 2]]))
        self.assertFalse(hd.split([["a", 0, 3, 0], ["b", 3.1, 9, 0]]))

    def test_unclear_homes_follow_a_clear_street_only(self):
        found = {"a": wall(-2, 0), "b": wall(-2, 0), "c": wall(-2, 0), "d": wall(-2), "e": wall(0.1)}
        streets = dict.fromkeys(found, "rue X")
        self.assertEqual(hd.settled(found, streets), dict(a=True, b=True, c=True, d=True, e=False))
        found["f"] = wall(-1.2)
        self.assertFalse(hd.settled(found, {**streets, "f": "rue X"})["f"])
        del found["f"]
        found["b"] = wall(-2, -1.9)
        self.assertEqual(hd.settled(found, streets), dict(a=True, b=False, c=True, d=False, e=False))


if __name__ == "__main__":
    unittest.main()
