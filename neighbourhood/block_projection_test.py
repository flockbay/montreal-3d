import unittest

import numpy as np

from neighbourhood import block_projection as walls


class Projection(unittest.TestCase):
    def test_centre_ray_points_to_heading_and_seam_wraps(self):
        xy = np.array([[0, -1], [1, 0], [0, 1], [-1, 0]], dtype=float)
        u, v = walls.project(xy, 2, [0, 0, 2], 0)
        np.testing.assert_allclose(u, [0.5, 0.75, 0, 0.25], atol=1.0e-6)
        np.testing.assert_allclose(v, 0.5)
        self.assertAlmostEqual(walls.project(xy[1], 3, [0, 0, 2], 90)[1], 0.25)

    def test_left_to_right_ground_to_roof(self):
        row = {"a": [-4, 0], "b": [4, 0], "h": 9}
        u, v = walls.grid(row, [0, -10, 2], 180)
        self.assertLess(u[0, 0], u[0, -1])
        self.assertLess(v[0, 0], v[-1, 0])
        self.assertAlmostEqual(u.shape[1] / u.shape[0], 8 / 9, places=2)

    def test_field_foreground_and_zenith(self):
        field = np.zeros((540, 2160, 5), np.uint8)
        field[:, :, 1] = 255
        mask = walls.labels(field, np.array([[0, 1]], "f"), np.array([[0.5, 0.1]], "f"))
        self.assertEqual(mask.tolist(), [[2, 0]])

    def test_pitched_camera_matches_known_horizon(self):
        tilted = np.array([[1, 0, 0], [0, 0.5, -0.8660254], [0, 0.8660254, 0.5]])
        # An observer looking down 60 degrees sees the horizon above centre.
        u, v = walls.source_uv(np.array([[0.5]], "f"), np.array([[0.5]], "f"), tilted)
        self.assertAlmostEqual(u.item(), 0.5, places=5)
        self.assertAlmostEqual(v.item(), 1 / 6, places=5)

    def test_real_spherical_rotation(self):
        import json

        meta = json.loads(
            (walls.ROOT / "runs/pano-full/images/860792009375719.json").read_text()
        )
        rot = walls.camera_rotation(meta)
        xyz = rot @ np.array([0, 0, 1])
        self.assertLess(abs(xyz[0]), 1.0e-5)
        self.assertGreater(xyz[2], 0.99)

    def flat(self, **other):
        # Level and facing north, like the camera of a car.
        return {
            "camera_type": "perspective", "camera_parameters": "[0.5, 0, 0]", "width": "400", "height": "200",
            "computed_rotation": "[1.5707963, 0, 0]", "computed_compass_angle": 0, **other,
        }

    def test_flat_photo_shows_what_stands_ahead_and_nothing_behind(self):
        image = np.full((200, 400, 3), 9, "uint8")
        image[:, 200:] = 200
        # Just left and right of the middle, far to the side, and behind.
        u = np.array([[0.48, 0.52, 0.7, 0.99]], "f")
        seen = walls.look(image, u, np.full((1, 4), 0.5, "f"), self.flat())
        self.assertEqual(seen[0, :, 0].tolist(), [9, 200, 0, 0])

    def test_flat_photo_keeps_up_above_down(self):
        rays = np.array([[0, -0.2, 1], [0, 0.2, 1]], float)
        x, y = walls.lens(rays, self.flat())
        np.testing.assert_allclose(x, 199.5)
        np.testing.assert_allclose(y, [59.5, 139.5])

    def test_lens_that_folds_back_sees_nothing_past_its_edge(self):
        rays = np.array([[0.1, 0, 1], [0.95, 0, 1]], float)
        x, _ = walls.lens(rays, self.flat(camera_parameters="[0.5, -0.6, 0]"))
        self.assertEqual(np.isnan(x).tolist(), [False, True])

    def test_unsolved_flat_cameras_are_told_apart(self):
        self.assertFalse(walls.solved(self.flat()))
        turned = "[1.349, 0.9597, -0.9594]"
        self.assertTrue(walls.solved(self.flat(computed_rotation=turned)))
        self.assertFalse(walls.solved(self.flat(computed_rotation=turned, camera_parameters="[]")))
        self.assertTrue(walls.solved({"camera_type": "spherical", "computed_rotation": "[1.57, 0, 0]"}))

    def test_visual_vertical_recovery(self):
        truth = np.array([0.1, 0.63, 0.77])
        truth /= np.linalg.norm(truth)
        az = np.linspace(0.05, 2 * np.pi, 70)
        lines = np.cross(
            truth, np.column_stack((np.cos(az), np.sin(az), np.zeros_like(az)))
        )
        lines /= np.linalg.norm(lines, axis=1)[:, None]
        rotation = walls.vertical_rotation(lines, np.ones(len(lines)))
        self.assertGreater(rotation[:, 1] @ truth, 0.999)
        np.testing.assert_allclose(rotation.T @ rotation, np.eye(3), atol=1.0e-5)
