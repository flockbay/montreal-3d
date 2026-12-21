import unittest

from neighbourhood.avenue_gardens import CACHE, read
from neighbourhood import avenue_yards as yards


class YardTest(unittest.TestCase):
    def test_blind_fit(self):
        site = read(CACHE / "sites.json")["7469"]
        evidence = read(CACHE / "detections.json")["7469"]
        result = yards.fit("7469", site, evidence)
        self.assertNotIn(site["check"], result["sources"])
        self.assertEqual(
            sorted(result["sources"]), sorted(set(site["cameras"]) - {site["check"]})
        )
        self.assertEqual(
            result,
            yards.fit(
                "7469",
                dict(site, plan={}, paths=[123], garden={}),
                dict(evidence, beds=[dict(b, check=0) for b in evidence["beds"]]),
            ),
        )
        self.assertEqual(len(result["routes"]), 2)
        for route in result["routes"]:
            self.assertGreaterEqual(len(route["views"]), 2)
            self.assertGreater(route["width"], 0.75)
            self.assertGreater(route["risers"], 0)
            for a, b, *_ in result["beds"] + result["bounds"]:
                self.assertTrue(b <= route["left"] or a >= route["right"])
        self.assertFalse(result["gates"])

    def test_no_door_from_a_gap_alone(self):
        self.assertEqual(yards.routes(7, 4, [], [[0, 0.3, 1], [0.56, 1, 1]], []), [])

    def test_door_and_gate_are_joined_without_inventing_a_gate(self):
        doors = [dict(u=0.32, score=0.8, views=["a", "b"], risers=2)]
        gates = [dict(start=0.29, end=0.44, kind="iron", support=["a", "b"])]
        one = yards.routes(7, 4, doors, [], gates)
        self.assertEqual(len(one), 1)
        self.assertEqual(one[0]["gate"], gates[0])
        self.assertIsNone(yards.routes(7, 4, doors, [], [])[0]["gate"])

    def test_fence_extension_needs_weak_continuous_signal(self):
        intervals = [[0.35, 0.8]]
        beds = [[0.26, 0.66, 1]]
        self.assertEqual(yards.align_fences(intervals, beds, [0] * 50, 7), intervals)
        self.assertEqual(
            yards.align_fences(intervals, beds, [0.4] * 50, 7), [[0.26, 0.8]]
        )

    def test_trial_replaces_approaches_and_keeps_only_shell_context(self):
        from neighbourhood.avenue_yard_review import trial_plan
        import copy

        plan = read(yards.WORK / "provenance.json")["records"]["7469"]["plan"]
        yard = read(yards.OUT / "7469.json")["7469"]
        variant = copy.deepcopy(plan)
        variant["decks"] = [v for v in plan["decks"] if v[-1] != "low"]
        variant["openings"] = [o for o in plan["openings"] if o[0] != "panel"]
        variant.update(entry=None, approaches=[], unrailedAt=[])
        a = trial_plan(plan, yard, 7.2)
        self.assertEqual(a, trial_plan(variant, yard, 7.2))
        self.assertEqual(
            [r["risers"] for r in yard["routes"]], [v[2] for v in a["approaches"]]
        )

    def test_overlapping_plant_detections_are_not_counted_twice(self):
        self.assertEqual(
            yards.plantings([[0.3, 0.8, 0.3], [0.1, 0.5, 1]]),
            [[0.1, 0.5, 1], [0.5, 0.8, 0.3]],
        )

    def test_matching_door_panels_share_a_threshold(self):
        s = read(CACHE / "sites.json")["7469"]
        result = yards.fit("7469", s, read(CACHE / "7469.json"))
        l, r = result["routes"]
        self.assertGreaterEqual(len(l["levelViews"]), 2)
        self.assertEqual(l["levelViews"], r["levelViews"])
        self.assertEqual(l["rise"], r["rise"])
        self.assertNotIn(s["check"], l["levelViews"])

    def test_continuous_landing_needs_cross_view_slab_edges(self):
        s = read(CACHE / "sites.json")["7469"]
        result = yards.fit("7469", s, read(CACHE / "7469.json"))
        self.assertGreaterEqual(len(result["slabViews"]), 2)
        self.assertNotIn(s["check"], result["slabViews"])
        left, right = result["routes"]
        self.assertEqual(left["deckEnd"], right["deckStart"])
        self.assertLess(left["right"], left["deckEnd"])
        self.assertGreater(right["left"], right["deckStart"])

    def test_open_walk_with_corroborated_frame_even_without_a_hedge_gap(self):
        doors = [
            dict(u=0.49, score=0.68, walk=0.7, edge=1.1, views=list("abcde"), risers=2)
        ]
        self.assertEqual(len(yards.routes(7, 4, doors, [], [])), 1)
        self.assertFalse(yards.routes(7, 4, doors, [[0.25, 0.65, 1]], []))
        self.assertFalse(yards.routes(7, 4, [dict(doors[0], walk=0.14)], [], []))

    def test_flight_walks_connect_to_measured_pavement_once(self):
        from neighbourhood.avenue_yards import connect
        from neighbourhood.avenue_release import PUBLIC
        import gzip, json

        with gzip.open(yards.OUT / "before.bin") as f:
            rows = json.load(f)[46:]
        with gzip.open(PUBLIC / "district/district.bin") as f:
            district = json.load(f)
        sites = read(CACHE / "sites.json")

        def count(row):
            return int("path" in row) + len(row.get("paths", []))

        before = list(map(count, rows))
        results = connect(rows, sites, district)
        self.assertIn("7397", results)
        self.assertNotIn("7469", results)
        for n, row in zip(before, rows):
            key = row["name"][:4]
            self.assertEqual(count(row), n + int(key in results))
            if key in results:
                self.assertGreaterEqual(len(results[key]["support"]), 2)
                self.assertNotIn(sites[key]["check"], results[key]["support"])
                idx = (row.get("paths") or [row["path"]])[-1]
                x, _, z, w, _, length, _ = row["boxes"][idx]
                self.assertGreater(length, 0.3)
                self.assertLessEqual(abs(x) + w / 2, sites[key]["width"] / 2 + 0.001)
        self.assertEqual(connect(rows, sites, district), {})

    def test_truck_sides_do_not_correspond_to_paving(self):
        from neighbourhood.avenue_yards import paving_views

        site = read(CACHE / "sites.json")["7447"]
        support = paving_views("7447", site, 2.81, 0.88, 3.46, 5.46)
        self.assertNotIn("574095205573627", support)

    def test_street_audit_preserves_pilot_and_checks_all_addresses(self):
        from neighbourhood.avenue_yard_review import compare

        study = read(CACHE / "sites.json")
        results = read(yards.OUT / "fits.json")
        self.assertEqual(results["7469"], read(yards.OUT / "7469.json")["7469"])
        report = compare()
        self.assertEqual(study.keys(), report.keys())
        for k, item in report.items():
            self.assertEqual(
                set(results[k]["sources"]),
                set(study[k]["cameras"]) - {study[k]["check"]},
            )
            self.assertEqual(item["check"], study[k]["check"])
            self.assertLessEqual(
                len([c for c in item["routes"] if c["match"]]), len(item["previous"])
            )
        for row in report.values():
            score = row["overlap"]["fences"]["iou"]
            if score is not None:
                self.assertTrue(0 <= score <= 1)
        self.assertTrue(all(c["match"] for c in report["7469"]["routes"]))

    def test_release_records_and_credits_each_connection(self):
        import json, gzip
        from neighbourhood.avenue_release import PUBLIC

        with gzip.open(PUBLIC / "district/facades.bin") as f:
            rows = json.load(f)
        audit = read(yards.OUT / "connections.json")
        self.assertTrue(audit)
        credits = (PUBLIC / "district-sources.txt").read_text()
        for k, item in audit.items():
            row = next(
                r
                for r in rows
                if r["name"].startswith(k)
                and r["name"].endswith("avenue De Chateaubriand")
            )
            self.assertEqual(
                row["boxes"][(row.get("paths") or [row["path"]])[-1]][0], item["x"]
            )
            self.assertTrue(all(f"pKey={i}&" in credits for i in item["support"]))

    def test_walks_check_the_actual_rendered_extent(self):
        from neighbourhood.avenue_yard_review import access_check
        from neighbourhood.avenue_release import PUBLIC
        import json, gzip

        with gzip.open(PUBLIC / "district/facades.bin") as f:
            rows = json.load(f)[46:]
        with gzip.open(PUBLIC / "district/district.bin") as f:
            district = json.load(f)
        audit = access_check(rows, district)
        self.assertEqual(len(audit), 53)
        self.assertEqual(len(audit["7469"]), 2)
        self.assertFalse(any(v["blocked"] for v in audit["7469"]))
        for k in read(yards.OUT / "connections.json"):
            self.assertFalse(audit[k][-1]["blocked"])
            self.assertTrue(audit[k][-1]["reaches"])
