import unittest

import numpy as np
import shapely as sh

from neighbourhood import block_architect as arch
from neighbourhood import kit_curb as curb
from neighbourhood import kit_turn


def camera(key, x, grade, shift):
    v = {"pose": [x, 2.4, 14], "registered": True, "id": key, "shift": [20, shift]}
    image = np.full((640, 3000, 3), 110, np.uint8)
    if grade:
        _, y = arch.project(400, grade, 6, v["pose"], v["shift"])
        image[round(y) - 660 :] = 55
    return v | {"image": image}


class CurbTest(unittest.TestCase):
    def test_first_continuous_strip_in_front_of_facade(self):
        face = {"a": [8, 0], "b": [0, 0]}
        tree = sh.STRtree(
            [sh.box(-1, 3, 9, 6), sh.box(-1, 10, 9, 14), sh.box(-1, -7, 9, -2)]
        )
        np.testing.assert_allclose(curb.bounds(face, tree), [[3, 6]] * 3)
        self.assertIsNone(curb.bounds(face, sh.STRtree([sh.box(-1, 3, 5, 6)])))

    def test_two_views_must_agree_on_curb(self):
        a = camera("a", 1, 833, 0)
        b = camera("b", 7, 833, -10)
        bounds = np.array([[3, 6]] * 3)
        self.assertAlmostEqual(curb.locate([a, b], 8, bounds)["level"], 833, delta=3)
        for other in [a, camera("c", 7, 0, 0), camera("d", 7, 865, 0)]:
            self.assertIsNone(curb.locate([a, other], 8, bounds))

    def test_rise_above_curb_lowers_pixel_coordinate(self):
        points = np.array(
            [
                [4 + i * 0.18, d, h, 2]
                for i in [-1, 0, 1]
                for d, h in [(6, 57.3), (3, 57.46)]
            ]
        )
        result = curb.rise(points, 4, 3, 3, 6)
        self.assertEqual(result["cm"], 16)
        self.assertIsNone(curb.rise(points, 4, 1, 3, 6))
        self.assertIsNone(curb.rise(points[:2], 4, 3, 3, 6))

    def test_regrade_keeps_anchor_and_only_changes_height_outside_tolerance(self):
        deck = [360, 670, 426, 1.4, "plain"]
        route = {
            "side": "right",
            "flight": kit_turn.flight(deck, "right", 220, 260, 758, 19),
        }
        change = curb.adjustment(route, 834)[0]
        self.assertEqual(change["flight"][2][0], route["flight"][2][0])
        self.assertEqual(change["flight"][2][-1], [890, 817, 330])
        self.assertEqual(change["flight"][0], 22)
        self.assertIsNone(curb.adjustment(route, 771)[0])
        self.assertEqual(route["flight"][2][-1][1], 758)

    def test_projection_only_moves_the_vertical_axis(self):
        from neighbourhood import kit_curb_trial as trial

        rows, routes, results = trial.replay()
        self.assertEqual(len(rows), 16)
        self.assertTrue(any(r["fit"] for r in results.values()))
        self.assertTrue(
            any(r["decision"] == "inside sidewalk" for r in results.values())
        )
        for k, r in results.items():
            if r["fit"]:
                path = r["fit"]["flight"][2]
                prev = routes[k]["flight"][2]
                self.assertEqual([p[::2] for p in path], [p[::2] for p in prev])
                self.assertEqual(path[0], prev[0])
                self.assertNotEqual(path[-1], prev[-1])
                self.assertGreaterEqual(min(r["ground"]["returns"]), 3)
                self.assertEqual(abs(path[-1][1] - r["grade"]), 17)
            else:
                self.assertEqual(*r["geometry"])

    def test_comparison_retains_abstentions(self):
        import os

        if not os.environ.get("REPLAY_CROPS"):
            self.skipTest("Private municipal imagery required")
        from neighbourhood import kit_curb_check as check

        cards = list(check.cards())
        self.assertEqual(len(cards), 16)
        measured = [c for c in cards if c["errors"]]
        self.assertEqual(len(measured), 8)
        self.assertEqual(len({c["camera"] for c in measured}), 6)
        self.assertTrue(any(c["errors"][0] == c["errors"][1] for c in measured))
        self.assertTrue(any(c["errors"][0] != c["errors"][1] for c in measured))

    def test_regrade_rejects_fold_instead_of_claiming_tolerance(self):
        from neighbourhood import kit_turn_trial

        _, results = kit_turn_trial.replay()
        route = results["front-166"]["fit"]
        self.assertEqual(curb.adjustment(route, 829)[1], "folded flight")
        self.assertEqual(curb.adjustment(route, 758)[1], "within tolerance")

    def test_no_ground_porch_disappears_when_adjusting_the_route(self):
        from neighbourhood import kit_curb_trial, kit_turn_trial

        _, routes, results = kit_curb_trial.replay()
        _, plans = kit_turn_trial.cohort()
        for k, r in results.items():
            if not r["fit"]:
                continue
            before = kit_turn.attach(plans[k], routes[k])
            after = kit_turn.attach(plans[k], r["fit"])
            self.assertFalse("entry" in before and "entry" not in after, k)
