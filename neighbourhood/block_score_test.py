import json
import unittest
from pathlib import Path

from neighbourhood import block_score


class TrialMetrics(unittest.TestCase):
    def test_unseen_images(self):
        initial = json.loads(
            Path("runs/blocks/feature-comparison-initial.json").read_bytes()
        )
        denser = json.loads(
            Path("runs/blocks-dense/eval/feature-comparison.json").read_bytes()
        )
        release = json.loads(Path("runs/blocks-dense/trial.json").read_bytes())
        results = block_score.compare(initial, denser, release)
        self.assertEqual(results["paired"], 178)
        self.assertGreater(results["dense"]["median"], results["grid"]["median"])
        self.assertGreater(results["kept"]["wins"], results["kept"]["losses"])
        self.assertLess(results["kept"]["losses"], results["dense"]["losses"])
        denser["details"][0]["test"] = ["unrelated"]
        with self.assertRaises(ValueError):
            block_score.compare(initial, denser, release)

    def test_panel_measurements_use_the_actual_viewer_fallback(self):
        folder = Path("runs/blocks")
        sparse, panels, projected = [
            json.loads((folder / name).read_bytes())
            for name in (
                "audit-sparse/feature-comparison.json",
                "audit-panels/feature-comparison.json",
                "panels.json",
            )
        ]
        summary = block_score.by_street(sparse, panels, projected)
        self.assertEqual(summary["all"]["paired"], 133)
        self.assertEqual(summary["all"]["kept"]["wins"], 102)
        self.assertEqual(summary["all"]["kept"]["losses"], 24)
        self.assertEqual(summary["rue Berri"]["grid"], summary["rue Berri"]["kept"])
