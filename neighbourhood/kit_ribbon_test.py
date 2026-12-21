import unittest

import numpy as np

from neighbourhood import kit, kit_ribbon


def bands(n):
    light = np.full((340, 440, 3), 110, np.uint8)
    h = np.zeros(light.shape[:2], np.float32)
    for y in [58, 95, 145, 192, 249, 262, 294]:
        h[y, 50:390] = 1
    for y, bottom, count, step in [
        (95, 145, n, 62),
        (192, 249, 4, 76),
        (262, 294, 8, 38),
    ]:
        for j in range(count):
            a = 65 + j * step
            b = a + step - 10
            light[y:bottom, a:b] = 35
            h[(y + bottom) // 2, a:b] = 1
    return light, h


class RibbonTests(unittest.TestCase):
    def test_masonry_breaks_count_more_than_glazing_bars(self):
        plan = kit_ribbon.draw(13.6, *bands(5))
        self.assertEqual(len(plan["openings"]), 17)
        self.assertEqual(sum(k == "pair" for k, *_ in plan["openings"]), 5)
        kit.construct(plan, 13.6, {})

    def test_without_a_repeating_upper_row_abstain(self):
        self.assertIsNone(kit_ribbon.draw(13.6, *bands(2)))
        im, h = bands(5)
        self.assertIsNone(kit_ribbon.draw(13.6, im, h * 0))
        self.assertIsNone(kit_ribbon.draw(13.6, im * 0, h))

    def test_inset_requires_four_diagonal_edges(self):
        y, x = np.mgrid[:52, :56]
        light = np.where(np.abs(x - 29) + np.abs(y - 30) <= 9, 38, 115)
        self.assertEqual(kit_ribbon.diamond(light), (29, 30, 9))
        light[20:41, 18:41] = 32
        self.assertIsNone(kit_ribbon.diamond(light))

    def test_no_inset_when_lintel_and_door_head_touch(self):
        self.assertIsNone(kit_ribbon.diamond(np.zeros((0, 40))))
