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

    def test_street_quality_is_shared_and_unknown_walls_keep_colour_only(self):
        work = Path("runs/blocks-dense")
        data = json.loads((work / "features.json").read_bytes())
        targets = json.loads((work / "targets.json").read_bytes())
        results = json.loads((work / "eval/feature-comparison.json").read_bytes())
        allowed = release.approved(targets, results)
        self.assertNotIn("rue Berri", allowed)
        self.assertIn("avenue De Chateaubriand", allowed)
        packet = release.prepare(data, targets, allowed=allowed)
        by_name = {r["address"]: r for r in packet["observations"]}
        for t in targets:
            row = by_name[t["address"]]
            if row["confidence"] < 0.65 or t["street"] not in allowed:
                self.assertEqual(row["openings"], [])
                self.assertIsNotNone(row["color"])
        self.assertTrue(any(r["openings"] for r in by_name.values()))

    def test_colours_do_not_ship_private_metadata(self):
        work = Path("runs/blocks-dense")
        data = json.loads((work / "features.json").read_bytes())
        targets = json.loads((work / "targets.json").read_bytes())
        materials = json.loads((work / "materials.json").read_bytes())
        packet = release.prepare(data, targets, materials=materials)
        self.assertTrue(any(r.get("doorColor") for r in packet["observations"]))
        self.assertTrue(any(r.get("ironColor") for r in packet["observations"]))
        key = next(iter(materials))
        materials[key]["doorColor"] = "file://test"
        with self.assertRaises(ValueError):
            release.prepare(data, targets, materials=materials)
