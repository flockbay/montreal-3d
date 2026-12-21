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
