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
