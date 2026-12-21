import os
import unittest

from neighbourhood import kit_colonnade_trial as trial


class Trial(unittest.TestCase):
    def test_routes_require_a_clear_winner_and_concordant_views(self):
        a = {"side": "left", "score": 0.19, "votes": [0.22, 0.16, 0.19]}
        b = {"side": "right", "score": 0.15, "votes": [0.15, 0.14, 0.16]}
        self.assertEqual(trial.winner([a, b]), a)
        self.assertIsNone(trial.winner([a, b | {"score": 0.18}]))
        self.assertIsNone(trial.winner([a | {"votes": [0.37, 0.09, 0.11]}, b]))
        self.assertIsNone(trial.winner([a]))

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "local photographs required")
    def test_accept_columns_only_with_a_supported_approach(self):
        from neighbourhood import kit_batch, kit_curb_trial

        rows, prev, reserved = trial.cohort()
        self.assertEqual(len(rows), 7)
        k = "front-181"
        r = trial.predict(
            k, rows[k], prev[k], reserved, kit_curb_trial.sidewalk_index()
        )
        self.assertIsNone(r["skip"])
        self.assertFalse(set(r["used"]) & reserved)
        p = r["plan"]
        self.assertEqual(p["access"], "left")
        self.assertFalse(kit_batch.flags(p))
        self.assertEqual(
            [d[4] for d in p["decks"]], ["plain", "access", "low", "canopy"]
        )
        self.assertEqual(p["entry"][2], 5)
        self.assertEqual(p["flight"][2][-1][1], p["wall"][-1])
        self.assertLessEqual(p["flight"][2][-1][2], r["curb"]["toe"])
        self.assertFalse(p["posts"])
        self.assertGreater(len(p["details"]), 18)
