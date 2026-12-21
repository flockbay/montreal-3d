import os
import unittest

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import kit_colonnade as colonnade


def stack(z=1.94, posts=(409, 791), levels=(70, 390)):
    views = []
    for i, x in enumerate([-5, 2, 7, 13]):
        pose = [x, 2.4, 16]
        shift = [i * 5, -i]
        im = np.full((1360, 1200, 3), 76, np.uint8)

        def point(u, y, d=z, pose=pose, shift=shift):
            a, b = arch.project(u, y, d, pose, shift)
            return round(a), 400 + round(b)

        for u in posts:
            corners = [
                point(u + dx, 0, z + dz)[0] for dx in (-12, 12) for dz in (-0.30, -0.06)
            ]
            cv.rectangle(
                im,
                (min(corners), point(u, 70)[1]),
                (max(corners), point(u, 710)[1]),
                (192,) * 3,
                -1,
            )
        for h in levels:
            cv.rectangle(im, point(388, h), point(812, h + 18), (220,) * 3, -1)
        cv.line(im, point(380, -22), point(820, -22), (240,) * 3, 4)
        views.append(
            {
                "id": str(i),
                "pose": pose,
                "shift": shift,
                "image": im,
                "registered": True,
            }
        )
    return views


class Colonnade(unittest.TestCase):
    def test_column_disparity_recovers_decks_despite_bright_rail(self):
        for depth in (1.46, 2.14):
            decks, part = colonnade.fit(stack(depth), 600, [-190, 130, 450])
            for (left, right, y, z, _), level in zip(decks, [70, 390], strict=True):
                self.assertAlmostEqual(left, 388, delta=10)
                self.assertAlmostEqual(right, 812, delta=10)
                self.assertAlmostEqual(y, level, delta=9)
                self.assertAlmostEqual(z, depth, delta=0.08)
            self.assertAlmostEqual(part["width"], 24, delta=3)

    def test_missing_columns_or_deck_abstain(self):
        for vs in (
            stack(posts=(409,)),
            stack(levels=(390,)),
            stack(levels=(70,)),
            stack()[:2],
        ):
            self.assertIsNone(colonnade.fit(vs, 600, [-190, 130, 450]))

    def test_no_disparity_or_unregistered_camera(self):
        vs = stack()
        for v in vs:
            v["pose"] = vs[0]["pose"]
        self.assertIsNone(colonnade.fit(vs, 600, [-190, 130, 450]))
        vs = stack()
        vs[2]["registered"] = False
        self.assertIsNone(colonnade.fit(vs, 600, [-190, 130, 450]))


class Fitting(unittest.TestCase):
    def test_turn_stops_before_the_sidewalk_at_the_estimated_grade(self):
        from neighbourhood import kit_turn

        deck = [380, 820, 371, 2.05, "plain"]
        candidates = list(
            kit_turn.templates(
                deck, [200, -315, 1000, 860], curb={"toe": 510, "level": 839}
            )
        )
        self.assertEqual({side for side, _ in candidates}, {"left", "right", "front"})
        for _, spec in candidates:
            _, end, depth = spec[-1][-1]
            self.assertLessEqual(depth, 510)
            self.assertLessEqual(abs(end - 839), 17)

    def test_canopy_must_be_above_openings_and_supported(self):
        deck = [388, 812, 70, 1.94, "plain"]
        self.assertIsNone(colonnade.canopy(stack(), deck, -190))
        found = colonnade.canopy(stack(levels=(-250, 70, 390)), deck, -190)
        self.assertAlmostEqual(found[2], -250, delta=9)
        self.assertEqual(found[4], "canopy")

    def test_stack_attaches_posts_at_all_levels_without_cutting_the_entry(self):
        p = {
            "decks": [
                [388, 812, y, 1.94, kind]
                for y, kind in [
                    (70, "plain"),
                    (390, "access"),
                    (710, "low"),
                    (-250, "canopy"),
                ]
            ],
            "entry": [600, 132, 5],
            "trim": "#cccccc",
            "wall": [200, -400, 1000, 810],
        }
        part = {"inset": 21, "setback": 18, "width": 24}
        attached = colonnade.attach(p, part)
        self.assertFalse(attached["posts"])
        self.assertEqual(len(attached["details"]), 18)
        self.assertNotIn("details", p)
        self.assertIsNone(colonnade.attach(p | {"entry": [465, 132, 5]}, part))

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "requires working views")
    def test_three_storey_drawing_from_registered_working_photos(self):
        from neighbourhood import kit_multiview, kit_triplex
        from neighbourhood import kit_triplex_trial as t

        rows, _, reserved = t.cohort()
        k = "front-181"
        row = rows[k]
        views, _ = kit_multiview.working(k, row, reserved)
        plan, reason = kit_triplex.draw(
            row["width"], views, kit_multiview.roof(row, views), colonnade=True
        )
        self.assertIsNone(reason)
        self.assertEqual(len(plan["openings"]), 12)
        self.assertTrue(plan["columns"])
        self.assertAlmostEqual(plan["decks"][1][2] - plan["decks"][0][2], 330, delta=16)
