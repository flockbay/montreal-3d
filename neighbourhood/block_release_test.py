import json
import unittest
from pathlib import Path

from neighbourhood import block_release as release


class ReleaseTests(unittest.TestCase):
    def test_use_observed_values_only(self):
        work = Path("runs/blocks")
        rows = json.loads((work / "features.json").read_bytes())
        targets = json.loads((work / "targets.json").read_bytes())
        for row in rows:
            row["private"] = "/Users/private"
        pack = release.prepare(rows, targets)
        self.assertNotIn("/Users/", json.dumps(pack))
        self.assertGreater(len(pack["examples"]), 1)
        self.assertLessEqual(len(pack["examples"]), 8)
        self.assertTrue(set(pack["examples"]).issubset(pack["sources"]))
        self.assertEqual(
            len(pack["observations"]), len({r["address"] for r in pack["observations"]})
        )
        for row in pack["observations"]:
            self.assertEqual(
                set(row), {"address", "openings", "confidence", "color", "trimColor"}
            )
            self.assertTrue(row["openings"] or row["color"])
        rows[0]["views"] = ["private.jpg"]
        with self.assertRaises(ValueError):
            release.prepare(rows, targets)
