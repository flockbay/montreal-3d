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


class Selection(unittest.TestCase):
    def test_keep_ground_access_and_dont_collapse_a_confirmed_pair(self):
        p = {
            "wall": [200, -410, 1010, 805],
            "flight": [20, 100, []],
            "openings": [["panel", 410, 430, 504, 734], ["panel", 525, 430, 619, 734]],
            "decks": [],
        }
        missing = p | {"flight": None}
        merged = p | {"openings": [["double", 417, 430, 603, 738]]}
        self.assertFalse(trial.use(p, missing))
        self.assertFalse(trial.use(p, merged))
        self.assertTrue(trial.use(None, p))
        self.assertFalse(trial.use(p, None))

    def test_strong_two_storey_layout_kept_when_landing_span_is_similar(self):
        entry = ["panel", 410, 430, 504, 734]
        p = {
            "wall": [200, -410, 1010, 805],
            "flight": [20, 100, []],
            "openings": [entry],
            "decks": [[360, 722, 24, 1.5, "plain"], [360, 722, 338, 1.5, "access"]],
        }
        self.assertFalse(trial.use(p, p))
        self.assertTrue(
            trial.use(
                p,
                p
                | {
                    "decks": [
                        [280, 810, 30, 1.45, "plain"],
                        [280, 810, 345, 1.45, "access"],
                    ]
                },
            )
        )

    def test_unresolved_site_conflict_prevents_automatic_promotion(self):
        row = {"width": 8}
        plan = {
            "wall": [200, -400, 1000, 840],
            "openings": [["glazed", 545, 445, 665, 742]],
            "brick": "#886644",
            "iron": "#353231",
            "trim": "#ccbbaa",
            "stone": "#aa9977",
        }
        previous = {"plan": None}
        fit = {"plan": plan, "used": ["w1", "w2"], "conflicts": ["upper flight"]}
        self.assertIs(trial.choose(row, previous, fit, "triplex"), previous)
        candidate = trial.choose(row, previous, fit | {"conflicts": []}, "triplex")
        self.assertEqual(candidate["family"], "triplex")
        self.assertTrue(candidate["model"]["panels"])
