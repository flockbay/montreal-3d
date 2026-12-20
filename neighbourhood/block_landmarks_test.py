"""Compare projected panel centres with visible openings in a separate view."""

import unittest

from neighbourhood import block_landmarks as lm


class Landmarks(unittest.TestCase):
    def test_pair_by_geometry_without_using_the_labels(self):
        truth = [("door", 1, 2), ("window", 2, 2)]
        predicted = [("window", 1, 2), ("door", 2, 2)]
        self.assertEqual(lm.associate(truth, predicted, 1.1), ["window", "door"])
        self.assertEqual(lm.associate(truth, predicted[:1], 1.1), ["window", None])
        self.assertEqual(lm.associate(truth, [], 0.6), [None, None])
        self.assertEqual(lm.associate([], predicted, 0.6), [])

    def test_assignment_prefers_two_feasible_matches(self):
        truth = [("door", 1.0, 1.0), ("window", 1.65, 1.0)]
        predicted = [("window", 1.10, 1.0), ("door", 0.6, 1.0)]
        self.assertEqual(lm.associate(truth, predicted, 0.6), ["door", "window"])
        self.assertEqual(lm.associate(truth, predicted, 0.35), ["window", None])

    def test_wall_metres_share_the_ground_plane(self):
        boxes = [
            {"kind": "door", "x": 0.25, "y": 0.5, "w": 0.25, "h": 0.5},
            {"kind": "balcony", "x": 0.2, "y": 0.4, "w": 0.5, "h": 0.05},
        ]
        self.assertEqual(lm.centres(boxes, 8, 6), [("door", 3, 1.5)])
        self.assertEqual(
            lm.reference({"doors": [[150, 325]], "windows": []}, 8, 8),
            [("door", 3, 1.5)],
        )
        with self.assertRaises(ValueError):
            lm.reference({"windows": [[23, 422]], "doors": []}, 8, 8)

    def test_split_validation_includes_unmarked_walls(self):
        with self.assertRaisesRegex(ValueError, "Shared"):
            lm.check_views(
                [{"address": "a", "camera": "b", "windows": [], "doors": []}],
                {("a", "b")},
                {"b"},
            )
        with self.assertRaisesRegex(ValueError, "Missing"):
            lm.check_views([{"address": "a", "camera": "b"}], {("z", "b")}, set())

    def test_blind_review_keeps_abstentions_in_sample(self):
        result = lm.compare()
        self.assertEqual(len(result), 32)
        self.assertEqual(len({r["address"] for r in result}), 32)
        totals = lm.summarize(result)
        self.assertEqual(totals["doors"], 42)
        self.assertEqual(totals["windows"], 70)
        self.assertLess(totals["visible"], 32)
        self.assertEqual(totals["grid"]["door_as_door"], 0)
        self.assertTrue(
            all(r["grid"] == r["viewer"] for r in result if r["street"] == "rue Berri")
        )
