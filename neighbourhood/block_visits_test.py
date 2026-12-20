import json
import unittest
from datetime import UTC, datetime
from pathlib import Path

from neighbourhood import block_visits


class Visits(unittest.TestCase):
    def test_unknown_blocks_and_separate_capture_dates(self):
        first, last = block_visits.visits()
        photos = json.loads(
            Path("runs/coverage-plan/district/panoramas.json").read_bytes()
        )
        prior = {
            k
            for stage in ["dense", "check", "audit"]
            for k in Path(f"runs/blocks-{stage}/ids.txt").read_text().split()
        }
        self.assertEqual([r["address"] for r in first], [r["address"] for r in last])
        self.assertGreaterEqual(len(first), 120)
        for rows in [first, last]:
            keys = {k for r in rows for k in r["candidate_ids"]}
            self.assertLessEqual(len(keys), 60)
            self.assertTrue(keys.isdisjoint(prior))
            self.assertTrue(all(r["candidate_ids"] for r in rows))

        def dates(rows):
            return {
                datetime.fromtimestamp(photos[k]["captured_ms"] / 1000, UTC).date()
                for r in rows
                for k in r["candidate_ids"]
            }

        self.assertTrue(dates(first).isdisjoint(dates(last)))
        self.assertFalse(
            {photos[k]["sequence"] for r in first for k in r["candidate_ids"]}
            & {photos[k]["sequence"] for r in last for k in r["candidate_ids"]}
        )
