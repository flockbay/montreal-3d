import unittest

import shapely as sh

from neighbourhood.strip import conflict, project


class StripTests(unittest.TestCase):
    def test_projection_keeps_the_rendered_edge_and_parcel_width(self):
        # Street is north of a roof overhanging the lot by 40 cm.
        lot = sh.box(3, -15, 9, -0.4)
        edge = sh.LineString([(0, 0), (12, 0)])
        segment = project(edge, lot, 1.25)
        self.assertTrue(segment.equals_exact(sh.LineString([(3, 0), (9, 0)]), 0.001))
        self.assertIsNone(project(edge, lot, 0.25))

    def test_projection_does_not_jump_gaps_or_slivers(self):
        edge = sh.LineString([(0, 0), (12, 0)])
        self.assertIsNone(project(edge, sh.box(2, -14, 10, -2), 1.25))
        self.assertIsNone(project(edge, sh.box(2, -14, 3, -0.5), 1.25))
        self.assertIsNone(project(edge, sh.box(2, 0, 10, 2), 1.25))
        split = sh.MultiPolygon([sh.box(2, -14, 5, -0.5), sh.box(6, -14, 10, -0.5)])
        self.assertIsNone(project(edge, split, 1.25))

    def test_no_overlapping_assignments(self):
        edge = sh.LineString([(0, 0), (6, 0)])
        self.assertTrue(conflict(edge, sh.LineString([(4, 0.001), (9, 0.001)])))
        self.assertFalse(conflict(edge, sh.LineString([(6, 0), (10, 0)])))
        self.assertFalse(conflict(edge, sh.LineString([(1, 0), (1, 4)])))


class StripAuditTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from neighbourhood.strip import audit

        cls.proposals, cls.rows, cls.summary = audit()

    def test_address_parity(self):
        for result in self.summary.values():
            self.assertEqual(result["added_even"] + result["added_odd"], result["added"])
            self.assertEqual(result["added_odd"], 0)

    def test_real_address_overhang(self):
        found = [r for r in self.proposals["26"] if r["address"] == "7220–7226 rue Saint-Hubert"]
        self.assertEqual(len(found), 1)
        self.assertAlmostEqual(sh.LineString([found[0]["a"], found[0]["b"]]).length, 7.74, delta=0.25)
        self.assertLessEqual(found[0]["setback"], 0.5)

    def test_no_overlap_or_duplicate_civic_points(self):
        import json

        from neighbourhood.lots import WORK

        existing = json.loads((WORK / "fronts.json").read_text())
        keys = {(r["address"], r["x"], r["y"]) for g in existing.values() for r in g}
        for fid, proposals in self.proposals.items():
            seen = [sh.LineString([r["a"], r["b"]]) for r in existing.get(fid, [])]
            for r in proposals:
                key = (r["address"], r["x"], r["y"])
                self.assertNotIn(key, keys)
                keys.add(key)
                edge = sh.LineString([r["a"], r["b"]])
                self.assertFalse(any(conflict(edge, g) for g in seen))
                self.assertGreater(edge.length, 2.24)
                seen.append(edge)

    def test_frozen_coverage_and_control(self):
        for street, total, base in [
            ("rue Saint-Hubert", 324, 237),
            ("rue Jarry Est", 132, 84),
            ("rue Drolet", 396, 378),
        ]:
            summary = self.summary[street]
            self.assertEqual((summary["total"], summary["baseline"]), (total, base))
            self.assertEqual(sum(summary["causes"].values()), total - base)
            self.assertLessEqual(summary["baseline"] + summary["added"], total)
            self.assertGreater(summary["checked"], 60)
            self.assertGreater(summary["agreement"], 0.90)


class StripEvidenceTests(unittest.TestCase):
    def test_competing_addresses_are_held_back(self):
        from neighbourhood.strip import disputed

        segments = {
            1: sh.LineString([(0, 0), (5, 0)]),
            2: sh.LineString([(4, 0), (7, 0)]),
            3: sh.LineString([(7, 0), (10, 0)]),
        }
        self.assertEqual(disputed(segments), {1, 2})
        self.assertEqual(disputed(dict(reversed(segments.items()))), {1, 2})

    def test_mapped_roof_overrun(self):
        from neighbourhood.strip import mismatch

        lot = sh.box(0, -11, 6, -0.65)
        candidate = sh.LineString([(0, 0), (6, 0)])
        self.assertEqual(mismatch(candidate, lot), ("outside parcel", 0.65))
        touching = sh.box(0, -11, 1.4, 1)
        self.assertEqual(mismatch(candidate, touching), ("partial intersection", 1.6))


class DistrictTests(unittest.TestCase):
    def test_remaining_streets_and_reports(self):
        import csv
        import json
        from pathlib import Path
        from tempfile import TemporaryDirectory

        from neighbourhood.strip import write_reports

        with TemporaryDirectory(dir="runs/district") as folder:
            out = Path(folder)
            write_reports(out)
            district = json.loads((out / "district.json").read_text())
            remaining = json.loads((out / "heldout.json").read_text())
            self.assertEqual(remaining["total"], 9059)
            self.assertGreater(remaining["checked"], 8000)
            self.assertGreater(remaining["agreement"], 0.97)
            self.assertGreater(remaining["added"], 200)
            with (out / "qa.csv").open() as f:
                records = list(csv.DictReader(f))
            self.assertEqual(records[-1]["street"], "District")
            self.assertEqual(int(records[-1]["added"]), sum(map(len, district.values())))
            self.assertEqual(int(records[-1]["total"]), 9911)


class RegistrationTests(unittest.TestCase):
    def test_outward_bias_and_translation_are_distinct(self):
        from neighbourhood.strip import normal_shift

        result = normal_shift([[1, 0], [-1, 0], [0, 1], [0, -1]], [0.75, 0.25, 0.3, 0.7])
        self.assertAlmostEqual(result["east_m"], 0.25)
        self.assertAlmostEqual(result["north_m"], -0.2)
        self.assertAlmostEqual(result["outward_m"], 0.5)
