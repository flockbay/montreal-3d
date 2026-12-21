import unittest

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import kit_posts


def balconies(z=1.94, missing=False):
    views = []
    for j, (x, zcam) in enumerate([(-4, 15), (10, 16)]):
        pose = [x, 2.4, zcam]
        shift = [j * 60, j * 9]
        im = np.full((1360, 1200, 3), 90, np.uint8)

        def at(u, y, pose=pose, shift=shift):
            a, b = arch.project(u, y, z, pose, shift)
            return round(a), round(b + 400)

        for u in (415, 785):
            cv.line(im, at(u, 71), at(u, 700), (220,) * 3, 10)
        for h in [395] if missing else [71, 395]:
            cv.rectangle(im, at(400, h), at(800, h + 18), (230,) * 3, -1)
        views.append(
            {
                "id": str(j),
                "pose": pose,
                "shift": shift,
                "image": im,
                "registered": True,
            }
        )
    return views


class PostTest(unittest.TestCase):
    def test_post_disparity_measures_shared_depth(self):
        for z in (1.37, 1.94, 2.31):
            decks = kit_posts.fit(8, balconies(z))
            self.assertEqual(len(decks), 2)
            for (a, b, h, depth, _), level in zip(decks, [71, 395], strict=True):
                self.assertAlmostEqual(a, 400, delta=12)
                self.assertAlmostEqual(b, 800, delta=12)
                self.assertAlmostEqual(h, level, delta=10)
                self.assertAlmostEqual(depth, z, delta=0.10)

    def test_wall_and_single_floor_are_insufficient(self):
        self.assertFalse(kit_posts.fit(8, balconies(z=0)))
        self.assertFalse(kit_posts.fit(8, balconies(missing=True)))
        self.assertFalse(kit_posts.fit(8, balconies()[:1]))

    def test_unresolved_depth_is_withheld(self):
        first = (2.94, [332, 728, 108, 417, 1.3])
        second = (2.91, [342, 748, 119, 424, 2.0])
        self.assertFalse(kit_posts.choose([first, second]))
        self.assertFalse(kit_posts.choose([(1.7, first[1])]))
        self.assertTrue(kit_posts.choose([first]))

    def test_incomplete_inventory_abstains(self):
        self.assertFalse(kit_posts.fit(4.1, balconies()))
        self.assertFalse(kit_posts.fit(8, []))


class TrialTest(unittest.TestCase):
    def test_stacks_use_two_new_check_cameras(self):
        from neighbourhood import kit_gallery_trial as trial

        rows = trial.cohort()
        self.assertEqual(len(rows), 6)
        self.assertEqual(len({r["reserved"] for r in rows.values()}), 2)
        self.assertTrue(
            all(r["face"]["street"] == "rue Saint-Denis" for r in rows.values())
        )

    def test_frozen_plans_join_their_landings(self):
        from neighbourhood import kit_gallery_trial as trial

        rows, results = trial.replay()
        self.assertEqual(set(rows), set(results))
        self.assertEqual(sum(bool(r["posts"]) for r in results.values()), 4)
        self.assertEqual(sum(bool(r["plan"]) for r in results.values()), 5)
        for r in results.values():
            p = r["plan"]
            if not p:
                continue
            upper, lower, ground = p["decks"][:3]
            self.assertEqual(p["flight"][2][0][1], lower[2])
            self.assertEqual(p["flight"][2][-1][1], p["wall"][3])
            for o in p["openings"]:
                if o[0] == "glazed":
                    self.assertIn(o[4], [upper[2], lower[2]])
                if o[0] == "double":
                    self.assertEqual(o[4], ground[2])
