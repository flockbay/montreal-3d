import unittest

import cv2 as cv
import numpy as np

from neighbourhood import kit_register as reg


class RegistrationTest(unittest.TestCase):
    def setUp(self):
        rng = np.random.default_rng(50)
        self.wall = cv.GaussianBlur(
            rng.integers(0, 255, (1360, 1200), np.uint8), (9, 9), 1.8
        )
        self.views = [self.view("east", 0, 0), self.view("west", -48, 4)]
        self.test = self.view("check", 110, -8)
        self.test["shift"] = [0, 0]

    def view(self, k, x, y):
        shifted = cv.warpAffine(
            self.wall, np.float32([[1, 0, x], [0, 1, y]]), (1200, 1360)
        )
        return {
            "id": k,
            "registered": True,
            "shift": [x, y],
            "image": cv.cvtColor(shifted, cv.COLOR_GRAY2BGR),
        }

    def test_registration_does_not_see_corner_bands(self):
        report = reg.align(self.views, self.test, 8)
        self.assertEqual(report["shift"], [110, -8])
        for v in [*self.views, self.test]:
            for lo, hi in [(266, 548), (635, 895)]:
                v["image"][lo:hi] = 0
        self.assertEqual(reg.align(self.views, self.test, 8), report)

    def test_exclude_sky_and_parapet(self):
        bands = ((525, 740), (755, 940), (940, 1120))
        report = reg.align(self.views, self.test, 8, bands)
        self.assertEqual(report["shift"], [110, -8])
        self.test["image"][:525] = 0
        self.assertEqual(reg.align(self.views, self.test, 8, bands), report)

    def test_require_two_independent_consistent_sources(self):
        self.views[0]["id"] = "check"
        with self.assertRaises(ValueError):
            reg.align(self.views, self.test, 8)
        self.views[0] = self.view("a", 0, 0)
        self.views[1]["shift"][0] += 80
        self.assertIsNone(reg.align(self.views, self.test, 8)["shift"])
        self.views[1]["image"][:] = 0
        self.assertIsNone(reg.align(self.views, self.test, 8)["shift"])

    def test_repeated_and_concentrated_votes_abstain(self):
        votes = [(i % 2, x, 72, 4) for i, x in enumerate(range(0, 800, 100))]
        self.assertIsNone(
            reg.mode(votes + [(band, x, 152, 4) for band, x, _, _ in votes])
        )
        self.assertIsNone(reg.mode([(0, x, u, v) for _, x, u, v in votes]))
        self.assertIsNone(reg.mode([(t, x / 10, u, v) for t, x, u, v in votes]))

    def test_local_camera_controls_and_two_missed_entrances(self):
        import os

        if not os.environ.get("REPLAY_CROPS"):
            self.skipTest("Private municipal photos required")
        from neighbourhood import kit_register_check as report

        controls = list(report.audit())
        overlap = [d for _, _, _, d in controls if d is not None]
        self.assertEqual(len(controls), 27)
        self.assertEqual(len(overlap), 14)
        self.assertLess(max(overlap), 6)
        self.assertEqual(
            sum(not known and shift is not None for _, known, shift, _ in controls), 7
        )
        self.assertTrue(
            all(
                shift is not None
                for k, _, shift, _ in controls
                if k in ("front-171", "front-183")
            )
        )
        cards = report.cards()
        self.assertEqual([len(card["views"]) for card in cards], [6, 7])
        for card in cards:
            self.assertEqual(card["views"][0]["label"], "Check")
            self.assertEqual(len(card["models"]), 2)
            self.assertNotEqual(card["models"][0], card["baseline"])

    def test_pooling_requires_support_that_survives_removing_any_one_camera(self):
        ballots = [
            [(i % 2, 100 + i * 105, 58 + j, 1) for i in range(j, j + 4)]
            for j in range(4)
        ]
        self.assertAlmostEqual(reg.consensus(ballots)["shift"][0], 59.5, delta=1)
        self.assertFalse(reg.consensus(ballots[:2]))
        # A distinct set of patches on one camera supplies all the lateral spread.
        narrow = [
            [(i % 2, 100 + i * 10, 58 + j, 1) for i in range(4)] for j in range(3)
        ]
        self.assertFalse(reg.consensus([*narrow, ballots[-1]]))

    def test_multiple_cameras_exclude_balcony_bands_and_detect_camera_reuse(self):
        sources = [
            *self.views,
            self.view("other", 80, -6),
            self.view("further", -85, 3),
        ]
        result = reg.pool(sources, self.test, 8)
        self.assertEqual(result["shift"], [110, -8])
        for source in [self.test, *sources]:
            source["image"][266:548] = 0
            source["image"][635:895] = 0
        self.assertEqual(result, reg.pool(sources, self.test, 8))
        with self.assertRaises(ValueError):
            reg.pool(sources + [self.test], self.test, 8)
