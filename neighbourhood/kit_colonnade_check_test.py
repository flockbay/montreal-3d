import os
import unittest

from neighbourhood import kit_colonnade_check as check


class Checks(unittest.TestCase):
    def test_reject_camera_overlap_and_missing_abstentions(self):
        for check_ids in [["a", "b"], ["c"]]:
            with self.assertRaises(ValueError):
                check.guard(["a", "d"], ["b", "c"], check_ids)
        check.guard(["a", "d"], ["b", "c"], ["c", "b"])

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "local photographs required")
    def test_separate_camera_audit_accounts_for_all_three_views(self):
        result = check.evaluate()
        self.assertEqual(len(result), 1)
        sample = result[0]
        self.assertEqual(len(sample["checks"]), 2)
        self.assertEqual(len(sample["failed"]), 1)
        self.assertEqual(sum(len(c["corners"]) for c in sample["checks"]), 6)
        self.assertEqual(sum(len(c["obs"]["openings"]) for c in sample["checks"]), 12)

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "local photographs required")
    def test_crest_scores_record_earlier_development_view_and_sidewalk_conflicts(self):
        (sample,) = check.crest_checks()
        self.assertEqual(len(sample["checks"]), 3)
        self.assertIn("upper flight", sample["conflicts"])
        self.assertEqual(sum(len(c["corners"]) for c in sample["checks"]), 9)
        self.assertEqual(sum(len(c["obs"]["openings"]) for c in sample["checks"]), 25)
