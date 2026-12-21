import unittest

import numpy as np

from neighbourhood import stairwell_survey as survey


class StairwellSurvey(unittest.TestCase):
    def test_split_only_supported_wings(self):
        x = np.r_[np.arange(0, 3, 0.08), 4.0, np.arange(5, 8, 0.1)]
        points = np.column_stack([x, x * 0.01 + 1, 10.6 + x * 0.02])
        wings = survey.returns(points, 10.0, 11.0)
        self.assertEqual(len(wings), 2)
        self.assertAlmostEqual(wings[0]["end"], 2.96)
        self.assertAlmostEqual(wings[1]["start"], 5.0)
        self.assertGreater(wings[1]["front"], 1.0)
        self.assertEqual(survey.returns(points, 3.0, 4.0), [])

    def test_shape_match(self):
        shape = np.array([[11.0, 6.0, 11.0], [13.0, 13.0, 13.0]])
        choices = np.array([np.full((2, 3), 13), shape + 0.25, shape])
        s = survey.distance(choices, shape[None])
        self.assertAlmostEqual(s[2], 0)
        self.assertGreater(s[0], s[1])

    def test_real_scan(self):
        r = survey.measure()
        self.assertEqual(len(r["wings"]), 4)
        self.assertEqual(len(r["flights"]), 3)
        self.assertTrue(all(10 < w["height"] < 11.5 for w in r["wings"]))
        self.assertTrue(12 < r["ridge"] < 15)

    def test_search(self):
        r = survey.search()
        self.assertEqual(len(r["candidates"]), 10)
        self.assertNotIn(428, [c["roof"] for c in r["candidates"]])
        self.assertEqual(len({c["roof"] for c in r["candidates"]}), 10)
        self.assertGreater(r["checked"], 1000)
        self.assertTrue(all(c["status"] == "unverified" for c in r["candidates"]))

    def test_review_corresponds_to_shortlist(self):
        import json
        from pathlib import Path

        notes = json.loads(
            Path(survey.__file__).with_name("stairwell_survey_reviews.json").read_text()
        )
        rows = survey.search()["candidates"]
        self.assertEqual({row["address"] for row in rows}, set(notes))
        self.assertEqual(sum(bool(row["photos"]) for row in notes.values()), 8)
        self.assertTrue(
            all(
                len(row["photos"]) >= 2
                for row in notes.values()
                if row["status"] == "partial"
            )
        )
