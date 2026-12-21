import unittest

from neighbourhood import kit_district as district
from neighbourhood import kit_screen as screen


class ScreeningTest(unittest.TestCase):
    def test_prior_streets_and_photos_stay_out(self):
        excluded = district.examples()
        names = {r["name"] for r in excluded.values()}
        prior = {v["id"] for r in excluded.values() for v in r["views"]} | {
            r["reserved"] for r in excluded.values()
        }
        targets = list(screen.pool())
        self.assertTrue(targets)
        self.assertEqual(len(targets), len({k for k, *_ in targets}))
        for key, face, left, right in targets:
            self.assertNotIn(face["address"], names)
            self.assertFalse("Chateaubriand" in face["street"])
            self.assertTrue(prior.isdisjoint(set(left) | set(right)))
            self.assertFalse(set(left) & set(right))

    def test_failure_is_counted_and_cannot_have_a_model(self):
        self.assertEqual(
            screen.summary(
                [
                    {"skip": "no pair"},
                    {"skip": "no pair"},
                    {"skip": None, "mode": "stack"},
                ]
            ),
            {"total": 3, "skipped": {"no pair": 2}, "drafts": {"stack": 1}},
        )

    def test_live_camera_matches_json_pose(self):
        import numpy as np

        from neighbourhood import kit_drawing

        row = district.examples()["hj7400"]
        if not (district.DIST / "hj7400-1.jpg").exists():
            self.skipTest("Working photos required")
        views = district.working("hj7400", row)
        saved = kit_drawing.draw(row["width"], views, row["height"])
        for v in views:
            v["pose"] = list(np.array(v["pose"], dtype=np.float64))
        self.assertEqual(kit_drawing.draw(row["width"], views, row["height"]), saved)
