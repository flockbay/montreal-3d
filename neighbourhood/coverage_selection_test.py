import unittest

from neighbourhood import coverage_selection as selection


class SelectionTests(unittest.TestCase):
    def test_reuse_and_shared_views(self):
        rows = [{"a", "b"}, {"b", "c"}, {"d"}]
        self.assertEqual(selection.choose(rows, {"d"}), ["b"])
        self.assertEqual(selection.choose(rows, set()), ["b", "d"])

    def test_centered_first_view_may_need_two_more(self):
        groups = selection.supplements(
            {"left": -3, "center": 0, "right": 3}, {"center"}
        )
        self.assertEqual(groups, [{"left"}, {"right"}])
        self.assertEqual(
            selection.supplements({"x": 0, "y": 4, "z": 9}, {"y"}), [{"x", "z"}]
        )

    def test_district_replay(self):
        result = selection.plan()
        self.assertEqual(
            result["coverage"], {"one": 6063, "frontal": 5942, "pair": 5786}
        )
        self.assertFalse(set(result["first"]) & set(result["additional"]))
        self.assertLess(len(result["first"]) + len(result["additional"]), 10000)

    def test_blind_selection_excludes_cached_knowledge(self):
        result = selection.plan(reuse=False)
        self.assertEqual(result["cached"], 0)
        self.assertEqual(result["comparison"]["sections"], 57)
        self.assertLessEqual(
            result["comparison"]["screened_hit"], result["comparison"]["screened_total"]
        )
