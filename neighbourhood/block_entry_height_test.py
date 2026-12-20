import unittest
from pathlib import Path

import numpy as np

from neighbourhood import block_entry_height as entry


class EntranceGrade(unittest.TestCase):
    def test_rail_triangulation(self):
        cameras = {}
        marks = {}
        for u in [-5, 4, 11]:
            cameras[u] = {"pose": [u, 2.4, 16], "shift": [0, 0]}
            marks[u] = []
            for x, h, z in [(4, 1.7, 1.9), (4, 1.44, 2.54)]:
                marks[u].extend(
                    [
                        300 + 100 * (x + (x - u) * z / (16 - z)),
                        390 - 100 * (h + (h - 2.4) * z / (16 - z)),
                    ]
                )
        np.testing.assert_allclose(
            entry.rail(cameras, marks, 7), [4, 1.7, 1.44, 1.9, 2.54], atol=1e-6
        )
        with self.assertRaises(ValueError):
            entry.rail({4: cameras[4]}, {4: marks[4]}, 7)

    def test_preserve_reviewed_terrain(self):
        for key in ["porch", "terrain", "garage"]:
            self.assertIsNone(entry.rebuild({key: {"grade": 0.4}}, {}, 7, 5, None))

    def test_shared_landing_replaces_both_flights_without_changing_windows(self):
        m = self.kit()
        from copy import deepcopy

        original = deepcopy(m)
        spec = {
            "shared": True,
            "depth": 1.6,
            "bounds": [0.04, 0.83],
            "entry": 4,
            "opening": 1.14,
            "count": 3,
            "finish": "concrete",
            "iron": "#222",
        }
        fixed = entry.rebuild(m, spec, 7, 5, None)
        self.assertEqual(m, original)
        self.assertEqual(fixed["panels"], m["panels"])
        self.assertEqual(fixed["porch"]["steps"], 3)
        self.assertAlmostEqual(
            fixed["porch"]["height"] - fixed["porch"]["grade"], 0.525
        )
        self.assertEqual(fixed["terrain"]["street"], fixed["porch"]["grade"])
        self.assertFalse(any(b[4] == 0.122 for b in fixed["boxes"]))
        self.assertEqual(fixed["boxes"][0], m["boxes"][0])

    def kit(self):
        panels = [{"kind": "window", "u": 0, "y": 2.4, "w": 1, "h": 1.2}]
        boxes = [[0, 3, 0.15, 1, 0.08, 0.11, "#aaa"]]
        for u in [-0.5, 2.3]:
            panels.append({"kind": "door", "u": u, "y": 2.2, "h": 2.2, "w": 0.85})
            boxes.extend(
                [
                    [u, 1.039, 0.45, 1.18, 0.122, 0.9, "#aaa"],
                    [u, 0.893, 1.1, 1.18, 0.074, 0.33, "#aaa"],
                    [u, -0.044, 3, 1.18, 0.15, 0.6, "#aaa89d"],
                ]
            )
        return {"panels": panels, "boxes": boxes}

    def test_one_rise_has_no_extra_tread_or_stair_rail(self):
        fixed = entry.rebuild(
            self.kit(),
            {
                "shared": True,
                "depth": 1.4,
                "bounds": [0.08, 0.78],
                "entry": 4,
                "opening": 1.1,
                "count": 1,
                "finish": "concrete",
                "iron": "#222",
            },
            7,
            5,
            None,
        )
        self.assertEqual(fixed["porch"]["toe"], 1.4)
        self.assertAlmostEqual(fixed["porch"]["grade"], 0.925)
        self.assertFalse(any(b[4] in (0.074, 0.033, 0.122) for b in fixed["boxes"]))

    @unittest.skipUnless(
        (Path.home() / "Downloads/Montreal3D-Calibration.html").exists()
        and (entry.planes.cal.CACHE / "street.json").exists(),
        "Requires private Montréal inspection data",
    )
    def test_real_reviewed_counts_are_used_even_if_position_was_deferred(self):
        from neighbourhood.block_calibration import inputs
        from neighbourhood.block_planes import models

        fixtures = models()
        seen = {}
        for job in inputs():
            name = job[2]["address"]
            spec = entry.specification(job)
            if not spec:
                continue
            model = entry.rebuild(
                fixtures[name], spec, job[1]["house"]["width"], job[2]["setback"], None
            )
            seen[name[:4]] = model["porch"]["steps"]
            self.assertEqual(
                model["porch"]["grade"] + model["porch"]["riser"] * seen[name[:4]],
                model["porch"]["height"],
            )
        self.assertEqual(
            seen,
            {
                "7359": 4,
                "7407": 3,
                "7416": 8,
                "7425": 5,
                "7447": 8,
                "7469": 3,
                "7493": 1,
                "7497": 3,
            },
        )

    def test_guard_does_not_combine_independent_entrances(self):
        model = self.kit()
        with self.assertRaisesRegex(ValueError, "shared"):
            entry.rebuild(
                model,
                {
                    "depth": 1.2,
                    "bounds": [0.42, 0.74],
                    "entry": 4,
                    "opening": 1.14,
                    "count": 3,
                    "finish": "grey",
                    "iron": "#222",
                },
                7,
                5,
                None,
            )
