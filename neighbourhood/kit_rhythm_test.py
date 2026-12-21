import unittest

import cv2 as cv
import numpy as np

from neighbourhood import kit_rhythm as rhythm


def rows(count=3, dx=0):
    im = np.full((1360, 1200, 3), 110, np.uint8)
    for i, n in enumerate((2, count, 1)):
        y = 310 + i * 292
        for x in (-249, 249):
            cv.rectangle(
                im, (550 + dx + x, y), (650 + dx + x, y + 174), (28, 28, 28), -1
            )
        centres = [-106, 106] if n == 2 else [(j - (n - 1) / 2) * 106 for j in range(n)]
        for x in centres:
            w = 44 if i < 2 else 68
            cv.rectangle(
                im,
                (int(600 + x + dx - w), y),
                (int(600 + x + dx + w), y + 215),
                (24, 24, 24),
                -1,
            )
    return [
        {
            "id": str(i),
            "registered": True,
            "pose": [i * 9, 2.4, 15],
            "image": np.roll(im, i * 20, axis=1),
            "shift": [i * 20, 0],
        }
        for i in range(2)
    ]


class RhythmTest(unittest.TestCase):
    def test_translation(self):
        for dx in (-66, 54):
            p = rhythm.fit(8, rows(dx=dx), 10.6)
            self.assertIsNotNone(p)
            self.assertEqual(len(p["openings"]), 12)
            self.assertAlmostEqual(p["openings"][1][1], 450 + dx, delta=14)
            self.assertAlmostEqual(p["openings"][-1][2], 494, delta=14)

    def test_abstains(self):
        self.assertIsNone(rhythm.fit(8, rows(4), 10.6))
        pair = rows()
        pair[1]["image"][:] = 0
        self.assertIsNone(rhythm.fit(8, pair, 10.6))
        self.assertIsNone(rhythm.fit(8, rows()[:1], 10.6))

    def test_extra_upper_opening_is_not_erased(self):
        pair = rows()
        for i, v in enumerate(pair):
            cv.rectangle(
                v["image"], (556 + i * 20, 310), (644 + i * 20, 525), (24, 24, 24), -1
            )
        self.assertIsNone(rhythm.fit(8, pair, 10.6))

    def test_no_floor_geometry_without_fascia(self):
        plan = rhythm.fit(8, rows(), 10.6)
        self.assertEqual(plan["decks"], [])

    def test_uniform_blur_is_insufficient(self):
        pair = rows()
        for v in pair:
            v["image"][:] = 0
        self.assertIsNone(rhythm.fit(8, pair, 10.6))

    def test_no_inferred_middle_door_when_centre_is_blank(self):
        pair = rows()
        for i, v in enumerate(pair):
            cv.rectangle(
                v["image"],
                (550 + i * 20, 590),
                (650 + i * 20, 830),
                (110, 110, 110),
                -1,
            )
        self.assertIsNone(rhythm.fit(8, pair, 10.6))

    def test_no_inferred_lobby_when_centre_is_blank(self):
        pair = rows()
        for i, v in enumerate(pair):
            cv.rectangle(
                v["image"],
                (516 + i * 20, 880),
                (684 + i * 20, 1170),
                (110, 110, 110),
                -1,
            )
        self.assertIsNone(rhythm.fit(8, pair, 10.6))

    def test_no_opening_behind_a_blank_wall_in_both_views(self):
        pair = rows()
        for i, v in enumerate(pair):
            cv.rectangle(
                v["image"],
                (282 + i * 20, 300),
                (418 + i * 20, 503),
                (110, 110, 110),
                -1,
            )
        self.assertIsNone(rhythm.fit(8, pair, 10.6))

    def test_reject_broken_registration_or_crop(self):
        pair = rows()
        pair[1]["registered"] = False
        self.assertIsNone(rhythm.fit(8, pair, 10.6))
        pair = rows()
        pair[1]["image"] = pair[1]["image"][:300]
        self.assertIsNone(rhythm.fit(8, pair, 10.6))


class PairTest(unittest.TestCase):
    def test_reference_crops(self):
        from neighbourhood import kit_district as district

        if not (district.DIST / "hj7400-0.jpg").exists():
            self.skipTest("Private working crop required")
        r = district.examples()["hj7400"]
        p = rhythm.fit(r["width"], district.working("hj7400", r), r["height"])
        self.assertEqual(len(p["openings"]), 12)
        self.assertEqual(
            [
                sum(o[2] == y and o[0] != "sash" for o in p["openings"])
                for y in p["survey"]["heads"]
            ],
            [2, 3, 1],
        )
        self.assertEqual(len(p["decks"]), 2)
        self.assertTrue(rhythm.arch.construct(p, r["width"])["boxes"])
