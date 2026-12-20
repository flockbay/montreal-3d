import unittest

from neighbourhood import block_visual as visual


class Review(unittest.TestCase):
    def test_anonymous_request(self):
        body = visual.request([b"abc", b"def"])
        content = body["messages"][0]["content"]
        self.assertEqual(sum(c["type"] == "image_url" for c in content), 2)
        self.assertNotIn("7353", str(body))
        self.assertNotIn("Chateaubriand", str(body))

    def test_no_reused_cameras(self):
        with self.assertRaises(ValueError):
            visual.separate([["a", "b"], ["b"], ["c"]])

    def test_pilot_is_frozen_and_contains_control(self):
        self.assertEqual(len(set(visual.PILOT)), 10)
        self.assertIn("7458–7460 avenue De Chateaubriand", visual.PILOT)


class Edits(unittest.TestCase):
    def test_two_supporting_angles_and_a_separate_check_are_required(self):
        self.assertTrue(visual.accept([0.06, 0.03], 0.04, 0.01))
        self.assertFalse(visual.accept([0.06, -0.01], 0.03, 0.01))
        self.assertFalse(visual.accept([0.06, 0.03], -0.02, 0.01))
        self.assertFalse(visual.accept([0.06], 0.03, 0.01))
        self.assertFalse(visual.accept([0.06, 0.03], None, 0.01))

    def test_rendered_windows_match_against_visible_wall(self):
        import numpy as np

        p = {"u": 2, "y": 6, "w": 1, "h": 2, "kind": "window"}
        h = {"width": 8, "height": 8}
        v = {
            "wall": np.ones((128, 128)),
            "opening": np.zeros((128, 128)),
            "valid": np.ones((128, 128), bool),
        }
        self.assertEqual(visual.extra_windows(h, [p], [v, v]), [0])
        blocked = {**v, "valid": np.zeros((128, 128), bool)}
        self.assertEqual(visual.extra_windows(h, [p], [blocked, v]), [])
        self.assertEqual(visual.extra_windows(h, [dict(p, kind="door")], [v, v]), [])

    def test_mismatched_doors_must_be_adjacent_and_share_threshold(self):
        a = {"kind": "door", "u": 0, "y": 5, "w": 0.86, "h": 2}
        b = dict(a, u=1.1, y=5.12, h=2.24)
        self.assertTrue(visual.unequal([a, b]))
        self.assertFalse(visual.unequal([a, dict(b, y=5.7)]))
        self.assertFalse(visual.unequal([a, dict(b, u=3)]))

    def test_ground_door_between_pair_does_not_hide_unequal_heads(self):
        a = {"kind": "door", "u": 0, "y": 5, "w": 0.86, "h": 2}
        self.assertTrue(
            visual.unequal([a, dict(a, u=0.4, y=1), dict(a, u=1.1, y=5.12, h=2.24)])
        )

    def test_constrained_retry_keeps_image_questions(self):
        body = visual.request([b"a", b"b"])
        retry = visual.structured(body)
        schema = retry["response_format"]["json_schema"]["schema"]
        self.assertEqual(schema["required"], ["photo", "render"])
        self.assertEqual(set(schema["properties"]), {"photo", "render"})
        self.assertEqual(
            len(body["response_format"]["json_schema"]["schema"]["required"]), 3
        )


class DirectReview(unittest.TestCase):
    def test_ground_crop_preserves_width_and_lowest_steps(self):
        import numpy as np

        img = np.arange(90 * 100).reshape(90, 100)
        np.testing.assert_array_equal(visual.ground_crop(img, 9), img[-36:])

    def test_two_images_have_the_same_wall_scale(self):
        import numpy as np

        photo = np.zeros((100, 80, 3), dtype=np.uint8)
        render = np.full((50, 40, 3), 200, dtype=np.uint8)
        pair = visual.review_pair(photo, render)
        self.assertEqual(pair.shape, (100, 160, 3))
        self.assertTrue(np.all(pair[:, 80:] == 200))
