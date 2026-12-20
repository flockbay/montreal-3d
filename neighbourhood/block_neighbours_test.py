import json
import math
import unittest
from pathlib import Path

from neighbourhood import block_neighbours as n


class Neighbours(unittest.TestCase):
    def test_neighbours_in_real_wall_coordinates(self):
        rows = json.loads(Path("runs/blocks-older/targets.json").read_bytes())
        for wall in rows:
            nearby = list(n.neighbours(wall, rows))
            self.assertEqual(n.offset(wall, wall), 0)
            if math.dist(wall["a"], wall["b"]) < 30:
                self.assertTrue(nearby)
            for other in nearby:
                self.assertNotEqual(wall["address"], other["address"])
                self.assertEqual(wall["street"], other["street"])
                self.assertLessEqual(abs(n.offset(wall, other)), 30)
                self.assertLess(n.offset(wall, other) * n.offset(other, wall), 0)
                self.assertTrue(math.isfinite(n.offset(wall, other)))

    def test_only_a_repeated_street_wide_displacement_moves_a_survey(self):
        rows = json.loads(Path("runs/blocks-newer/targets.json").read_bytes())
        observations = json.loads(Path("runs/blocks-newer/adjacent.json").read_bytes())
        estimates = n.estimate(rows, observations)
        self.assertEqual(list(estimates), ["rue Boyer"])
        self.assertTrue(15 < math.hypot(*estimates["rue Boyer"]) < 25)
        self.assertEqual(n.estimate(rows, observations[:1] * 20), {})

    def test_drift_predicts_an_unseen_boyer_wall_more_closely_than_a_constant(self):
        import statistics

        import numpy as np

        rows = json.loads(Path("runs/blocks-newer/targets.json").read_bytes())
        refs = {r["address"]: r for r in rows}
        hits = [
            h
            for h in json.loads(Path("runs/blocks-newer/adjacent.json").read_bytes())
            if h["street"] == "rue Boyer"
        ]
        steady = []
        variable = []
        for name in sorted({h["address"] for h in hits}):
            train = [h for h in hits if h["address"] != name]
            target = refs[name]
            actual = np.median(
                [-h["dx"] * n.axis(target) for h in hits if h["address"] == name],
                axis=0,
            )
            fixed = n.estimate(rows, train)["rue Boyer"]
            predicted = n.drift(rows, train, "rue Boyer")(
                np.mean([target["a"], target["b"]], axis=0)
            )
            steady.append(np.linalg.norm(fixed - actual))
            variable.append(np.linalg.norm(predicted - actual))
        self.assertLess(statistics.median(variable), statistics.median(steady))

    def test_reproject_both_camera_models_on_the_same_source(self):
        from neighbourhood import block_projection as walls

        base = Path("runs/blocks-newer")
        rows = json.loads((base / "targets.json").read_bytes())
        hits = json.loads((base / "adjacent.json").read_bytes())
        street = "rue Boyer"
        batch = [r for r in rows if r["street"] == street]
        frames = walls.segment(base, batch, False)
        shifts, selected = n.aligned(batch, hits, frames, "drift")
        baseline, static = n.aligned(batch, hits, frames, "static")
        self.assertEqual(len(shifts), 14)
        self.assertEqual(len(selected), 44)
        self.assertNotEqual(selected, static)
        self.assertTrue(all(not any(v) for v in baseline.values()))
        self.assertTrue(all(14 < math.hypot(*v) < 26 for v in shifts.values()))
