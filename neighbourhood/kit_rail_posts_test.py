import os
import unittest

import cv2 as cv
import numpy as np

from neighbourhood import kit_rail_posts
from neighbourhood.block_architect import project


def pair():
    views = []
    for i, x in enumerate([-4, 21]):
        pose = [x, 2.4, 14]
        im = np.full((945, 2000, 3), 180, np.uint8)
        u, y = project(np.array([504, 720]), np.array([760, 670]), 1.47, pose, [0, 0])
        l, r = np.rint(u + 300).astype(int)
        t, top = np.rint(y - 200).astype(int)
        for p in [l, r]:
            cv.line(im, (p, t), (p, top), (40,) * 3, 4)
        cv.line(im, (l, t), (r, t), (40,) * 3, 8)
        cv.line(im, (l, top), (r, top), (40,) * 3, 4)
        views.append(
            {
                "id": str(i),
                "pose": pose,
                "shift": [0, 0],
                "registered": True,
                "image": im,
            }
        )
    return views


class RailTest(unittest.TestCase):
    def test_recovers_width_position_and_depth_from_post_pair(self):
        fit = kit_rail_posts.fit([476, 716, 760, 1.17, "low"], pair())
        self.assertAlmostEqual(fit["left"], 504, delta=6)
        self.assertAlmostEqual(fit["right"], 720, delta=6)
        self.assertAlmostEqual(fit["depth"], 1.47, delta=0.07)

    def test_no_second_camera_or_no_second_post(self):
        vs = pair()
        deck = [476, 716, 760, 1.17, "low"]
        self.assertIsNone(kit_rail_posts.fit(deck, vs[:1]))
        vs[0]["image"][:, 999:] = 180
        self.assertIsNone(kit_rail_posts.fit(deck, vs))

    def test_near_rear_post_does_not_pair_with_far_front_post(self):
        vs = pair()
        for v in vs:
            p = v["pose"]
            for x in (504, 720):
                a, b = project(x, np.array([760, 670]), 0.12, p, [0, 0])
                u, w = project(x, np.array([760, 670]), 1.47, p, [0, 0])
                i, k = round(a + 300), round(u + 300)
                j, h = np.rint(b - 200).astype(int)
                t, g = np.rint(w - 200).astype(int)
                cv.line(v["image"], (i, h), (i, j), (10,) * 3, 6)
                cv.line(v["image"], (i, j), (k, t), (10,) * 3, 8)
                cv.line(v["image"], (i, h), (k, g), (10,) * 3, 5)
        fit = kit_rail_posts.fit([476, 744, 760, 1.1, "low"], vs)
        self.assertAlmostEqual(fit["depth"], 1.47, delta=0.08)
        self.assertAlmostEqual(fit["right"] - fit["left"], 216, delta=12)

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "Local images required")
    def test_reproject_fitted_corner_posts_in_both_working_views(self):
        from neighbourhood import kit_shop_grade, kit_storefront_trial

        rows, _, _, results = kit_shop_grade.replay()
        k = "front-142"
        plan = results[k]["plan"]
        views = kit_storefront_trial.approach_views(rows[k])
        fit = kit_rail_posts.fit(plan["decks"][0], views)
        x = np.array([fit["left"], fit["right"]])
        for view, marks in zip(views, [[1086, 1303], [760, 984]], strict=True):
            u = project(x, 755, fit["depth"], view["pose"], view["shift"])[0]
            np.testing.assert_allclose(u, marks, atol=15)

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "Local approach crops required")
    def test_upper_ends_of_handrails_set_the_clear_stair_width(self):
        from neighbourhood import kit, kit_shop_grade, kit_storefront_trial

        rows, _, _, results = kit_shop_grade.replay()
        k = "front-142"
        before = results[k]["plan"]
        part = kit_rail_posts.measure(
            before, kit_storefront_trial.approach_views(rows[k])
        )
        self.assertTrue(part)
        after = kit_rail_posts.apply(before, part)
        c, w, n = after["entry"]
        left, right, _, z, _ = after["decks"][0]
        self.assertTrue(left < c - w / 2 < c + w / 2 < right)
        self.assertEqual(n, before["entry"][2])
        self.assertTrue(130 <= w <= 190)
        self.assertAlmostEqual(z, 1.14, delta=0.10)
        self.assertTrue(kit.construct(after, rows[k]["width"], {})["treads"])

    def test_full_gallery_is_not_a_short_landing(self):
        plan = {
            "entry": [545, 130, 5],
            "decks": [[348, 716, 760, 1.3, "low"]],
            "wall": [160, 0, 915, 840],
        }
        self.assertIsNone(kit_rail_posts.measure(plan, pair()))

    def test_rail_depth_requires_useful_stereo_separation(self):
        views = pair()
        views[1]["pose"] = views[0]["pose"]
        views[1]["image"] = views[0]["image"].copy()
        self.assertIsNone(kit_rail_posts.fit([476, 716, 760, 1.17, "low"], views))

    def test_scored_deck_is_frozen_before_evaluation(self):
        from neighbourhood import kit_rail_trial

        rows, _, _, results = kit_rail_trial.replay()
        self.assertEqual(len(rows), 7)
        self.assertEqual([k for k, r in results.items() if r], ["front-142"])

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "Local check images required")
    def test_private_comparison_links_two_trials_and_three_stair_variants(self):
        from neighbourhood import kit_shop_review

        cards = kit_shop_review.cards()
        self.assertEqual(len(cards), 2)
        self.assertEqual(sum(c["scores"][-1][0] for c in cards), 14)
        self.assertEqual(len(cards[1]["landings"]), 3)
        self.assertLess(cards[1]["landings"][2], cards[1]["landings"][0])
