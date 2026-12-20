"""Vertical estimates from adjacent photographs of a single camera mount."""

import json
import unittest
from pathlib import Path

import numpy as np

from neighbourhood import block_level as level
from neighbourhood import block_projection as walls


class Mount(unittest.TestCase):
    def test_stray_gravity_direction_is_replaced_and_real_lean_kept(self):
        stable = np.array([-0.16, 0.52, 0.84])
        stable /= np.linalg.norm(stable)
        lean = stable + np.array([0.03, 0, 0])
        lean /= np.linalg.norm(lean)
        directions = [stable, stable, lean, np.array([0.0, 1.0, 0.0])]
        chosen = level.consensus(directions)
        np.testing.assert_allclose(chosen[2], lean, atol=1e-5)
        np.testing.assert_allclose(chosen[3], stable, atol=0.02)
        self.assertIsNone(level.consensus(directions[:2]))
        self.assertIsNone(level.consensus(np.eye(3)))

    def test_spherical_frame_roundtrip(self):
        down = np.array([-0.16, 0.52, 0.84])
        down /= np.linalg.norm(down)
        angle = 286.5
        meta = {"computed_compass_angle": angle, "computed_rotation": "[0,0,0]"}
        corrected = level.orientation(meta, down, angle + 4)
        self.assertEqual(meta["computed_compass_angle"], angle)
        self.assertAlmostEqual(float(corrected["computed_compass_angle"]), angle + 4)
        np.testing.assert_allclose(
            walls.camera_rotation(corrected)[:, 1], down, atol=1e-6
        )

    def test_de_gaspe_sequence(self):
        work = Path("runs/blocks-newer")
        rows = [
            r
            for r in json.loads((work / "targets.json").read_bytes())
            if r["street"] == "avenue De Gaspé"
        ]
        offsets = level.estimate(work, rows)
        self.assertEqual(len(offsets), 16)
        self.assertTrue(
            all(0.75 < value["down"][2] < 0.91 for value in offsets.values())
        )
        self.assertLess(abs(offsets["1094129432831185"]["heading"] - 292), 14)
