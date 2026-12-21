import gzip
import json
import unittest

from neighbourhood.avenue_review import WORK, read


class StreetAudit(unittest.TestCase):
    def test_every_front_has_evidence_and_separate_check(self):
        from neighbourhood.avenue_audit import study, validate

        views = read(WORK / "angles/inventory.json")
        self.assertEqual(study.keys(), views.keys())
        for k, row in study.items():
            validate(row, views[k])
            self.assertGreaterEqual(len(set(row["evidence"])), 2)
            for bad in [
                dict(row, evidence=[views[k]["check"]]),
                dict(row, coverage=""),
            ]:
                with self.assertRaises(ValueError):
                    validate(bad, views[k])

    def test_explicit_empty_gate_list_survives_detector(self):
        from neighbourhood.avenue_access import yard_specs

        sites = read(WORK / "gardens/sites.json")
        detections = read(WORK / "gardens/detections.json")
        rows = read(WORK / "avenue.json")
        records = read(WORK / "provenance.json")["records"]
        records["7364"]["garden"] = dict(records["7364"]["garden"], gates=[])
        self.assertEqual(
            yard_specs(rows, records, sites, detections)["7364"]["garden"]["gates"], []
        )

    def test_all_stops_have_a_review_for_the_rendered_drawing(self):
        from neighbourhood.avenue_signoff import SIGNOFF, CAPTURE, check, drawings
        from neighbourhood.avenue_release import PUBLIC

        decisions = read(SIGNOFF)
        payload = (PUBLIC / "district/facades.bin").read_bytes()
        self.assertEqual(drawings(payload).keys(), decisions.keys())
        self.assertEqual(check(gzip.compress(b"[]"), payload, decisions), [])
        self.assertEqual(CAPTURE, WORK / "audit/final")

    def test_review_reaches_the_drawing_before_tread_fitting(self):
        from neighbourhood.avenue_audit import study

        records = read(WORK / "provenance.json")["records"]
        for k, item in study.items():
            self.assertTrue(set(item["evidence"]).issubset(records[k]["sources"]))
            self.assertEqual(item["note"], records[k]["audit"])
        self.assertTrue(
            any(o[0] == "garage" for o in records["7300"]["plan"]["openings"])
        )

    def test_reviewed_panel_finish_and_hinge(self):
        from neighbourhood.avenue_release import PUBLIC

        with gzip.open(PUBLIC / "district/facades.bin") as f:
            row = next(
                r
                for r in json.load(f)
                if r["name"].startswith("7493") and "Chateaubriand" in r["name"]
            )
        x = row["boxes"][row["path"]][0]
        self.assertTrue(
            any(
                c == "#efeada" and a[0] < x and a[2] - b[2] > 0.6
                for a, b, _, c in row["rods"]
            )
        )

    def test_photographed_panel_runs_survive_path_clearance(self):
        import shapely as sh
        from neighbourhood.avenue_access import corridors, point
        from neighbourhood.avenue_release import PUBLIC

        with gzip.open(PUBLIC / "district/facades.bin") as f:
            rows = json.load(f)[46:]
        with gzip.open(PUBLIC / "district/district.bin") as f:
            district = json.load(f)
        walks = sh.STRtree([sh.Polygon(r[0], r[1:]) for r in district["walk"]])
        paths = sh.union_all(list(corridors(rows, walks)))
        for row in rows:
            k = row["name"][:4]
            if k not in {"7331", "7403", "7476", "7453"}:
                continue
            runs = [
                (a, b)
                for a, b, size, _ in row["rods"]
                if size == 0.036 and a[2] == b[2] and a[1] < 1 and b[0] - a[0] > 0.4
            ]
            self.assertTrue(any(b[0] < 0 for a, b in runs), k)
            self.assertTrue(any(a[0] > 0 for a, b in runs), k)
            for a, b in runs:
                line = sh.LineString([point(row, a), point(row, b)])
                self.assertTrue(paths.disjoint(line), k)
                self.assertFalse(len(walks.query(line, predicate="intersects")), k)

    def test_placement_report_counts_every_span(self):
        from neighbourhood.avenue_access import gardens
        from neighbourhood.avenue_release import PUBLIC

        with gzip.open(PUBLIC / "district/district.bin") as f:
            district = json.load(f)
        rows = [r for r in read(WORK / "avenue.json") if r["name"].startswith("7359")]
        rods = sum(len(r["rods"]) for r in rows)
        records = read(WORK / "provenance.json")["records"]
        placed = gardens(rows, records, district)
        self.assertEqual(
            placed["7359"]["rods"], sum(len(r["rods"]) for r in rows) - rods
        )
