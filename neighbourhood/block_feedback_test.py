import unittest

import numpy as np

from neighbourhood import block_feedback as loop


class Feedback(unittest.TestCase):
    def test_material_move_is_bounded_and_avoids_conflicting_views(self):
        self.assertIsNone(loop.delta([np.array([-34] * 3), np.array([42] * 3)], "wall"))
        self.assertIsNone(loop.delta([None, np.zeros(3)], "door"))
        self.assertLessEqual(
            abs(loop.delta([np.array([-72] * 3)] * 2, "wall").mean()), 16
        )

    def test_canopy_needs_two_views_and_space_above_the_door(self):
        m = {
            "shared": {"deck": [4, 4, 3, 1.2]},
            "panels": [{"kind": "door", "y": 5, "h": 2}],
        }
        self.assertIsNone(loop.canopy({"height": 6.1, "width": 8}, m, []))
        self.assertIsNone(loop.canopy({"height": 9, "width": 8}, m, []))

    def test_held_out_deterioration_is_reported(self):
        self.assertEqual(loop.outcome([0.5, 0.42]), "worse")
        self.assertEqual(loop.outcome([None, None]), "unscored")
        self.assertEqual(loop.outcome([0.5, 0.5]), "unchanged")

    def test_first_proposed_model_renders_from_two_cameras(self):
        from neighbourhood import block_visual as visual

        p = visual.OUT / "pilot/inputs.json"
        import os

        if not os.environ.get("CHROMIUM"):
            self.skipTest("Set CHROMIUM for local GPU render test")
        if not p.exists():
            self.skipTest("Pilot survey required")
        c = visual.read(p)[0]
        with visual.renderer() as render:
            a, b = render(c["house"], c["house"]["current"], c["views"]["dense"])
        self.assertNotEqual(a, b)
        self.assertGreater(visual.rgb(a).std(), 10)

    def test_projected_canopy_can_be_checked_near_the_top_border(self):
        v = {
            "pose": [4, 2, 10],
            "rgb": np.zeros((128, 128, 3), np.uint8),
            "valid": np.ones((128, 128), bool),
        }
        v["rgb"][3:, :, :] = 150
        span = (4, 3, 7.23, 1)
        h = {"width": 8, "height": 8}
        raw = loop.cv.imencode(".jpg", v["rgb"])[1].tobytes()
        self.assertGreater(loop.edge_match(h, v, raw, span), 0.9)

    def test_canopy_depth_is_ranked_before_opening_check_photo(self):
        self.assertEqual(
            loop.best_view_gain([(0.9, -0.03), (0.08, 0.09), (0.28, 0.04)]), 1
        )
        self.assertIsNone(loop.best_view_gain([(None, 0.1), (-0.03, 0.08)]))

    def test_score_ignores_masked_pixels_and_does_not_reward_darkness(self):
        v = {
            "valid": np.ones((128, 128), bool),
            "rgb": np.full((128, 128, 3), 110, np.uint8),
        }
        v["valid"][:64] = False
        v["rgb"][:64] = 0
        self.assertEqual(loop.photometric(v, np.full((128, 128, 3), 110, np.uint8)), 0)
        self.assertEqual(loop.photometric(v, np.zeros((128, 128, 3), np.uint8)), 110)

    def test_one_balcony_door_when_photo_says_two_gets_review(self):
        m = {
            "shared": {"deck": [3, 4, 2, 1.2]},
            "panels": [{"kind": "door", "y": 5, "h": 2, "u": 1}],
        }
        self.assertEqual(
            loop.deck_warning({"width": 8}, m, {"upperDoors": "2"}),
            "2 in photo, 1 on model landing",
        )
        self.assertIsNone(loop.deck_warning({"width": 8}, m, {"upperDoors": "unclear"}))

    def test_order_dependent_judgments_are_inconclusive(self):
        self.assertEqual(loop.preference("A", "B"), "before")
        self.assertEqual(loop.preference("B", "A"), "after")
        self.assertEqual(loop.preference("A", "A"), "inconclusive")
        self.assertEqual(loop.preference("tie", "A"), "inconclusive")
