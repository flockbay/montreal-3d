import os
import unittest

import numpy as np

from neighbourhood import kit_uprights as posts


class SupportTest(unittest.TestCase):
    def test_both_edges_of_paint_must_be_visible(self):
        area = np.zeros((120, 80, 3), dtype=np.uint8)
        area[:, 20:40] = [40, 80, 119]
        self.assertEqual(posts.band(area), 20)
        self.assertIsNone(posts.band(area[:, 30:]))
        self.assertIsNone(posts.band(area[:, :, ::-1]))
        area[:80] = 0
        self.assertIsNone(posts.band(area))

    def test_square_and_cap_follow_deck_bounds(self):
        plan = {
            "posts": True,
            "trim": "#ae6712",
            "decks": [
                [300, 700, 120, 1.8, "plain"],
                [300, 700, 420, 1.8, "access"],
                [300, 700, 720, 1.8, "low"],
            ],
        }
        revised = posts.finish(plan, 20)
        self.assertTrue(plan["posts"])
        self.assertFalse(revised["posts"])
        columns = [d for d in revised["details"] if d[3] > 100]
        self.assertEqual(len(columns), 2)
        self.assertEqual(columns[0], [310, 376.5, 20, 687, 170, 20, "#ae6712"])
        self.assertEqual(columns[1][0], 690)
        self.assertEqual(revised["trim"], "#dedbd2")

    @unittest.skipUnless(
        os.environ.get("REPLAY_CROPS"), "Private municipal photos required"
    )
    def test_cohort(self):
        from neighbourhood import kit_district as dk
        from neighbourhood import (
            kit_frontage_trial,
            kit_gallery_trial,
        )

        selected = []
        for rows, results in (kit_frontage_trial.replay(), kit_gallery_trial.replay()):
            for k, row in rows.items():
                r = results[k]
                decks = r["automatic"]["decks"] if "automatic" in r else r["posts"]
                if decks and posts.fit(decks, dk.working(k, row)):
                    selected.append(k)
        self.assertEqual(selected, ["wing7486"])
