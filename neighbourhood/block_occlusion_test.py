import unittest

import numpy as np

from neighbourhood import block_occlusion as occ


class Neighbours(unittest.TestCase):
    def test_views_exclude_behind_wall_and_keep_audit_separate(self):
        face = {"a": [8, 0], "b": [0, 0]}
        cams = {
            "wall": [4, 12, 2.4],
            "behind": [4, -12, 2.4],
            "next": [12, 12, 2.4],
            "audit": [2, 12, 2.4],
            "remote": [14, 60, 2.4],
        }
        ids = occ.select(cams, face, ["wall"], {"audit"})
        self.assertEqual(ids, ["wall", "next"])

    def test_project_onto_balcony_rather_than_brick(self):
        self.assertAlmostEqual(occ.camera_x(3, 2, [-2, 2.4, 12]), 4)
        self.assertAlmostEqual(occ.camera_x(3, 2, [8, 2.4, 12]), 2)

    def test_consensus_ignores_moving_obstacles_and_never_invents_pixels(self):
        images = np.array([np.full((80, 120, 3), i, np.uint8) for i in (102, 98, 101)])
        masks = np.ones((3, 80, 120), np.uint8)
        images[0, :, :60] = 245
        masks[0, :, :60] = 2
        masks[:, :10, :10] = 2
        output, source, support = occ.combine(images, masks)
        self.assertTrue((output[30, 5] < 150).all())
        self.assertEqual(source[3, 3], 0)
        self.assertEqual(support[3, 3], 0)
        self.assertTrue(
            np.all(
                output
                == np.take_along_axis(images, source[None, :, :, None], axis=0)[0]
            )
        )

    def test_triangulate_partial_landing_and_foot_observations(self):
        # Points at x=3, deck depth 1.2 and path depth 2.04, projected into three cameras.
        cameras = [{"pose": [x, 2.4, 12]} for x in [-5, 3, 11]]
        marks = []
        for i, v in enumerate(cameras):
            x, y, d = v["pose"]
            u = 100 * (3 * d - x * 1.2) / (d - 1.2)
            lip = 100 * (2.45 - (1.15 * d - y * 1.2) / (d - 1.2))
            foot = 100 * (2.45 - (0.45 * d - y * 2.04) / (d - 2.04))
            marks.append([i, u, lip, foot if i else None])
        fit = occ.fit(6.6, cameras, marks, 4)
        self.assertAlmostEqual(fit["center"], 3, delta=0.04)
        self.assertAlmostEqual(fit["depth"], 1.2, delta=0.05)
        self.assertAlmostEqual(fit["riser"], 0.175, delta=0.01)

    def test_same_camera_cannot_supply_both_rays(self):
        self.assertIsNone(
            occ.fit(
                6.6, [{"pose": [1, 2, 15]}], [[0, 300, 100, 150], [0, 300, 100, 150]], 3
            )
        )

    def test_alignment_needs_consistent_anchors(self):
        deltas = np.array(
            [[3, 2], [2, 1], [4, 3], [3, 2], [3, 2], [4, 3], [130, 40], [155, 67]]
        )
        self.assertEqual(occ.translation(deltas), [3, 2])
        self.assertEqual(occ.translation(deltas[3:]), [0, 0])

    def test_unreliable_geometry_stays_out_of_viewer(self):
        self.assertIsNotNone(
            occ.hold_reason(
                {"spread": 0.03, "riser": 0.19, "baseline": 0.015, "toe": 2}, {}, 4
            )
        )
        self.assertIsNotNone(
            occ.hold_reason(
                {"spread": 0.37, "riser": 0.18, "baseline": 0.55, "toe": 2}, {}, 4
            )
        )
        self.assertIsNone(
            occ.hold_reason(
                {"spread": 0.06, "riser": 0.18, "baseline": 0.45, "toe": 2}, {}, 4
            )
        )

    def test_original_camera_comparison_uses_the_same_measurements(self):
        views = [{"original": True}, {"original": False}, {"original": True}]
        r = {
            "marks": [[0, 200, 100, 180], [1, 150, 90, 170], [2, 300, 90, None]],
            "count": 4,
        }
        self.assertEqual(occ.original_marks(views, r), [r["marks"][0], r["marks"][2]])
        self.assertEqual(len(r["marks"]), 3)

    def test_reviewed_entrance_has_no_conflicting_generated_platform(self):
        from neighbourhood.block_terrain import shells

        address = "7426–7432 avenue De Chateaubriand"
        model = shells(
            {
                address: {
                    "centers": [0.313],
                    "width": 0.94,
                    "top": 1.867,
                    "entranceBand": [0.16, 0.62, 3.1],
                }
            }
        )[address]
        entries = [
            p
            for p in model["panels"]
            if p["kind"] in ("door", "balcony") and p["y"] - p["h"] / 2 < 3.1
        ]
        self.assertEqual([p["kind"] for p in entries], ["door"])
        self.assertFalse(entries[0]["porch"])
