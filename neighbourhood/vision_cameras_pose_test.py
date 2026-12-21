import unittest

import numpy as np

from neighbourhood.vision_cameras_pose import assignments, consensus


class CameraPose(unittest.TestCase):
    def test_require_consistent_neighbouring_orientations(self):
        down = np.array([[1.0, 0, 0], [0, 0.8, -0.6], [0, 0.6, 0.8]])
        poses = {
            "a": (1.0, down),
            "b": (359.0, down),
            "c": (2.0, down),
            "d": (110.0, np.eye(3)),
        }
        self.assertIn(consensus(poses), ["a", "b", "c"])
        self.assertIsNone(consensus({"a": poses["a"], "d": poses["d"]}))
        self.assertIsNone(consensus({}))
        self.assertIsNone(consensus({k: (i * 48.0, down) for i, k in enumerate(poses)}))

    def test_reserved_camera_cannot_donate_a_pose(self):
        rows = [{"views": [{"id": "a"}], "reserved": {"id": "z"}}]
        self.assertEqual(
            set(
                assignments(rows, {"a": {"role": "working"}, "z": {"role": "reserved"}})
            ),
            {"a"},
        )
        with self.assertRaises(ValueError):
            assignments(rows, {"a": {"role": "reserved"}})
        with self.assertRaises(ValueError):
            assignments(
                rows + [{"views": [{"id": "z"}]}],
                {"a": {"role": "working"}, "z": {"role": "working"}},
            )
