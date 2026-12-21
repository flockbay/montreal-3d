import unittest

from neighbourhood import kit_consensus as many


class GalleryConsensusTest(unittest.TestCase):
    def test_two_independent_pairs_required(self):
        row = [345, 765, 30, 356, 1.9]
        self.assertFalse(
            many.estimate({("a", "b"): row, ("a", "c"): row, ("a", "d"): row})
        )
        self.assertFalse(
            many.estimate({("a", "b"): row, ("c", "d"): [490, 865, 73, 421, 1.2]})
        )
        rows = {
            ("a", "b"): row,
            ("c", "d"): [351, 769, 32, 354, 1.8],
            ("a", "d"): [500, 870, 84, 396, 2.6],
        }
        self.assertEqual(
            many.estimate(rows),
            [[348, 767, 31, 1.85, "plain"], [348, 767, 355, 1.85, "plain"]],
        )

    def test_sparse_or_divided_support_abstains(self):
        a = [350, 765, 30, 356, 1.9]
        b = [351, 763, 31, 360, 1.45]
        self.assertFalse(
            many.estimate({("a", "b"): a, ("c", "d"): a, ("a", "c"): b, ("b", "d"): b})
        )

    def test_inputs_exclude_all_check_cameras(self):
        used = {
            k: many.supplementary(k, r, {"x", "y"})
            for k, r in [
                (
                    "front-183",
                    {"views": [{"id": "1238664380553020"}, {"id": "428762526591878"}]},
                )
            ]
        }
        self.assertNotIn("1238664380553020", used["front-183"])
        self.assertTrue(used["front-183"])
        self.assertFalse(
            many.supplementary(
                "front-183",
                {"views": [{"id": "1238664380553020"}, {"id": "428762526591878"}]},
                set(used["front-183"]),
            )
        )
