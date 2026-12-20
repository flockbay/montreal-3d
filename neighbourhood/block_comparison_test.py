import unittest

from neighbourhood import block_comparison as view


class Comparison(unittest.TestCase):
    def test_summary_keeps_regressions_and_missing_checks_visible(self):
        scores = [[22, 18], [31, 32], [16, 16], None]
        rows = [
            {"error": s, "edits": ["wall"] if i != 2 else []}
            for i, s in enumerate(scores)
        ]
        self.assertEqual(
            view.summary(rows),
            {
                "total": 4,
                "changed": 3,
                "better": 1,
                "worse": 1,
                "same": 1,
                "missing": 1,
            },
        )

    def test_pilot_shows_previous_model_and_separate_cameras(self):
        folder = view.OUT / "pilot"
        if not (folder / "report.json").exists():
            self.skipTest("Pilot report required")
        items = view.collect(folder)
        self.assertEqual(len(items), 10)
        self.assertNotEqual(items[0]["fit"][0], items[0]["audit"][0])
        self.assertNotEqual(items[0]["fit"][1], items[0]["fit"][2])
        self.assertEqual(items[0]["fit"][1][:16], "data:image/jpeg;")
        self.assertIn("layout", items[0]["edits"])

    def test_no_visible_opening_means_no_colour_verdict_in_either_direction(self):
        for raw in ([32, 37], [77, 52]):
            self.assertIsNone(view.scorable({"rgb": raw, "overlap": [None, None]}))
            self.assertEqual(view.scorable({"rgb": raw, "overlap": [0.3, 0.4]}), raw)
