import unittest

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import kit_foot, kit_turn

DECK = [376, 732, 416, 1.62, "plain"]
WALL = [120, -280, 976, 860]


def pair(target, hide=False):
    out = []
    x, y, z = target
    for i, u in enumerate([2.2, 11.7]):
        image = np.full((945, 1800, 3), 64, np.uint8)
        view = {
            "id": str(i),
            "pose": [u, 2.4, 15.4],
            "shift": [i * 40, 0],
            "registered": True,
        }
        for j in range(1, 9):
            a, b = arch.project(
                np.array([x - 46, x + 46]),
                y - j * 18,
                (z - (j - 0.5) * 24) / 100,
                view["pose"],
                view["shift"],
            )
            cv.line(
                image,
                (round(a[0]) + 300, round(b) - 200),
                (round(a[1]) + 300, round(b) - 200),
                (188, 188, 188),
                6,
            )
        if hide and i:
            image[:] = 48
        out.append(view | {"image": image})
    return out


class FootTest(unittest.TestCase):
    def test_projected_end_moves_to_repeated_treads(self):
        for side, target in [("right", [890, 794, 336]), ("left", [218, 794, 336])]:
            prior = {
                "side": side,
                "flight": kit_turn.flight(DECK, side, 212, 315, 814, 22),
            }
            choice = kit_foot.solve(DECK, WALL, prior, pair(target))
            self.assertIsNotNone(choice)
            np.testing.assert_allclose(choice["flight"][2][-1], target, atol=18)
            self.assertEqual(choice["flight"][2][0], prior["flight"][2][0])
            self.assertTrue(kit_turn.advances(np.array(arch.flight(choice["flight"]))))

    def test_occlusion_and_duplicate_cameras_abstain(self):
        prior = {
            "side": "right",
            "flight": kit_turn.flight(DECK, "right", 212, 315, 814, 22),
        }
        views = pair([890, 794, 336], hide=True)
        self.assertIsNone(kit_foot.solve(DECK, WALL, prior, views))
        self.assertIsNone(kit_foot.solve(DECK, WALL, prior, [views[0], views[0]]))
        self.assertIsNone(kit_foot.solve(DECK, WALL, None, views))

    def test_two_parallel_flights_cannot_exchange_cameras(self):
        target = [854, 786, 290]
        prior = {
            "side": "right",
            "flight": kit_turn.flight(DECK, "right", 193, 362, 784, 21),
        }
        views = pair(target)
        for v, w in zip(views, pair([969, 786, 290]), strict=True):
            v["image"] = np.maximum(v["image"], w["image"])
        sol = kit_foot.solve(DECK, WALL, prior, views)
        self.assertIsNotNone(sol)
        np.testing.assert_allclose(sol["flight"][2][-1], target, atol=18)
        self.assertTrue(sol["paired"])

    def test_sealed_stairs_keep_uncertain_geometry(self):
        from neighbourhood import kit_foot_trial as trial

        rows, results = trial.replay()
        self.assertEqual(len(rows), 16)
        for r in results.values():
            if r["fit"]:
                self.assertGreaterEqual(min(r["fit"]["lines"]), 4)
                self.assertNotEqual(*r["geometry"])
            else:
                self.assertTrue(r["decision"])
                self.assertEqual(*r["geometry"])

    def test_check_includes_unmodified_predictions(self):
        import os

        if not os.environ.get("REPLAY_CROPS"):
            self.skipTest("Private municipal imagery required")
        from neighbourhood import kit_foot_check as check

        cards = list(check.cards())
        self.assertEqual(len(cards), 16)
        self.assertEqual(sum(c["errors"] is not None for c in cards), 8)
        self.assertTrue(
            any(c["errors"] and c["errors"][0] == c["errors"][1] for c in cards)
        )
        self.assertTrue(
            any(c["errors"] and c["errors"][0] != c["errors"][1] for c in cards)
        )
        for c in cards:
            self.assertEqual(len(c["views"]), 3 if c["registered"] else 2)

    def test_check_marker_uses_displayed_crop_coordinates(self):
        from neighbourhood import kit_foot_check as check

        view = {"registered": True, "shift": [0, 0], "pose": [3, 2.4, 15]}
        mark = [300, 168]
        route = {"flight": [20, 96, [[500, 620, 300]]]}
        crop = [-250, -610, 1680, 1680]
        self.assertEqual(
            check.markers(view, mark, crop, route, route), [[750, 1230]] * 3
        )
        self.assertIsNone(check.markers(view, None, crop, route, route))
