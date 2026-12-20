import unittest

import cv2 as cv
import numpy as np

from neighbourhood import block_shape as shape


class ShapeTests(unittest.TestCase):
    def photos(self, bounds, depth):
        views = []
        for i, x in enumerate([3.3, -5, 10, -2, 8, 0, 6, 11]):
            im = np.full((660, 660), 40, np.uint8)
            cam = {"pose": [x, 2.3, 13], "shift": [2 * i, 0]}
            l, r, b, t = bounds

            def project(a, y, x=x, i=i):
                return round((a + (a - x) * depth / (13 - depth)) * 100) + 2 * i, round(
                    (6.6 - y - (y - 2.3) * depth / (13 - depth)) * 100
                )

            cv.rectangle(im, project(l, t), project(r, b), 170, 3)
            if i == 3:
                im[:] = 30
            views.append((cam, im))
        return views

    def test_shift_resize_and_recess(self):
        views = self.photos([2.3, 3.55, 2.4, 4.25], -0.2)
        p = {"kind": "window", "u": 0.15, "y": 3.22, "w": 0.97, "h": 1.72}
        scene = shape.Scene(views, 6.6, 6.6)
        fit = scene.fit(p, 0.13)
        np.testing.assert_allclose(fit, [2.3, 3.55, 2.4, 4.25, -0.2], atol=0.07)

    def test_cropped_balcony_ends(self):
        views = self.photos([0.15, 5.3, 3.9, 4.85], 1.7)
        p = {"kind": "balcony", "u": 0.85, "y": 4.68, "w": 2, "h": 0.96}
        scene = shape.Scene(views, 6.6, 6.6)
        fit = scene.fit(p, 1.8)
        np.testing.assert_allclose(fit, [0.15, 5.3, 3.9, 4.85, 1.7], atol=0.12)

    def test_no_parallax_or_blank(self):
        views = self.photos([2.3, 3.55, 2.4, 4.25], -0.2)
        p = {"kind": "door", "u": 0.15, "y": 3.22, "w": 0.97, "h": 1.72}
        self.assertIsNone(shape.Scene([views[0]] * 6, 6.6, 6.6).fit(p, 0.13))
        for _, im in views:
            im[:] = 10
        self.assertIsNone(shape.Scene(views, 6.6, 6.6).fit(p, 0.13))

    def test_check_camera_scores_the_actual_box_and_handles_a_crop(self):
        box = np.array([0.15, 5.3, 3.9, 4.85, 1.7])
        views = self.photos(box[:4], box[4])
        true = shape.Scene(views[-1:], 6.6, 6.6)
        self.assertGreater(
            true.score(box, True)[0],
            true.score(box + [0, 0, 0.3, 0.3, 0], True)[0] + 0.35,
        )
        self.assertIsNone(true.score(box + [15, 15, 0, 0, 0], True)[0])

    def test_joinery_and_masonry_follow_the_resized_window(self):
        from neighbourhood.block_shape_report import rebuild

        p = {"kind": "window", "u": 0.15, "y": 3.22, "w": 0.97, "h": 1.72}
        base = {
            "panels": [p],
            "boxes": [
                [0.15, 4.08, 0.15, 0.97, 0.08, 0.11, "#ddd"],
                [0.15, 4.182, 0.149, 1.21, 0.118, 0.17, "#aaa"],
                [0.15, 1.1, 0.15, 1, 0.122, 0.3, "#999"],
            ],
        }
        result = rebuild(
            base,
            [
                {
                    "ids": [0],
                    "kind": "window",
                    "depth": -0.15,
                    "box": [2.3, 3.55, 2.4, 4.25, -0.15],
                }
            ],
            6.6,
            6.6,
        )
        self.assertAlmostEqual(result["boxes"][0][3], 1.25)
        self.assertAlmostEqual(result["boxes"][1][1], 4.352)
        self.assertAlmostEqual(result["boxes"][0][2], -0.13)
        self.assertEqual(result["boxes"][2], base["boxes"][2])
        self.assertAlmostEqual(result["recesses"][0]["x"], 2.925)
        self.assertEqual(p["w"], 0.97)

    def test_decisions_keep_failed_checks_out_of_confirmed_model(self):
        from neighbourhood.block_shape_report import assess

        box = np.array([2.3, 3.55, 2.4, 4.25, -0.2])
        views = self.photos(box[:4], box[4])
        train = shape.Scene(views[:-1], 6.6, 6.6)
        prior = box + [0.15, -0.08, -0.14, -0.18, 0.33]
        check = shape.Scene(views[-1:], 6.6, 6.6)
        self.assertEqual(
            assess(train, check, prior, box, False, True)["status"], "checked"
        )
        for other in [
            None,
            shape.Scene(self.photos(prior[:4], prior[4])[-1:], 6.6, 6.6),
        ]:
            self.assertNotEqual(
                assess(train, other, prior, box, False, True)["status"], "checked"
            )

    def test_resize_rebuilds_rail_spacing_without_affecting_adjacent_boxes(self):
        from neighbourhood.block_shape_report import resize_deck

        p = {"kind": "balcony", "u": 1, "y": 4.5, "w": 2, "h": 1}
        m = {
            "boxes": [
                [1, 3.917, 0.71, 2, 0.165, 1.42, "#aaa"],
                [1, 3.885, 1.42, 2, 0.07, 0.045, "#111"],
                [1, 4.12, 1.355, 2, 0.045, 0.048, "#111"],
                [1, 5, 1.355, 2, 0.045, 0.048, "#111"],
                [1, 1, 0.15, 1, 0.07, 0.11, "#fff"],
            ]
        }
        resize_deck(m, p, dict(p, w=5, u=0, y=4.6), 1.8)
        self.assertEqual(m["boxes"][0][3:6], [5, 0.165, 1.8])
        self.assertEqual(m["boxes"][-1][-1], "#fff")
        self.assertGreater(sum(b[3] == 0.023 for b in m["boxes"]), 28)

    def test_guard_preserves_neighboring_opening(self):
        from neighbourhood.block_shape_report import guard

        a = {"kind": "window", "u": 0.9, "y": 3.22, "w": 0.97, "h": 1.72}
        b = dict(a, u=-0.2)
        rows = [
            {
                "ids": [0],
                "kind": "window",
                "status": "checked",
                "box": [2.1, 3.6, 2.45, 4, -0.05],
            }
        ]
        guard(rows, {"panels": [a, b]}, 6.6)
        self.assertEqual(rows[0]["status"], "keep")

    def test_depth_baseline_and_joint_geometry_are_separate(self):
        from neighbourhood.block_shape_report import versions

        p = {"kind": "window", "u": 0.15, "y": 3.22, "w": 0.97, "h": 1.72}
        m = {"panels": [p], "boxes": []}
        rows = [
            {
                "ids": [0],
                "kind": "window",
                "depth": -0.15,
                "box": [2.3, 3.55, 2.4, 4.25, -0.15],
                "status": "trial",
            }
        ]
        depths = [{"ids": [0], "kind": "window", "depth": -0.1, "status": "checked"}]
        before, checked, trial = versions(m, depths, rows, 6.6, 6.6)
        self.assertFalse(checked)
        self.assertEqual(before["panels"][0]["plane"], -0.1)
        self.assertEqual(trial["panels"][0]["plane"], -0.15)
        self.assertEqual(len(trial["recesses"]), 1)

    def test_door_respects_landing_while_searching_for_side_and_head_edges(self):
        views = self.photos([2.3, 3.29, 1.05, 3.27], -0.12)
        p = {"kind": "door", "u": 0.32, "y": 2.21, "w": 0.91, "h": 2.2}
        scene = shape.Scene(views, 6.6, 6.6)
        fit = scene.fit(p, 0.13)
        self.assertAlmostEqual(fit[2], 1.11)
        np.testing.assert_allclose(fit, [2.3, 3.29, 1.11, 3.27, -0.12], atol=0.07)

    def test_unrepeated_proposals_stay_out_of_preview(self):
        from neighbourhood.block_shape_report import repeatability

        a = np.array([0.1, 5.4, 4, 5, 1.8])
        self.assertEqual(repeatability(a, [None, None], True), (False, False))
        self.assertEqual(
            repeatability(a, [a, a + [0, 0.62, 0, 0, 0]], True), (True, False)
        )
        self.assertEqual(repeatability(a, [a, a], True), (True, True))

    def test_visual_exclusions_are_bound_to_the_review_camera(self):
        from neighbourhood.block_shape_report import review

        veto = {"camera": "cam", "panels": {"0": "Occluded"}}
        row = {"ids": [0], "status": "checked"}
        self.assertEqual(review(row, "cam", veto)["status"], "keep")
        with self.assertRaises(ValueError):
            review(row, "different", veto)

    def test_paired_entrance_uses_shared_dimensions_and_depth(self):
        left = self.photos([2.18, 3.08, 1.12, 3.27], -0.16)
        right = self.photos([3.29, 4.19, 1.12, 3.27], -0.16)
        views = [(v, cv.max(a, b)) for (v, a), (_, b) in zip(left, right, strict=True)]
        p = {"kind": "door", "u": 0.55, "w": 0.98, "h": 2.3, "y": 2.27}
        q = dict(p, u=-0.56, w=0.79)
        pair = shape.Scene(views, 6.6, 6.6).pair([p, q], 0.13)
        np.testing.assert_allclose(
            pair,
            [[2.18, 3.08, 1.12, 3.27, -0.16], [3.29, 4.19, 1.12, 3.27, -0.16]],
            atol=0.075,
        )
        self.assertAlmostEqual(pair[0][1] - pair[0][0], pair[1][1] - pair[1][0])

    def test_rejection_of_one_door_keeps_the_whole_pair(self):
        from neighbourhood.block_shape_report import sync_pairs

        rows = [
            {"ids": [0], "other": 1, "status": "checked"},
            {"ids": [1], "other": 0, "status": "keep"},
        ]
        sync_pairs(rows)
        self.assertEqual([r["status"] for r in rows], ["keep", "keep"])
