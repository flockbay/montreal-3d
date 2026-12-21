import unittest

from neighbourhood import block_architect as arch


class RoofTest(unittest.TestCase):
    def test_hip_extents_and_courses(self):
        plan = arch.plans()["7407"]
        plan["roofProfile"] = {
            "rise": 64,
            "inset": 34,
            "setback": 32,
            "courses": 8,
            "color": "#324639",
        }
        m = arch.construct(plan, 7.6)
        slabs = [b for b in m["boxes"] if b[6] == "#324639"]
        self.assertEqual(len(slabs), 8)
        self.assertAlmostEqual(slabs[0][3], 3.72)
        self.assertAlmostEqual(slabs[-1][3], 3.04)
        self.assertAlmostEqual(slabs[-1][5], 1.38)
        self.assertAlmostEqual(slabs[-1][1] + slabs[-1][4] / 2, 8.92)
        plan["roofProfile"]["inset"] = 200
        with self.assertRaises(ValueError):
            arch.construct(plan, 7.6)


class AvenueTest(unittest.TestCase):
    def test_reserve_panorama_globally(self):
        from neighbourhood import block_avenue as av

        with self.assertRaises(ValueError):
            av.check_split({"1": ["a", "b"], "2": ["c", "d"]}, {"1": "e", "2": "a"})
        with self.assertRaises(ValueError):
            av.check_split({"1": ["a", "b"]}, {})
        av.check_split({"1": ["a", "b"], "2": ["c", "d"]}, {"1": "e", "2": "e"})

    def test_freeze_includes_geometry_but_excludes_notes(self):
        from neighbourhood import block_avenue as av

        p = arch.plans()["7407"]
        before = av.digest(p, p, 7.6)
        p["note"] = "test"
        self.assertEqual(before, av.digest(p, p, 7.6))
        p["decks"][0][3] += 0.2
        self.assertNotEqual(before, av.digest(p, p, 7.6))


class GableTest(unittest.TestCase):
    def test_gable_has_matching_rakes_and_a_peak_above_the_eaves(self):
        plan = arch.plans()["7407"]
        plan["gables"] = [[412, 772, 70, 108, 42, 9, "#f8e9da"]]
        rods = [
            (a, b)
            for a, b, _, col in arch.construct(plan, 7.6)["rods"]
            if col == "#f8e9da"
        ]
        self.assertEqual(len(rods), 2)
        self.assertEqual(rods[0][1], rods[1][1])
        self.assertAlmostEqual(rods[0][1][1] - rods[0][0][1], 1.08)
        self.assertAlmostEqual(rods[1][0][0] - rods[0][0][0], 3.6)

    def test_all_remaining_models_are_frozen(self):
        from neighbourhood import block_avenue as av

        rows = av.frozen()
        self.assertEqual(len(rows), 42)
        self.assertFalse(rows.keys() & arch.plans().keys())
        self.assertEqual(len({r["reserved"] for r in rows.values()}), 11)
        for r in rows.values():
            self.assertGreaterEqual(len(r["working"]), 2)
            self.assertEqual(len(set(r["working"])), len(r["working"]))
            self.assertEqual(
                r["signature"],
                av.digest(r["first"], r["first"] | r["changes"], r["width"]),
            )
            for model in (r["first"], r["first"] | r["changes"]):
                m = arch.construct(model, r["width"])
                self.assertTrue(all(min(b[3:6]) > 0 for b in m["boxes"]))


class CameraTest(unittest.TestCase):
    def test_unregistered_views_are_excluded_from_measurement(self):
        from neighbourhood import block_avenue as av

        self.assertIsNone(av.edge_scores({"views": [{"registered": False}]}))

    def test_reservation_excludes_all_prior_photos(self):
        from neighbourhood import block_avenue as av

        with self.assertRaises(ValueError):
            av.check_split({"1": ["a", "b"]}, {"1": "c"}, prior={"a", "b", "c"})

    def test_test_summary_has_all_verdicts(self):
        from neighbourhood import block_avenue as av

        results = av.results()
        self.assertEqual(results.keys(), av.frozen().keys())
        self.assertEqual(
            av.totals(results), {"first": 3, "revised": 27, "tie": 8, "hidden": 4}
        )
        for row in results.values():
            self.assertTrue(row["why"] and row["observation"])

    def test_gallery_labels_test_views(self):
        from neighbourhood import block_avenue as av

        row = {
            "name": "7358–7362 avenue De Chateaubriand",
            "note": "Study",
            "views": [{"registered": False, "label": "Test"}],
            "score": None,
        }
        av.annotate(row, av.results()["7358"])
        self.assertIn("unregistered", row["views"][0]["label"])
        self.assertIn("Revised", row["note"])
        self.assertEqual(len(row["grades"]), 2)

    def test_final_review_has_no_pending_labels(self):
        from neighbourhood import block_avenue as av

        src = (av.Path(__file__).parents[1] / "street/architect-study.html").read_text()
        page = av.review_page(src, av.totals(av.results()))
        self.assertNotIn("pending", page)
        self.assertIn("Approximate camera", page)
        self.assertIn("27 buildings", page)
