import unittest

import numpy as np

from neighbourhood.vision_fit import choose_scale, scale_wall
from neighbourhood.vision_study import drawing


class Alignment(unittest.TestCase):
    def test_one_camera_cannot_move_wall(self):
        self.assertEqual(choose_scale(np.array([[0, 0, 0, 0, 0, 1, 0]])), 1)
        self.assertEqual(
            choose_scale(np.array([[0, 0, 0, 0, 0, 1, 0], [0, 0, 0, 0, 0, 1, 0]])), 1.08
        )

    def test_height_change_keeps_width_count_and_grade(self):
        p = drawing("r0 w12d55p85/p16d51w80:22-85:30>8", 7, 7)
        q = scale_wall(p, 1.08)
        self.assertLess(q["wall"][1], p["wall"][1])
        self.assertEqual(q["openings"][1][4], 860)
        self.assertEqual(q["decks"][0][2], q["flight"][2][0][1])
        self.assertEqual(q["flight"][2][-1][1], 860)
        self.assertEqual(
            [o[1::2] for o in p["openings"]], [o[1::2] for o in q["openings"]]
        )

    def test_street_level_doors_have_no_plinth_across_them(self):
        from neighbourhood.blind_review import compile_mesh

        p = drawing("y0 g23a64/p23d66:45-82", 8, 7)
        mesh = compile_mesh(
            {"id": "a", "width": 8, "a": [8, 0], "b": [0, 0], "roof": 1}, p
        )
        for x, y, z, w, h, d, c, *_ in mesh["boxes"]:
            if c == "#928373":
                self.assertGreater(abs(x - (0.64 - 0.5) * 8), w / 2)
