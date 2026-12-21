import unittest

import numpy as np

from neighbourhood import kit_triplex_finish as finish


class LowerWindows(unittest.TestCase):
    def test_need_both_jambs_and_horizontal_evidence(self):
        v, h = (np.zeros((340, 330), np.float32) for _ in range(2))
        wall = ["pair", 240, 412, 400, 620]
        self.assertIsNone(finish.basement(wall, 790, v, h))
        h[270, 60:101] = 1
        self.assertIsNone(finish.basement(wall, 790, v, h))
        v[270:294, [60, 100]] = 1
        hit = finish.basement(wall, 790, v, h)
        self.assertAlmostEqual(hit[2], 680, delta=8)
        self.assertLess(hit[-1], 790)
        self.assertIsNone(finish.basement(wall, 718, v, h))

    def test_photometric_sampling_rejects_clipped_and_unregistered_views(self):
        img = np.full((1360, 1250, 3), (100, 125, 140), dtype=np.uint8)
        view = {"shift": [0, 0], "image": img, "registered": True}
        self.assertIsNone(finish.swatch([view], [-400, -250, -100, 0]))
        self.assertIsNone(
            finish.swatch([view | {"registered": False}], [200, 0, 400, 200])
        )
        self.assertEqual(finish.swatch([view], [200, 0, 400, 200]), "#8c7d64")

    def test_pale_vertical_railings_against_shadow(self):
        from neighbourhood.block_architect import project

        views = []
        decks = [[350, 800, 35, 1.6, "plain"], [350, 800, 370, 1.6, "plain"]]
        for x in (-1, 3, 7):
            image = np.full((1360, 1250, 3), 87, np.uint8)
            pose = [x, 2.4, 17]
            for a, b, h, z, _ in decks:
                for u in range(a, b, 13):
                    p, t = project(u, h, z, pose, [0, 0])
                    image[int(t) + 306 : int(t) + 394, int(p) : int(p) + 3] = 202
            views.append({"pose": pose, "image": image, "shift": [0, 0]})
        self.assertEqual(finish.iron(views, decks), "#dedcd3")
        for v in views:
            v["image"][:] = 87
        self.assertIsNone(finish.iron(views, decks))


class SeparateEntrances(unittest.TestCase):
    def test_need_matching_surrounds_and_clearance_on_the_landing(self):
        from neighbourhood import kit_triplex_finish as ft

        doors = [["panel", 372, 484, 468, 712], ["panel", 484, 484, 580, 712]]
        source = {
            "wall": [120, -247, 840, 860],
            "openings": [
                ["glazed", 440, 204, 520, 459],
                ["double", 388, 512, 572, 788],
            ],
            "decks": [[220, 750, 459, 1.36, "plain"]],
        }
        result = ft.split(source, {"openings": doors})
        self.assertEqual(
            result["openings"][-2:],
            [["panel", 372, 512, 468, 788], ["panel", 484, 512, 580, 788]],
        )
        self.assertEqual(len(source["openings"]), 2)
        for entry in (
            ["sidelights", 388, 512, 572, 788],
            ["double", 388, 595, 572, 792],
            ["double", 532, 512, 686, 795],
        ):
            plan = source | {"openings": [entry]}
            self.assertEqual(ft.split(plan, {"openings": doors}), plan)
