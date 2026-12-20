import json
import unittest
from pathlib import Path

from neighbourhood import block_budget as budget


class Allocation(unittest.TestCase):
    def test_views_are_nested_and_all_walls_have_a_candidate(self):
        rows = json.loads(Path("runs/blocks-dense/targets.json").read_bytes())
        order = budget.allocate(rows)
        self.assertEqual(len(set(order)), 114)
        self.assertEqual(len(order), 114)
        self.assertEqual(order, budget.allocate(rows[::-1]))
        self.assertTrue(
            all(set(row["candidate_ids"]).intersection(order[:57]) for row in rows)
        )
        excluded = {
            k
            for stage in ["check", "audit"]
            for k in Path(f"runs/blocks-{stage}/ids.txt").read_text().split()
        }
        self.assertTrue(excluded.isdisjoint(order))
