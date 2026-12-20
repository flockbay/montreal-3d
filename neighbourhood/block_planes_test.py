import unittest

import cv2 as cv
import numpy as np

from neighbourhood import block_planes as planes


class FacadeDepth(unittest.TestCase):
    def test_sign_and_scale_for_left_and_right_camera(self):
        center = np.array([[330.0, 330.0]])
        front = {"pose": [3.3, 3.3, 12], "shift": [0, 0]}
        for x, expected in [(-2.7, 450), (9.3, 210)]:
            other = {"pose": [x, 3.3, 12], "shift": [7, 3]}
            np.testing.assert_allclose(
                planes.transfer(center, 2, front, other, 6.6, 6.6),
                [[expected + 7, 333]],
            )
            np.testing.assert_allclose(
                planes.transfer(center, 0, front, other, 6.6, 6.6), [[337, 333]]
            )

    def scene(self, z, kind):
        p = {"kind": kind, "u": 0, "y": 3.3, "w": 1.6, "h": 1.2}
        img = np.zeros((660, 660), np.uint8) + 55
        rng = np.random.default_rng(473)
        img[260:401, 240:421] = rng.integers(20, 240, (141, 181), dtype=np.uint8)
        img = cv.GaussianBlur(img, (5, 5), 1.2)
        views = []
        for x in (3.3, 6.3, -2.7, 9.3, -0.7):
            dx = round(100 * (3.3 - x) * z / (12 - z))
            other = cv.warpAffine(img, np.float32([[1, 0, dx], [0, 1, 0]]), (660, 660))
            views.append(({"pose": [x, 3.3, 12], "shift": [0, 0]}, other))
        return p, views

    def test_separate_recess_projection_and_slab_with_one_obstruction(self):
        for d, kind in [(-0.32, "door"), (0.28, "window"), (1.35, "balcony")]:
            p, views = self.scene(d, kind)
            views[1][1][:] = 64
            r = planes.evaluate([p], views, None, 6.6, 6.6, 0.13)
            self.assertAlmostEqual(r["depth"], d, delta=0.055)
            self.assertGreaterEqual(r["support"], 2)
            self.assertEqual(r["reason"], "supported")

    def test_flat_and_no_baseline_are_not_promoted(self):
        p, views = self.scene(0, "window")
        self.assertNotEqual(
            planes.evaluate([p], views, None, 6.6, 6.6, 0.13)["reason"], "supported"
        )
        self.assertNotEqual(
            planes.evaluate([p], views[:1] * 5, None, 6.6, 6.6, 0.13)["reason"],
            "supported",
        )
        for _, im in views:
            im[:] = 120
        self.assertNotEqual(
            planes.evaluate([p], views, None, 6.6, 6.6, 0.13)["reason"], "supported"
        )

    def test_paired_doors_follow_shared_recess_behind_screen(self):
        p, views = self.scene(-0.45, "door")
        doors = [dict(p, u=x, w=0.72) for x in (0.44, -0.44)]
        for v, im in views:
            dx = round(100 * (3.3 - v["pose"][0]) / (12 - 1))
            cv.rectangle(im, (230 + dx, 325), (430 + dx, 405), 95, -1)
            for x in range(230, 431, 11):
                cv.line(im, (x + dx, 325), (x + dx, 405), 10, 3)
        r = planes.evaluate(doors, views, None, 6.6, 6.6, 0.13)
        self.assertAlmostEqual(r["depth"], -0.45, delta=0.05)
        self.assertEqual(r["reason"], "supported")

    def test_front_slab_beats_background_wall_seen_through_railings(self):
        p, views = self.scene(0, "balcony")
        for v, im in views:
            dx = round(100 * (3.3 - v["pose"][0]) * 1.25 / (12 - 1.25))
            cv.rectangle(im, (250 + dx, 384), (410 + dx, 398), 200, -1)
            cv.line(im, (250 + dx, 286), (410 + dx, 286), 200, 4)
            for x in range(250, 411, 20):
                cv.line(im, (x + dx, 286), (x + dx, 384), 180, 2)
        r = planes.evaluate([p], views, None, 6.6, 6.6, 1.42)
        self.assertAlmostEqual(r["depth"], 1.25, delta=0.12)

    def test_pairs_require_similar_adjacent_doors_on_one_landing(self):
        p, _views = self.scene(-0.35, "door")
        panels = [dict(p, u=x, w=0.9) for x in (2, 1, -1)]
        panels.append(dict(panels[2], u=-2, y=5.6))
        self.assertEqual(list(planes.groups(panels)), [[0, 1], [2], [3]])

    def test_check_view_does_not_choose_a_depth(self):
        p, views = self.scene(-0.3, "window")
        first = planes.evaluate([p], views[:-1], views[-1], 6.6, 6.6, 0.13)
        self.assertEqual(first["status"], "checked")
        views[-1][1][:] = 70
        hidden = planes.evaluate([p], views[:-1], views[-1], 6.6, 6.6, 0.13)
        self.assertEqual(first["depth"], hidden["depth"])
        self.assertNotEqual(hidden["status"], "checked")

    def test_recess_moves_frame_cuts_wall_and_does_not_move_other_floors(self):
        from neighbourhood.block_plane_report import masonry, remodel

        model = {
            "panels": [{"kind": "window", "u": 1, "y": 3, "w": 1, "h": 1}],
            "boxes": [
                [0.5, 3, 0.15, 0.08, 1.08, 0.11, "#fff"],
                [1, 3, 0.163, 0.038, 1, 0.048, "#fff"],
                [0.5, 5, 0.15, 0.08, 1.08, 0.11, "#fff"],
            ],
        }
        r = remodel(model, [{"ids": [0], "kind": "window", "depth": -0.2}], 6, 7)
        self.assertAlmostEqual(r["boxes"][0][2], -0.18)
        self.assertAlmostEqual(r["boxes"][1][2], -0.167)
        self.assertEqual(r["boxes"][2][2], 0.15)
        self.assertEqual(model["boxes"][0][2], 0.15)
        self.assertEqual(r["panels"][0]["plane"], -0.2)
        self.assertEqual(len(r["recesses"]), 1)
        cuts = r["recesses"] + [{"x": 2, "width": 1, "bottom": 4, "top": 5}]
        cells = masonry(6, 7, cuts)
        area = sum((b - a) * (d - c) for a, b, c, d in cells)
        self.assertAlmostEqual(
            area, 42 - sum(c["width"] * (c["top"] - c["bottom"]) for c in cuts)
        )

    def test_balcony_front_and_side_guards_stay_on_slab(self):
        from neighbourhood.block_plane_report import remodel

        model = {
            "panels": [{"kind": "balcony", "u": 0, "w": 3, "h": 1, "y": 4.5}],
            "boxes": [
                [0, 3.917, 0.71, 3, 0.165, 1.42, "#ccc"],
                [0, 3.885, 1.42, 3, 0.07, 0.045, "#ccc"],
                [0, 4.12, 1.355, 3, 0.045, 0.048, "#111"],
                [1.5, 4.12, 0.71, 0.05, 0.045, 1.29, "#111"],
                [0, 1, 0.71, 3, 0.165, 1.42, "#ccc"],
            ],
        }
        model = remodel(model, [{"ids": [0], "kind": "balcony", "depth": 0.8}], 6, 7)
        b = model["boxes"]
        np.testing.assert_allclose(
            [b[0][2], b[0][5], b[1][2], b[2][2], b[3][2], b[3][5], b[4][5]],
            [0.4, 0.8, 0.8, 0.735, 0.4, 0.67, 1.42],
        )

    def test_review_is_bound_to_photo_and_panel(self):
        from neighbourhood.block_plane_report import review

        row = {"kind": "window", "ids": [2], "status": "checked", "support": 5}
        veto = {"camera": "ABC", "panels": {"2": "Tree"}}
        self.assertEqual(review(row, "ABC", veto)["status"], "keep")
        self.assertEqual(review(dict(row, ids=[3]), "ABC", veto)["status"], "checked")
        self.assertEqual(review(dict(row, support=2), "ABC", {})["status"], "trial")
        with self.assertRaises(ValueError):
            review(row, "XYZ", veto)

    def test_paired_frames_share_head_width_and_threshold_inside_one_cut(self):
        from neighbourhood.block_plane_report import remodel

        model = {
            "panels": [
                {"kind": "door", "u": 0.78, "y": 5.79, "h": 2.05, "w": 0.95},
                {"kind": "door", "u": -0.69, "y": 5.77, "h": 2, "w": 0.78},
            ],
            "boxes": [[0.305, 5.79, 0.15, 0.08, 2.13, 0.11, "#fff"]],
        }
        m = remodel(model, [{"ids": [0, 1], "kind": "door", "depth": -0.54}], 7, 8)
        a, b = m["panels"]
        self.assertEqual(len(m["recesses"]), 1)
        for field in ("w", "h", "y"):
            self.assertEqual(a[field], b[field])
        self.assertAlmostEqual(m["boxes"][0][0], a["u"] - a["w"] / 2)
        self.assertAlmostEqual(m["boxes"][0][2], -0.52)

    def test_overlapping_cut_is_not_made(self):
        from neighbourhood.block_plane_report import conflicts

        p = {"kind": "window", "u": 0, "y": 3, "w": 1, "h": 1}
        self.assertTrue(conflicts([p, dict(p, u=0.94)], [0]))
        self.assertFalse(conflicts([p, dict(p, u=1.3)], [0]))
