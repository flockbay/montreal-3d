import os
import unittest

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import kit_fascia


def working():
    views = []
    for i, pose in enumerate([[-5, 2.4, 15], [9, 2.4, 14]]):
        image = np.full((1360, 1450, 3), 65, np.uint8)
        a, b = [arch.project(x, 432, 1.62, pose, [0, 0]) for x in [434, 970]]
        cv.rectangle(
            image,
            (round(a[0]), 400 + round(a[1])),
            (round(b[0]), 431 + round(b[1])),
            (200,) * 3,
            -1,
        )
        views.append(
            {
                "id": str(i),
                "image": image,
                "pose": pose,
                "shift": [0, 0],
                "registered": True,
            }
        )
    return views


class LedgeTest(unittest.TestCase):
    def test_gallery_can_extend_away_from_left_stair(self):
        deck = kit_fascia.ledge(working(), [200, 0, 1000, 860], [535, 665, 423], "left")
        for actual, target in zip(deck[:3], [434, 970, 432], strict=True):
            self.assertAlmostEqual(actual, target, delta=12)
        self.assertAlmostEqual(deck[3], 1.62, delta=0.08)

    def test_no_intrusion_into_neighbour_or_stair_bay(self):
        views = working()
        self.assertFalse(
            kit_fascia.ledge(views, [200, 0, 800, 860], [535, 665, 423], "left")
        )
        self.assertFalse(
            kit_fascia.ledge(views, [200, 0, 1000, 860], [535, 665, 423], "right")
        )

    def test_two_separate_views_required(self):
        views = working()
        views[1]["id"] = views[0]["id"]
        self.assertFalse(
            kit_fascia.ledge(views, [200, 0, 1000, 860], [535, 665, 423], "left")
        )
        views = working()
        views[1]["image"][:] = 60
        self.assertFalse(
            kit_fascia.ledge(views, [200, 0, 1000, 860], [535, 665, 423], "left")
        )

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "Local panoramas required")
    def test_fits_supported_gallery_preserving_grade_and_flight_foot(self):
        from neighbourhood import kit, kit_duplex_trial, kit_ledge

        rows, fits = kit_duplex_trial.replay()
        for k in ["front-008", "front-019", "front-021"]:
            plan = fits[k]["plan"]
            signature = kit.signature(plan)
            result = kit_ledge.measure(rows[k], plan)
            self.assertEqual(kit.signature(plan), signature)
            if k != "front-008":
                self.assertFalse(result)
                continue
            self.assertEqual(result["wall"], plan["wall"])
            self.assertEqual(result["flight"][2][-1], plan["flight"][2][-1])
            self.assertEqual(result["entry"], plan["entry"])
            self.assertEqual(result["decks"][0][2], result["flight"][2][0][1])
            self.assertEqual(result["decks"][0][0], result["flight"][2][0][0])
            self.assertEqual(result["decks"][0][:2], result["decks"][1][:2])
            self.assertGreater(result["decks"][0][1] - result["decks"][0][0], 500)
            self.assertTrue(kit.construct(result, rows[k]["width"], {})["flight"])

    def test_one_ledge_from_seven_duplex_trials(self):
        from neighbourhood import kit_ledge

        rows, base, fits = kit_ledge.replay()
        self.assertEqual(len(rows), 7)
        self.assertEqual([k for k, f in fits.items() if f], ["front-008"])
        self.assertEqual(sum(bool(r["plan"]) for r in base.values()), 3)

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "Local panoramas required")
    def test_compare_one_visible_corner_without_refitting(self):
        from neighbourhood import kit_ledge_check

        cards = kit_ledge_check.cards()
        self.assertEqual(len(cards), 1)
        card = cards[0]
        self.assertEqual(card["views"][0]["id"], "1683767242173653")
        self.assertEqual(len(card["errors"]), 2)
        self.assertIn("24 cm", card["note"])
        self.assertLess(card["errors"][1][1], card["errors"][0][1])
