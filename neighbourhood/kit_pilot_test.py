import unittest

import numpy as np

from neighbourhood import kit_pilot


class PilotTest(unittest.TestCase):
    def test_camera_axis_in_offset_crop(self):
        x, y = kit_pilot.plane([0, -400, 1200, 1360], (4, 2.4, 15), 5)
        self.assertEqual((x[204, 120], y[204, 120]), (0, 0))

    def test_tilt_and_yaw_from_vertical_and_horizontal_line_planes(self):
        pitch, roll, yaw = np.radians([55, -9, -27])
        down = np.array(
            [np.sin(roll) * np.cos(pitch), np.cos(roll) * np.cos(pitch), np.sin(pitch)]
        )
        right = np.cross(down, [0, 0, 1])
        right /= np.linalg.norm(right)
        axis = np.column_stack([right, down, np.cross(right, down)])
        wall = axis @ np.array([np.cos(yaw), 0, -np.sin(yaw)])
        random = np.random.default_rng(39)
        normals = np.vstack(
            [np.cross(v, random.normal(size=(72, 3))) for v in (down, wall)]
        )
        normals /= np.linalg.norm(normals, axis=1, keepdims=True)
        tilt, angle = kit_pilot.orientation(
            normals, np.ones(len(normals)), np.radians(-17)
        )
        np.testing.assert_allclose(tilt, axis, atol=0.018)
        self.assertAlmostEqual(angle, yaw, delta=0.018)

    def test_perfectly_flat_template_has_no_placement(self):
        self.assertIsNone(
            kit_pilot.placement(np.zeros((16, 2, 81, 201)), np.arange(16) + 12)
        )

    def test_inconsistent_vertical_or_focal_shift_is_withheld(self):
        votes = np.zeros((16, 2, 81, 201))
        votes[8, :, 37, 93] = [0.26, 0.29]
        self.assertEqual(
            kit_pilot.placement(votes, np.arange(16) + 12)["offset"], [-35, -15]
        )
        votes[13, :, 45, 75] = [0.29, 0.26]
        self.assertIsNone(kit_pilot.placement(votes, np.arange(16) + 12))

    def test_occluded_camera_cannot_supply_the_only_votes(self):
        votes = np.zeros((16, 2, 81, 201))
        votes[8, :, 37, 93] = [0, 0.65]
        self.assertIsNone(kit_pilot.placement(votes, np.arange(16) + 12))

    def test_no_placement_without_distance_samples(self):
        self.assertIsNone(kit_pilot.placement(np.array([]), np.array([])))

    def test_no_level_for_blank_panorama(self):
        self.assertIsNone(kit_pilot.level(np.zeros((100, 200), np.uint8), 0))
