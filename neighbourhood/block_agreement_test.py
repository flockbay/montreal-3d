import json
import unittest
from pathlib import Path

from neighbourhood import block_agreement


class Agreement(unittest.TestCase):
    def test_links_cross_visits_and_check_distant_controls(self):
        early, late = [
            json.loads(Path(f"runs/blocks-{group}/crops.json").read_bytes())
            for group in ("older", "newer")
        ]
        names = sorted(
            {r["address"] for r in early if r["address"].endswith("rue Saint-Hubert")}
        )[:8]
        a, b = [[r for r in rows if r["address"] in names] for rows in [early, late]]
        same = block_agreement.matches(a, b)
        self.assertTrue(same)
        for m in same:
            self.assertIn(m["ids"][0], {r["id"] for r in a})
            self.assertIn(m["ids"][1], {r["id"] for r in b})
            self.assertEqual(m["other"], m["address"])
        for m in block_agreement.matches(a, b, control=True):
            self.assertNotEqual(m["other"], m["address"])
        with self.assertRaises(ValueError):
            block_agreement.matches(a, a)
