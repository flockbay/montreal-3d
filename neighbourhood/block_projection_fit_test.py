import unittest

import numpy as np

from neighbourhood import block_projection_fit as fit


class FitTests(unittest.TestCase):
    def test_position_follows_wall_projection(self):
        # A point on a wall seen through the centre ray moves one metre east
        # under a one metre eastward camera shift.
        point = np.array([[0.0, 5.0]])
        camera = np.array([[0.0, 10.0, 2.0]])
        right = np.array([[1.0, 0.0]])
        np.testing.assert_allclose(
            fit.intersect(point, camera, right, [[1.0, 0.0, 0.0, 0.0]]), [[1.0, 5.0]]
        )
        np.testing.assert_allclose(
            fit.intersect(point, camera, right, [[0.0, 1.0, 0.0, 0.0]]), [[0.0, 5.3]]
        )
        np.testing.assert_allclose(
            fit.intersect(point, camera, right, [[0.0, 0.0, 0.0, np.arctan(0.1)]])[
                0, 0
            ],
            1.0,
        )

    def test_matches_require_consistency(self):
        a = np.array(
            [[1, 5], [2, 6], [3, 7], [3, 8], [1, 8], [2, 7], [3, 9], [4, 9]], float
        )
        b = a + [1, 1]
        b[0] += [1, 3]
        keep = fit.consensus(a, b)
        self.assertFalse(keep[0])
        self.assertTrue(keep[1:].all())

    def test_holdout_excludes_shared_facades(self):
        records = [{"address": "A"}, {"address": "B"}, {"address": "A"}]
        groups = fit.folds(records)
        self.assertEqual(groups[0], groups[2])
        self.assertNotEqual(groups[0], groups[1])

    def test_panorama_yaw_from_street_edges(self):
        # Facing 122 degrees along a street bearing 112, the vanishing point
        # should be ten degrees to the left.
        a = np.deg2rad(-10)
        rays = np.array([np.sin(a), 0, np.cos(a)])
        lines = np.cross(
            np.column_stack(
                [np.linspace(0.3, 1, 30), np.linspace(0.2, 0.9, 30), np.ones(30)]
            ),
            rays,
        )
        lines /= np.linalg.norm(lines, axis=1)[:, None]
        yaw = fit.yaw(lines, np.ones(len(lines)), 112, 113)
        self.assertAlmostEqual(yaw, 122, delta=0.2)

    def test_local_street_coordinates(self):
        from neighbourhood.block_projection_street import frame

        np.testing.assert_allclose(frame(90), np.array([[1, 0], [0, -1]]), atol=1e-6)
        np.testing.assert_allclose(frame(0), np.array([[0, -1], [-1, 0]]), atol=1e-6)

    def test_shift_changes_photo_choices(self):
        from neighbourhood.block_projection_street import views

        rows = [
            {"a": [6, 0], "b": [0, 0], "street": "St", "candidate_ids": ["a"]},
            {"a": [20, 0], "b": [14, 0], "street": "St", "candidate_ids": ["b"]},
        ]
        candidates = views(rows, {"a": [17, 8, 1.6], "b": [-150, 1, 1.6]})
        self.assertIn("a", candidates[1])
        self.assertNotIn("b", candidates[1])
