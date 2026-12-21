import os
import unittest

from neighbourhood import kit_triplex_crest as study


class RoofStudy(unittest.TestCase):
    def test_route_conflicts_are_visible(self):
        plan = {
            "flight": [20, 96, [[650, 413, 80], [950, 818, 326]]],
            "entry": [550, 132, 6],
            "going": 30,
            "decks": [
                [0, 0, 0, 1, "plain"],
                [0, 0, 0, 1, "access"],
                [450, 870, 734, 1.96, "low"],
            ],
        }
        self.assertEqual(
            study.conflicts(plan, {"level": 839, "toe": 273}),
            ["upper flight", "front steps", "grade"],
        )
        self.assertFalse(study.conflicts(plan, {"level": 820, "toe": 420}))
        self.assertEqual(study.conflicts(plan, None), ["no curb position"])

    @unittest.skipUnless(os.environ.get("REPLAY_CROPS"), "requires registered cameras")
    def test_recover_drawing_without_promoting_uncertain_stairs(self):
        from neighbourhood import kit_curb_trial

        rows, prior, reserved = study.cohort()
        self.assertEqual(len(rows), 4)
        k = "front-178"
        result = study.predict(
            k, rows[k], prior[k], reserved, kit_curb_trial.sidewalk_index()
        )
        self.assertIsNone(result["skip"])
        self.assertTrue(result["conflicts"])
        self.assertEqual(result["plan"]["access"], "right")
        self.assertTrue(result["plan"]["entry"])
        self.assertGreater(len(result["plan"]["openings"]), 11)
        self.assertNotIn(rows[k]["reserved"], result["used"])
