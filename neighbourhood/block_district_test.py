import json
import unittest
from pathlib import Path

from neighbourhood import block_district
from neighbourhood.block_budget import allocate


class District(unittest.TestCase):
    def test_ranked_budget_matches_the_small_batch(self):
        rows = json.loads(Path("runs/blocks-dense/targets.json").read_bytes())
        expected = Path("runs/blocks/budget80/ids.txt").read_text().split()
        self.assertEqual(allocate(rows, limit=80), expected)

    def test_reservations_and_alternate_dates(self):
        result = block_district.plan()
        fit, check = set(result["fit"]), set(result["check"])
        self.assertTrue(fit.isdisjoint(check))
        self.assertEqual(result["total"], 9428)
        self.assertEqual(result["no_view"], 3365)
        self.assertGreater(result["covered"], 5500)
        self.assertGreater(result["independent"], 1000)
        self.assertEqual(len(fit), round(result["eligible"] * 80 / 193))
        for stage in ["check", "audit", "newer"]:
            reserved = set(Path(f"runs/blocks-{stage}/ids.txt").read_text().split())
            self.assertTrue(fit.isdisjoint(reserved))
        self.assertEqual(result["eligible"], result["covered"])

    def test_reserving_a_visit_first_keeps_more_independent_checks(self):
        plan = block_district.plan(separate=True)
        self.assertGreater(plan["independent"], 1805)
        self.assertEqual(plan["covered"], 5747)
        self.assertEqual(len(plan["fit"]), 2382)
        self.assertTrue(set(plan["fit"]).isdisjoint(plan["check"]))
        self.assertEqual(len(plan["views"]), 5747)
        self.assertEqual(
            sum(bool(v["check"]) for v in plan["views"]), plan["independent"]
        )
