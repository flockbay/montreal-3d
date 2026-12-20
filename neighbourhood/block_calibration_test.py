import unittest

import numpy as np

from neighbourhood import block_calibration as cal


class Calibration(unittest.TestCase):
    def test_joint_offsets_recover_indirect_camera_and_isolate_gap(self):
        edges = [
            (0, 1, 30, 3, 30),
            (1, 2, 65, -4, 45),
            (0, 2, 94, 0, 40),
            (2, 3, 33, 0, 20),
            (0, 3, -60, 15, 4),
        ]
        offsets = cal.solve(5, edges)
        self.assertNotIn(4, offsets)
        np.testing.assert_allclose(offsets[3], [128, -1], atol=2)
        np.testing.assert_allclose(offsets[0], [0, 0], atol=0.001)

    def test_recovers_parallax_beyond_one_hundred_pixels_without_single_patch_votes(
        self,
    ):
        pts = np.float32(
            [[x, y] for x in range(35, 515, 60) for y in range(15, 320, 80)]
        )
        d = np.full_like(pts, [123, -4])
        d[::5] = [-30, 5]
        self.assertEqual(list(cal.peak(pts, d)[:2]), [123, -4])
        self.assertIsNone(cal.peak(pts * 0.01, d))

    def test_stair_edge_error_is_independent_of_unlabelled_points(self):
        lines = [[[35, 110], [90, 110]], [[60, 132], [120, 132]]]
        self.assertEqual(cal.error(lines, [[0, 0, 31, 110], [1, 1, 120, 135]]), 3.5)

    def test_evaluation_camera_never_moves_training_cameras(self):
        offsets = cal.solve(3, [(0, 1, 20, 6, 31), (1, 2, 30, 4, 40)])
        before = offsets.copy()
        shift = cal.attach(
            offsets, [(1, 3, 84, 2, 40), (2, 3, 55, -2, 38), (0, 3, -60, 4, 8)]
        )
        np.testing.assert_allclose(shift, [105, 8], atol=2)
        self.assertEqual(before, offsets)
        self.assertIsNone(cal.attach(offsets, [(0, 3, 140, 8, 8)]))

    def test_repeated_treads_locate_entry_and_depth_when_lip_is_uncertain(self):
        import cv2 as cv

        width = 6.6
        deck = {
            "steps": 6,
            "depth": 1.04,
            "entry": 3.32,
            "toe": 2.24,
            "riser": 0.18,
            "height": 1.25,
            "opening": 1.25,
        }
        views = []
        for x, shift in [(-5, [0, 0]), (2, [10, -4]), (10, [100, 4])]:
            v = {"pose": [x, 2.4, 14], "shift": shift}
            image = np.full((580, 660), 55, np.uint8)
            for a, b in cal.lines(deck, v, width)[:-1]:
                cv.line(image, np.rint(a).astype(int), np.rint(b).astype(int), 196, 3)
            views.append((v, image))
        prior = {**deck, "depth": 1.43, "toe": 2.82, "entry": 3.21}
        result = cal.refine(prior, views, width, 3.2)
        self.assertEqual(len(result["omissions"]), 3)
        self.assertTrue(all("toe" in entry for entry in result["omissions"]))
        self.assertAlmostEqual(result["entry"], 3.32, delta=0.075)
        self.assertAlmostEqual(result["depth"], 1.04, delta=0.14)
        self.assertAlmostEqual(result["toe"], 2.24, delta=0.13)
        self.assertIsNone(cal.refine(prior, views[:1], width, 3.2))
        self.assertIsNone(
            cal.refine(prior, [(v, np.zeros_like(im)) for v, im in views], width, 3.2)
        )

    def test_validation_uses_unseen_link_and_requires_alternate_path(self):
        shifts = {0: [0, 0], 1: [35, 7], 2: [-22, 1]}
        links = [(0, 3, 90, 10, 11), (1, 3, 53, 3, 26), (2, 3, 112, 9, 17)]
        self.assertIsNone(cal.validation(shifts, links[:2]))
        report = cal.validation(shifts, links)
        self.assertEqual(report["links"], 3)
        self.assertLess(report["after"], 3)
        self.assertGreater(report["before"], 80)

    def test_excludes_offset_that_has_no_redundant_evidence(self):
        self.assertIsNone(
            cal.attach(
                {0: [0, 0], 1: [-10, 4]}, [(0, 2, 14, 10, 45), (1, 2, 100, 6, 51)]
            )
        )

    def test_texture_patches_find_sparse_matches_and_reject_repeated_wall(self):
        import cv2 as cv

        image = np.zeros((180, 330), np.uint8)
        for j in range(7):
            cv.rectangle(
                image,
                (15 + 39 * j, 3 + 9 * j),
                (39 + 39 * j, 130 - j * 6),
                40 + 25 * j,
                3,
            )
            cv.circle(image, (24 + 39 * j, 55 + 4 * j), 5 + j, 210, -1)
            cv.circle(image, (31 + 39 * j, 90 - 2 * j), 11 - j, 180, -1)
        moved = cv.warpAffine(image, np.float32([[1, 0, 49], [0, 1, -6]]), (330, 180))
        result = cal.patches(image, moved)
        self.assertIsNotNone(result)
        np.testing.assert_allclose(result[:2], [98, -12], atol=2)
        tiled = np.tile(image[:, 0:39], (1, 10))
        self.assertIsNone(cal.patches(tiled, tiled))

    def test_one_roof_and_one_camera_can_span_several_facades(self):
        a = {"roof": 35, "a": [0, 1], "b": [0, 8], "h": 7}
        b = {**a, "b": [0, 12]}
        self.assertNotEqual(cal.wall_key(a, "721"), cal.wall_key(b, "721"))

    def test_stair_candidates_require_ground_and_out_of_sample_support(self):
        from neighbourhood.block_calibration_report import decision

        good = {"riser": 0.17, "depth": 1.15, "toe": 2.6, "support": 4}
        self.assertEqual(decision(good, None, 0.13), "Missing terrain")
        self.assertEqual(decision(good, {}, None), "No check")
        self.assertEqual(decision(good, {}, -0.01), "Keep baseline")
        self.assertEqual(decision(good, {}, 0.04), "Candidate")
        self.assertEqual(
            decision({**good, "riser": 0.26}, {}, 0.2), "Rise outside range"
        )

    def test_blocked_check_overrides_high_edge_score(self):
        from neighbourhood.block_calibration_report import decision

        self.assertEqual(
            decision({"riser": 0.19}, {}, 0.24, blocked=True), "Obstructed"
        )
