import unittest
from collections import Counter

import numpy as np

from neighbourhood import block_entrances as doors


class Entrance(unittest.TestCase):
    def test_votes_from_two_angles_are_order_independent(self):
        image = np.full((210, 180), 90, np.uint8)
        image[40:171, 76:120] = 220
        box = {"x": 0.3, "y": 0.2, "w": 0.35, "h": 0.6}
        first = doors.texture(image, box, 4, 4)
        other = doors.texture(image.T.copy(), box, 4, 4)
        self.assertTrue(np.isfinite(first).all())
        self.assertFalse(np.allclose(first, other))
        np.testing.assert_allclose(doors.pair(first, other), doors.pair(other, first))

    def test_labels_never_train_on_unreadable_views(self):
        marks = doors.annotations()
        self.assertEqual(Counter(marks.values()), {"door": 59, "window": 75})
        self.assertEqual(len(marks), 134)
        with self.assertRaisesRegex(ValueError, "stale"):
            doors.annotations([["a", 0, 0, "1", "2", "window"]])

    def test_inference_never_uses_the_truth_of_the_evaluation_samples(self):
        train = np.array([[1, 0], [1.1, 0], [0, 1], [0, 1.1]])
        test = np.array([[1, 0], [0, 1]])
        estimates = doors.predict(train, [1, 1, -1, -1], test)
        self.assertGreater(estimates[0], 0)
        self.assertLess(estimates[1], 0)
        self.assertTrue(np.isfinite(estimates).all())

    def test_street_folds_have_no_shared_panoramas(self):
        items = [
            {"street": "one", "views": ["a", "b"]},
            {"street": "two", "views": ["b", "c"]},
            {"street": "two", "views": ["d", "e"]},
        ]
        train, test = doors.split(items, "one")
        self.assertEqual([2], train)
        self.assertEqual([0], test)

    def test_lower_context_at_ground_does_not_sample_past_the_map(self):
        features = np.arange(2 * 8 * 16 * 16).reshape(2, 8, 16, 16).astype("f")
        box = {"x": 0.97, "y": 0.92, "w": 0.03, "h": 0.08}
        vector = doors.embedding([features], box)
        self.assertEqual(vector.shape, (16,))
        self.assertTrue(np.isfinite(vector).all())
        np.testing.assert_allclose(vector, doors.embedding([features[::-1]], box))

    def test_only_high_score_windows_can_be_reclassified(self):
        boxes = [
            {"kind": "window", "x": 0.12, "y": 0.31},
            {"kind": "door", "x": 0.3, "y": 0.39},
            {"kind": "balcony", "x": 0.2, "y": 0.43},
            {"kind": "window", "x": 0.58, "y": 0.3},
        ]
        original = [{"address": "a", "openings": boxes}]
        scores = {doors.key("a", b): 0.3 for b in boxes[:3]}
        proposed = doors.relabel(original, scores, 0.25)
        self.assertEqual(
            [b["kind"] for b in proposed[0]["openings"]],
            ["door", "door", "balcony", "window"],
        )
        self.assertEqual(original[0]["openings"][0]["kind"], "window")
        self.assertEqual(doors.relabel(original, scores, 0.5), original)

    def test_cross_fit_never_uses_a_panorama_in_both_roles(self):
        items = []
        for i, street in enumerate(["a", "a", "b", "b", "c", "c"]):
            items.append(
                {
                    "key": (str(i), 0, 0),
                    "views": [str(i)],
                    "street": street,
                    "texture": [i % 2, i % 2],
                }
            )
        labels = {r["key"]: "door" if i % 2 else "window" for i, r in enumerate(items)}
        scores = doors.cross_fit(items, labels)
        self.assertGreater(scores[items[1]["key"]], 0)
        labels[items[1]["key"]] = "window"
        self.assertEqual(
            scores[items[1]["key"]], doors.cross_fit(items, labels)[items[1]["key"]]
        )

    def test_four_more_panoramas_for_transfer(self):
        transfer = doors.transfer_marks()
        self.assertEqual(len(transfer), 24)
        self.assertEqual(len({r["camera"] for r in transfer}), 4)
        self.assertEqual(sum(len(r["doors"]) for r in transfer), 55)
        with self.assertRaisesRegex(ValueError, "Shared"):
            doors.transfer_marks(
                [{"camera": transfer[0]["camera"], "address": "other"}], transfer
            )

    def test_projected_trial_keeps_every_wall_and_original_coordinates(self):
        panels = doors.read(doors.WORK / "panels.json")
        rows = doors.review({}, panels)
        self.assertEqual(rows["transfer"]["visible"], 23)
        self.assertEqual(rows["transfer"]["viewer"]["door_as_door"], 3)
        self.assertEqual(rows["changed"], 0)
        self.assertEqual(rows["opening"]["viewer"]["positions"], 78)

    def test_layout_counts_identify_actual_panel_changes(self):
        before = [
            {"address": "a", "openings": [{"kind": "window"}, {"kind": "window"}]}
        ]
        after = [
            {
                "address": "a",
                "openings": [{"kind": "window"}, {"kind": "door"}, {"kind": "balcony"}],
            }
        ]
        self.assertEqual(doors.door_gain(before, after), 1)
        with self.assertRaisesRegex(ValueError, "same walls"):
            doors.door_gain(before, [])
