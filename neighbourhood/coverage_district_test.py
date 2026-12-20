"""Integration checks using only Villeray coverage-vector snapshots."""

import json
import os
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from neighbourhood import coverage_district as district
from neighbourhood import coverage_plan as first


class DistrictCoverage(unittest.TestCase):
    def test_outside_pilot_grid_is_not_mislabeled_uncovered(self):
        beyond = first.tile(2, 0)
        with self.assertRaisesRegex(ValueError, "grid"):
            district.required(beyond)

    def test_metadata_tiles(self):
        self.assertEqual(len(district.required()), 7)
        for x, y in district.required():
            path = district.tile_path(x, y)
            self.assertTrue(path.is_file(), str(path))
            data = district.images(path, x, y)
            self.assertEqual(len(data), len({p["id"] for p in data}))
            self.assertGreater(len(data), 0)

    def test_deduplication_prefers_the_interior_record_in_both_orders(self):
        item = district.images(first.TILE, first.X, first.Y)[0]
        buffered = {**item, "buffer": True, "tile": "14/4840/5858"}
        for ordered in ([buffered, item], [item, buffered]):
            photos = {}
            district.merge(photos, ordered)
            self.assertEqual(photos, {item["id"]: item})
            with self.assertRaisesRegex(ValueError, "Conflicting"):
                district.merge(photos, [{**buffered, "captured_ms": 0}])

    def test_all_seven_tiles_link_every_address_or_explain_absence(self):
        report, rows, photos = district.audit()
        self.assertEqual(report["scope"]["district_fronts"], 9428)
        self.assertEqual(report["scope"]["unknown"], 0)
        self.assertEqual(report["scope"]["missing_tiles"], [])
        self.assertEqual(report["scope"]["district_flags"], 24190)
        self.assertEqual(report["fronts"]["candidate"], 6063)
        self.assertEqual(report["fronts"]["uncovered"], 3365)
        self.assertEqual(report["fronts"]["two_stations"], 5786)
        self.assertEqual(report["storage"]["candidate_images"], 20314)
        self.assertEqual(report["storage"]["candidate_GB"], 47.38)
        self.assertEqual(len(photos), 24809)
        self.assertEqual(sum(p["inside"] for p in photos.values()), 24190)
        self.assertEqual(sum(len(r["candidate_ids"]) for r in rows), 119159)
        lookup = {(r["address"], r["roof"]): r for r in rows}
        self.assertEqual(len(lookup), 9428)
        self.assertTrue(all(p.isdecimal() for p in photos))
        self.assertTrue(all(not r["missing_tiles"] for r in rows))
        self.assertTrue(all(set(r["near_ids"]).issubset(photos) for r in rows))
        for r in json.loads((first.OUTPUT / "candidates.json").read_text()):
            match = lookup[r["address"], r["roof"]]
            self.assertEqual({k: match[k] for k in r}, r)

        with TemporaryDirectory() as temp:
            dest = Path(temp)
            district.save(dest, report, rows, photos)
            sources = (dest / "sources.txt").read_text().splitlines()
            self.assertEqual(len(sources), 9)
            self.assertEqual(len(set(sources)), len(sources))
            for name in sources:
                self.assertFalse(Path(name).is_absolute())
                self.assertTrue((first.ROOT / name).is_file())
                copy = dest / "replay" / name
                copy.parent.mkdir(exist_ok=True, parents=True)
                os.link(first.ROOT / name, copy)
            self.assertEqual(
                json.loads((dest / "summary.json").read_text()),
                json.loads(json.dumps(report)),
            )
            replay = district.audit(root=dest / "replay")
            self.assertTrue(replay == (report, rows, photos))

    def test_no_metadata_keeps_all_frontages_unknown(self):
        report, rows, photos = district.audit(set())
        self.assertEqual(report["scope"]["unknown"], 9428)
        self.assertEqual(report["fronts"]["uncovered"], 0)
        self.assertTrue(
            all(r["status"] == "unknown" and r["missing_tiles"] for r in rows)
        )
        self.assertFalse(photos)

    def test_partial_snapshot_accounts_for_radius_at_tile_edges(self):
        report, rows, photos = district.audit({(first.X, first.Y)})
        self.assertEqual(report["scope"]["unknown"], 4559)
        measured = [r for r in rows if r["status"] != "unknown"]
        self.assertEqual(len(measured), 4869)
        self.assertTrue(any(r["missing_tiles"] and r["near_ids"] for r in rows))
        self.assertEqual(sum(bool(r["candidate_ids"]) for r in measured), 3324)
        self.assertEqual(len({i for r in measured for i in r["candidate_ids"]}), 9372)
        self.assertIn("860792009375719", photos)
