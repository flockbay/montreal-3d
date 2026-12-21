import unittest

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import kit_porch as porch

DECK = [330, 710, 430, 1.42, "plain"]


def cameras(center, level=750, depth=1.64, width=128):
    out = []
    for i, x in enumerate([-3, 9]):
        v = {
            "id": f"view-{i}",
            "pose": [x, 2.4, 14],
            "shift": [-22 * i, 4 * i],
            "registered": True,
        }
        im = np.full((945, 1800, 3), 40, np.uint8)
        for j in range(4):
            u, w = arch.project(
                np.array([center - width / 2, center + width / 2]),
                level + j * 18,
                depth + j * 0.30,
                v["pose"],
                v["shift"],
            )
            cv.line(
                im,
                (300 + round(u[0]), round(w) - 204),
                (300 + round(u[1]), round(w) - 204),
                (192, 192, 192),
                6,
            )
        out.append(v | {"image": im})
    return out


class PorchTest(unittest.TestCase):
    def test_finds_either_side_of_a_wide_porch(self):
        for x in [410, 630]:
            spec, _ = porch.solve(DECK, 822, cameras(x))
            self.assertIsNotNone(spec)
            self.assertAlmostEqual(spec["x"], x, delta=17)
            self.assertAlmostEqual(spec["level"], 750, delta=6)
            self.assertAlmostEqual(spec["depth"], 1.64, delta=0.16)
            self.assertEqual(spec["rises"], 4)

    def test_one_camera_or_blank_second_view_cannot_supply_a_porch(self):
        a, b = cameras(410)
        b["image"][:] = 27
        for views in ([a], [a, a], [a, b], [a, b | {"registered": False}]):
            self.assertIsNone(porch.solve(DECK, 822, views)[0])

    def test_even_courses_across_whole_frontage_are_not_a_stair(self):
        views = cameras(510)
        for v in views:
            pixels = v["image"]
            pixels[:] = pixels.max(axis=1, keepdims=True)
        self.assertIsNone(porch.solve(DECK, 822, views)[0])

    def test_depth_can_differ_from_upper_balcony(self):
        result, _ = porch.solve(DECK, 822, cameras(486, depth=2.2))
        self.assertIsNotNone(result)
        self.assertAlmostEqual(result["depth"], 2.2, delta=0.2)

    def test_wide_paired_entrance_is_not_a_pair_of_narrow_flights(self):
        result, _ = porch.solve(DECK, 822, cameras(518, width=226))
        self.assertIsNotNone(result)
        self.assertGreaterEqual(result["width"], 195)
        self.assertAlmostEqual(result["x"], 518, delta=18)
        self.assertEqual(result["rises"], 4)

    def test_fitted_stoop_joins_door_and_retains_upper_flight(self):
        from neighbourhood import kit, kit_turn, kit_turn_trial
        from neighbourhood import kit_curb_trial as trial

        rows, routes, results = trial.replay()
        _, plans = kit_turn_trial.cohort()
        key = "front-155"
        route = results[key]["fit"] or routes[key]
        plan = plans[key]
        before = kit.signature(plan)
        part = {
            "width": 132,
            "x": 590,
            "depth": 1.48,
            "level": 750,
            "rises": 4,
            "going": 34,
        }
        fit = porch.attach(plan, route, part)
        self.assertEqual(fit["entry"], [590, 132, 4])
        self.assertEqual(fit["decks"][-1][2:], [750, 1.48, "low"])
        self.assertEqual(fit["flight"], route["flight"])
        self.assertTrue(all(fit["openings"][j][4] == 750 for j in porch.doors(plan)))
        self.assertEqual(kit.signature(plan), before)
        self.assertNotEqual(
            kit.signature(kit.construct(fit, rows[key]["width"], {})),
            kit.signature(
                kit.construct(kit_turn.attach(plan, route), rows[key]["width"], {})
            ),
        )
        self.assertEqual(porch.attach(plan, route, None), kit_turn.attach(plan, route))

    def test_frozen_geometry_on_working_pairs(self):
        from neighbourhood import kit_porch_trial as trial

        rows, results = trial.replay()
        self.assertEqual(len(rows), 16)
        self.assertTrue(any(r["part"] for r in results.values()))
        for r in results.values():
            if r["part"]:
                self.assertNotEqual(*r["geometry"])
                self.assertGreaterEqual(min(r["part"]["lines"]), 3)
            else:
                self.assertEqual(*r["geometry"])

    def test_porch_marks_are_local_to_their_check_crop(self):
        from neighbourhood import kit_porch_check as check

        obs = {"point": [80, 112], "origin": [362, 600]}
        self.assertEqual(check.mark(obs), [462, 740])
        self.assertIsNone(check.mark(obs | {"point": None}))

    def test_porch_scores_include_missing_original_platforms(self):
        import os

        if not os.environ.get("REPLAY_CROPS"):
            self.skipTest("Private municipal imagery required")
        from neighbourhood import kit_porch_check as check

        cards = list(check.cards())
        self.assertEqual(len(cards), 16)
        self.assertEqual(sum(c["errors"] is not None for c in cards), 6)
        self.assertEqual(sum(c["recovered"] for c in cards), 3)
        self.assertEqual(sum(c["rises"] is not None for c in cards), 3)
