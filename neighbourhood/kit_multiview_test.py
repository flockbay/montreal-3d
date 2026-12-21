import os
import unittest

from neighbourhood import kit_multiview as study


class MultiviewTests(unittest.TestCase):
    def test_camera_pool_excludes_every_reserved_position(self):
        rows, prior, reserved = study.cohort()
        self.assertEqual(len(rows), 10)
        for k, row in rows.items():
            self.assertFalse({v["id"] for v in row["views"]} & reserved)
            self.assertTrue(row["reserved"] in reserved)
            self.assertTrue(row["face"]["floors"] == 2 or prior[k]["auto"] is None)

    def test_reserved_or_duplicate_pose_fails_closed(self):
        with self.assertRaisesRegex(ValueError, "camera"):
            study.guard(["1", "2", "3", "4"], {"3"})
        with self.assertRaisesRegex(ValueError, "camera"):
            study.guard(["1", "2", "2"], {"5"})

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "local cameras")
    def test_replay_geometry_and_refusals(self):
        rows, prior, results = study.replay()
        tree = study.kit_curb_trial.sidewalk_index()
        _, _, reserved = study.cohort()
        for k, row in rows.items():
            self.assertEqual(
                study.predict(k, row, prior[k], reserved, tree), results[k], k
            )
