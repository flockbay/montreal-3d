import os
import unittest

from neighbourhood import kit_approach as trial


class ApproachTests(unittest.TestCase):
    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "local cameras")
    def test_street_level_updates_preserve_the_signed_comparison(self):
        rows, _, frozen = trial.kit_multiview.replay()
        original = trial.kit.signature(frozen)
        proposals = trial.predict(rows, frozen)
        self.assertEqual(trial.kit.signature(frozen), original)
        self.assertEqual(proposals, trial.replay()[2])
        self.assertEqual(proposals["front-010"]["passage"]["views"], 2)
        self.assertEqual(proposals["front-159"]["treads"]["count"], 18)
        cards = trial.cards()
        self.assertEqual(len(cards), 2)
        stair = next(c for c in cards if "errors" in c)
        self.assertEqual(len(stair["errors"]), 2)
        for old, new in zip(*stair["errors"], strict=True):
            self.assertGreater(old, new)

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "local cameras")
    def test_separate_check_views_include_abstentions(self):
        cards = trial.cards()
        self.assertEqual([len(c["views"]) for c in cards], [7, 9])
        self.assertEqual(len(cards[0]["unregistered"]), 1)
        self.assertEqual(len(cards[1]["otherCorners"]), 5)
        for c in cards:
            self.assertEqual(len(c["views"]), len({v["id"] for v in c["views"]}))

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "local cameras")
    def test_show_crest_only_on_supported_facade(self):
        a, b = trial.cards()
        self.assertIsNone(a.get("crest"))
        self.assertEqual(b["crest"]["rise"], 107)
        self.assertGreater(max(box[1] for box in b["models"][1]["boxes"]), 13.6)
