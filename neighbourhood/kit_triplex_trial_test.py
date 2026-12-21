import os
import unittest

from neighbourhood import kit_triplex_trial as trial


class TriplexTrial(unittest.TestCase):
    def test_extra_views_cannot_include_primary_checks(self):
        rows = {"a": {"reserved": "one"}, "b": {"reserved": "two"}}
        with self.assertRaises(ValueError):
            trial.guard(rows, {"a": {"used": ["third", "two"]}})
        with self.assertRaises(ValueError):
            trial.guard(rows, {"a": {"used": ["third", "third"]}})

    @unittest.skipUnless(os.environ.get("REPLAY_CROPS"), "needs local cameras")
    def test_replay_triplexes(self):
        rows, _, results = trial.replay()
        self.assertEqual(rows.keys(), results.keys())
        for r in results.values():
            self.assertNotEqual(bool(r["plan"]), bool(r["skip"]))
            if not r["plan"]:
                continue
            self.assertGreaterEqual(len(r["used"]), 4)
            p = r["plan"]
            l, t, right, bottom = p["wall"]
            for _, x1, y1, x2, y2 in p["openings"]:
                self.assertTrue(l <= x1 < x2 <= right and t <= y1 < y2 < bottom)
            for i, (_, x, y, a, b) in enumerate(p["openings"]):
                for _, x2, y2, a2, b2 in p["openings"][i + 1 :]:
                    self.assertTrue(a <= x2 or b <= y2 or a2 <= x or b2 <= y)


class Comparisons(unittest.TestCase):
    def test_marked_camera_cannot_score_a_drawing_that_used_it(self):
        from neighbourhood import kit_triplex_check

        with self.assertRaises(ValueError):
            kit_triplex_check.compare(
                {"used": ["same"], "plan": None}, {"id": "same"}, {"id": "same"}
            )

    def test_unfitted_hypothesis_has_no_independent_score(self):
        from neighbourhood import kit_triplex_check

        self.assertIsNone(
            kit_triplex_check.compare(
                {"used": ["a"], "plan": None}, {"id": "b"}, {"id": "b"}
            )
        )
