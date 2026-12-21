import os
import unittest

from neighbourhood import kit_multiview_check as check


class ComparisonTests(unittest.TestCase):
    def test_marks_cannot_count_other_cameras(self):
        with self.assertRaisesRegex(ValueError, "camera"):
            check.score({"id": "b"}, {"id": "a"}, None, None)

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "local cameras")
    def test_display_accepted_drawings_and_corner_regression(self):
        cards = check.cards()
        self.assertEqual(len(cards), 3)
        self.assertEqual(cards[0]["counts"], [[8, 4, 6], [12, 0, 3]])
        self.assertEqual(cards[1]["counts"], [[0, 10, 0], [10, 0, 0]])
        self.assertGreater(cards[1]["corners"][1][1], cards[1]["corners"][1][0])
        self.assertEqual(len(cards[2]["corners"]), 3)
        for c in cards:
            self.assertEqual(len(c["views"]), len({v["id"] for v in c["views"]}))
            self.assertEqual(len(c["models"]), 2)
