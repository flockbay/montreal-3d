import unittest

from neighbourhood.block_inspection import build, plans
from neighbourhood.block_visual import PILOT


class GroundFloor(unittest.TestCase):
    def test_wide_railings_and_narrow_approach(self):
        m = build(7.19, plans[PILOT[0]])
        porch = m["porch"]
        self.assertGreater(porch["span"], 5.0)
        self.assertLess(porch["opening"], 1.4)
        self.assertEqual(len(porch["guards"]), 2)
        for a, b in porch["guards"]:
            self.assertTrue(
                b <= porch["entry"] - porch["opening"] / 2 + 1e-6
                or a >= porch["entry"] + porch["opening"] / 2 - 1e-6
            )
        self.assertEqual(
            len([b for b in m["boxes"] if b[3] > 5 and b[5] > 1 and 0.8 < b[1] < 1]), 1
        )

    def test_extent_and_thresholds(self):
        for i, width in enumerate(
            [7.19, 6.95, 7.11, 7.84, 6.98, 9.57, 10.16, 7.62, 4.91, 6.14]
        ):
            with self.subTest(name=PILOT[i]):
                m = build(width, plans[PILOT[i]])
                p = m["porch"]
                self.assertGreaterEqual(p["left"], 0)
                self.assertLessEqual(p["right"], width)
                self.assertGreaterEqual(p["entry"] - p["opening"] / 2, p["left"] - 1e-6)
                self.assertLessEqual(p["entry"] + p["opening"] / 2, p["right"] + 1e-6)
                for door in m["panels"]:
                    if door["kind"] == "door" and door["y"] < 3.5:
                        self.assertAlmostEqual(door["y"] - door["h"] / 2, p["height"])
                        self.assertGreaterEqual(
                            width / 2 - door["u"] - door["w"] / 2, p["left"]
                        )
                        self.assertLessEqual(
                            width / 2 - door["u"] + door["w"] / 2, p["right"]
                        )
                self.assertEqual(len([b for b in m["boxes"] if b[7] != 0]), 4)
                if i == 4:
                    self.assertEqual(p["guards"], [])
                    self.assertLess(p["span"], 1.7)
                if i == 2:
                    self.assertGreater(p["entry"], (p["right"] + p["left"]) / 2)
                if i in [5, 6]:
                    self.assertGreater(p["span"], 3.9)
                    self.assertGreater(p["span"], p["opening"] + 1.25)

    def test_dark_lower_rails_and_skirt_are_separate_from_pale_upper_iron(self):
        m = build(4.91, plans[PILOT[8]])
        self.assertTrue(any(b[6] == "#272527" and b[7] != 0 for b in m["boxes"]))
        self.assertTrue(
            any(
                b[4] > 0.55 and b[1] < 0.5 and b[3] < 0.05 and b[6] == "#8e8175"
                for b in m["boxes"]
            )
        )
        self.assertNotEqual(m["iron"], "#272527")
