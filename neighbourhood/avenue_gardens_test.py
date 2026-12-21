import unittest


class GardenSurvey(unittest.TestCase):
    def test_raw_inventory_includes_every_eligible_camera_and_splits_checks(self):
        from neighbourhood.avenue_gardens import sites
        from neighbourhood.avenue_views import OUT, read

        inventory = read(OUT / "inventory.json")
        study = sites()
        self.assertEqual(study.keys(), inventory.keys())
        for key, site in study.items():
            self.assertEqual(
                set(site["cameras"]),
                set(inventory[key]["review"] + [inventory[key]["check"]]),
            )
            self.assertEqual(site["check"], inventory[key]["check"])
            self.assertNotIn("garden", site)
            self.assertNotIn("paths", site)
        self.assertEqual(len(study["7469"]["cameras"]), 29)
        self.assertTrue(4 < study["7469"]["depth"] < 5)

    def test_pilot_is_independent_of_examples_and_manual_layout(self):
        from neighbourhood.avenue_gardens import detect, read, CACHE, examples

        row = read(CACHE / "sites.json")["7469"]
        result = detect("7469", row)
        self.assertEqual(set(result["views"]), set(row["cameras"]))
        self.assertNotIn(row["check"], result["sources"])
        self.assertNotIn("7469", examples())
        self.assertTrue(result["beds"])
        self.assertTrue(result["fences"])
        self.assertFalse(result["gates"])
        self.assertEqual(result, detect("7469", dict(row, garden={}, paths=[123])))
        for run in result["beds"] + result["fences"]:
            self.assertGreaterEqual(len(run["support"]), 2)
            self.assertTrue(0 <= run["start"] < run["end"] <= 1)

    def test_panel_and_iron_gate_have_separate_evidence(self):
        from neighbourhood.avenue_gardens import detect, read, CACHE

        study = read(CACHE / "sites.json")
        for k, kind, centre in [("7364", "panel", 0.08), ("7443", "iron", 0.55)]:
            result = detect(k, study[k])
            self.assertTrue(
                any(
                    v["kind"] == kind
                    and abs((v["start"] + v["end"]) / 2 - centre) < 0.12
                    and len(v["support"]) >= 2
                    for v in result["gates"]
                ),
                k,
            )
        for k in ("7375", "7316"):
            result = detect(k, study[k])
            self.assertFalse(result["gates"])
            self.assertFalse(result["fences"])

    def test_comparison_scores_predictions_only_after_they_are_frozen(self):
        from neighbourhood.avenue_gardens import benchmark, CACHE, read

        result = benchmark("7469", read(CACHE / "7469.json"), CACHE / "before.bin")
        self.assertEqual(result["beds"]["observed"], 2)
        self.assertEqual(result["fences"]["observed"], 2)
        self.assertTrue(0 < result["beds"]["iou"] <= 1)
        self.assertTrue(0 < result["fences"]["iou"] < 1)

    def test_all_stops_and_no_leakage(self):
        from neighbourhood.avenue_gardens import CACHE, read

        study = read(CACHE / "sites.json")
        results = read(CACHE / "detections.json")
        self.assertEqual(len(study), 53)
        self.assertEqual(study.keys(), results.keys())
        for k, r in results.items():
            self.assertEqual(set(r["views"]), set(study[k]["cameras"]))
            self.assertNotIn(study[k]["check"], r["sources"])

    def test_placement_respects_prior_review_and_requires_path_clearance(self):
        from neighbourhood.avenue_access import (
            yard_specs,
            gardens,
            point,
            corridors,
            fence_runs,
        )
        from neighbourhood.avenue_gardens import CACHE, read, WORK
        from neighbourhood.avenue_release import PUBLIC
        import gzip, json
        import shapely as sh

        with gzip.open(CACHE / "before.bin") as fi:
            rows = [
                r
                for r in json.load(fi)
                if r["name"].endswith("avenue De Chateaubriand")
            ]
        with gzip.open(PUBLIC / "district/district.bin") as fi:
            district = json.load(fi)
        reviewed = read(WORK / "provenance.json")["records"]
        specs = yard_specs(
            rows, reviewed, read(CACHE / "sites.json"), read(CACHE / "detections.json")
        )
        self.assertEqual(specs["7469"]["garden"], reviewed["7469"]["garden"])
        self.assertNotIn("garden", specs["7316"])
        self.assertNotIn("garden", specs["7375"])
        self.assertTrue(specs["7437"]["garden"]["gates"])
        self.assertTrue(specs["7364"]["garden"]["gates"])
        self.assertFalse(specs["7347"].get("garden", {}).get("gates"))
        self.assertTrue(specs["7403"]["garden"]["beds"])
        chosen = [r for r in rows if r["name"].startswith(("7437", "7364", "7403"))]
        starts = [len(r["rods"]) for r in chosen]
        placed = gardens(rows, specs, district)
        self.assertTrue(placed["7437"]["gate"])
        self.assertTrue(placed["7364"]["gate"])
        paths = sh.union_all(list(corridors(rows)))
        pavement = sh.STRtree(
            [sh.Polygon(p[0], p[1:]) for p in district["walk"] + district["road"]]
        )
        for row, start in zip(chosen, starts):
            for a, b, *_ in row["rods"][start:]:
                line = sh.LineString([point(row, a), point(row, b)])
                self.assertFalse(paths.intersects(line))
                self.assertFalse(len(pavement.query(line, predicate="intersects")))
                for x, w in row.get("paving", []):
                    self.assertTrue(
                        min(a[0], b[0]) > -x + w / 2 or max(a[0], b[0]) < -x - w / 2
                    )

    def test_public_geometry_and_credits_follow_placed_features(self):
        from neighbourhood.avenue_gardens import read, CACHE
        from neighbourhood.avenue_release import PUBLIC
        import gzip, json

        audit = read(CACHE / "placed.json")

        def street(path):
            with gzip.open(path) as f:
                return {
                    r["name"][:4]: r
                    for r in json.load(f)
                    if r["name"].endswith("avenue De Chateaubriand")
                }

        old = street(CACHE / "before.bin")
        new = street(PUBLIC / "district/facades.bin")
        self.assertEqual(street(CACHE.parent / "yards/before.bin")["7469"], old["7469"])
        self.assertEqual(
            street(CACHE.parent / "audit/before.bin")["7469"]["boxes"],
            old["7469"]["boxes"],
        )
        self.assertTrue(new["7469"].get("paths"))
        self.assertLess(len(new["7469"]["rods"]), len(old["7469"]["rods"]))
        self.assertGreater(len(new["7437"]["rods"]), len(old["7437"]["rods"]))
        self.assertGreater(len(new["7364"]["boxes"]), len(old["7364"]["boxes"]))
        credits = (PUBLIC / "district-sources.txt").read_text()
        for k, row in audit.items():
            if row["applied"]:
                self.assertNotEqual(new[k], old[k], k)
                self.assertTrue(row["sources"])
                self.assertTrue(
                    all(f"pKey={key}&" in credits for key in row["sources"])
                )

    def test_open_panel_is_visible_and_iron_keeps_a_dark_finish(self):
        import json, gzip
        from neighbourhood.avenue_release import PUBLIC

        with gzip.open(PUBLIC / "district/facades.bin") as f:
            rows = {
                r["name"][:4]: r
                for r in json.load(f)
                if r["name"].endswith("avenue De Chateaubriand")
            }
        boards = [b for b in rows["7364"]["boxes"] if b[6] == "#795b47"]
        self.assertGreater(max(b[0] for b in boards) - min(b[0] for b in boards), 0.29)
        self.assertEqual(rows["7437"]["rods"][-1][-1], "#302d29")

    def test_standalone_yard_without_entrance_annotations(self):
        from neighbourhood.avenue_gardens import read, CACHE
        from neighbourhood.avenue_access import gardens
        from neighbourhood.avenue_release import PUBLIC
        import gzip, json

        site = read(CACHE / "sites.json")["7469"]
        row = dict(name="7469", a=site["a"], b=site["b"], rods=[], flight=[])
        with gzip.open(PUBLIC / "district/district.bin") as f:
            district = json.load(f)
        beds = [
            [v["start"], v["end"], v["height"]]
            for v in read(CACHE / "detections.json")["7469"]["beds"]
        ]
        gardens([row], {"7469": {"garden": {"beds": beds}}}, district)
        self.assertTrue(row.get("hedges"))
