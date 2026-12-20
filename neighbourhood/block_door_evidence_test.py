"""Evaluate door evidence independently of the inferred opening rectangles."""

import json
import unittest

import numpy as np

from neighbourhood import block_door_evidence as doors
from neighbourhood.block_targets import ROOT


class Evidence(unittest.TestCase):
    def test_neighbouring_opening_does_not_vote(self):
        box = {"x": 0.1, "y": 0.2, "w": 0.3, "h": 0.6}
        probs = np.zeros((2, 100, 100), np.float32)
        probs[0, :, 40:] = 0.8
        probs[1, :, :40] = 0.5
        self.assertEqual(doors.measure(probs, box), [0, 0.5])
        probs[0, 20:80, 10:40] = 0.75
        self.assertEqual(doors.measure(probs, box), [0.75, 0.5])

    def test_fitting_uses_distinct_supported_views_only(self):
        inputs = ROOT / "runs/blocks-dense"
        photos = json.loads((inputs / "crops.json").read_bytes())
        panels = json.loads((ROOT / "runs/blocks/panels.json").read_bytes())
        chosen = doors.candidates(photos, panels)
        self.assertTrue(chosen)
        for panel in panels:
            rows = chosen.get(panel["address"], [])
            self.assertLessEqual(len(rows), 3)
            self.assertEqual(len({r["id"] for r in rows}), len(rows))
            self.assertTrue(all(r["id"] in panel["views"] for r in rows))

    def test_rejections_include_missing_views(self):
        rows = [
            {"address": "name", "views": ["missing"], "openings": [{"kind": "window"}]}
        ]
        with self.assertRaisesRegex(ValueError, "Missing"):
            doors.candidates([], rows)
