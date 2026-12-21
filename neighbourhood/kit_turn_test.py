import unittest

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import kit_turn as turn

SLAB = [370, 756, 420, 1.82, "plain"]


def pair(sides):
    views = []
    for i, x in enumerate([-2, 8]):
        view = {
            "id": str(i),
            "pose": [x, 2.4, 15],
            "shift": [18 * i, 4 * i],
            "registered": True,
        }
        image = np.full((1360, 1450, 3), 87, np.uint8)
        for source in sides:
            points = arch.flight(source)

            def uv(p, v=view):
                x, y, z = p
                a, b = arch.project(
                    200 + 100 * x, 860 - 100 * y, z, v["pose"], v["shift"]
                )
                return (round(a), round(b + 400))

            for a, b in points:
                cv.line(image, uv(a), uv(b), (215, 220, 225), 3)
            for side in [0, 1]:
                for lift in (0, 0.98):
                    path = [
                        uv([x, y + lift, z]) for x, y, z in [p[side] for p in points]
                    ]
                    cv.polylines(
                        image, [np.array(path, np.int32)], False, (30, 30, 30), 5
                    )
        views.append(view | {"image": image})
    return views


class TurnTest(unittest.TestCase):
    def test_mirrored_routes_and_camera_agreement(self):
        for side in ["left", "right", "front"]:
            route = turn.flight(SLAB, side, 188, 285, 798, 21)
            views = pair([route])
            fit = turn.fit(SLAB, views)
            self.assertEqual(fit["side"], side)
            endpoint = fit["flight"][2][-1]
            np.testing.assert_allclose(endpoint, route[2][-1], atol=36)
            self.assertEqual(fit["flight"][2][0][1], SLAB[2])
            self.assertEqual(turn.fit(SLAB, views[::-1])["side"], side)

    def test_reject_missing_ambiguous_and_duplicate_support(self):
        self.assertIsNone(turn.fit(SLAB, pair([])))
        left, right = [
            turn.flight(SLAB, side, 188, 285, 798, 21) for side in ["left", "right"]
        ]
        self.assertIsNone(turn.fit(SLAB, pair([left, right])))
        views = pair([right])
        self.assertIsNone(turn.fit(SLAB, [views[0], views[0]]))
        self.assertIsNone(turn.fit(SLAB, [views[0], views[1] | {"registered": False}]))

    def test_inner_and_outer_treads_advance_through_each_turn(self):
        for side, spec in turn.templates(SLAB):
            points = np.array(arch.flight(spec))[:, :, [0, 2]]
            vec = np.diff(points, axis=0)
            tangent = vec.mean(axis=1)
            along = (vec * tangent[:, None, :]).sum(axis=2) / np.linalg.norm(
                tangent, axis=1
            )[:, None]
            self.assertGreater(along.min(), 0.04, (side, spec))

    def test_exclude_neighbouring_flights(self):
        for side, spec in turn.templates(SLAB, [232, -325, 903, 860]):
            self.assertTrue(220 <= spec[2][-1][0] <= 915)

    def test_only_connect_real_landing_and_keep_threshold(self):
        from neighbourhood import kit

        plan = {
            "wall": [120, -285, 1004, 860],
            "brick": "#553221",
            "iron": "#241b19",
            "trim": "#847660",
            "stone": "#a59b7c",
            "openings": [
                ["glazed", 410, 175, 500, 420],
                ["glazed", 534, 175, 624, 420],
                ["double", 500, 500, 635, 736],
            ],
            "decks": [[370, 756, 110, 1.82, "plain"], SLAB],
        }
        before = kit.signature(plan)
        for side in ["left", "right", "front"]:
            spec = turn.flight(SLAB, side, 188, 285, 798, 21)
            drawing = turn.attach(plan, {"side": side, "flight": spec})
            model = kit.construct(drawing, 8.84, {})
            self.assertTrue(model["flight"])
            self.assertEqual(drawing["wall"][3], 798)
            self.assertEqual(drawing["decks"][1][-1], "access")
            self.assertEqual(drawing["decks"][2][2], 736)
            self.assertEqual(kit.signature(plan), before)
        self.assertFalse(turn.eligible(plan | {"openings": plan["openings"][1:]}))
        self.assertFalse(turn.eligible(plan | {"decks": [SLAB]}))
        self.assertEqual(
            len(
                turn.attach(
                    plan | {"openings": plan["openings"][:-1]},
                    {"side": side, "flight": spec},
                )["decks"]
            ),
            2,
        )

    def test_replay_distinct_camera_pairs(self):
        from neighbourhood import kit_turn_trial as trial

        rows, results = trial.replay()
        self.assertEqual(len(rows), 16)
        for r in results.values():
            if r["fit"]:
                self.assertGreater(r["fit"]["score"], 0.12)
                self.assertEqual(len(r["fit"]["votes"]), 2)
                self.assertNotEqual(r["geometry"][0], r["geometry"][1])
            else:
                self.assertEqual(r["geometry"][0], r["geometry"][1])

    def test_projected_foot_uses_extended_check_crop_and_registered_view(self):
        from neighbourhood import kit_turn_check as check

        view = {"registered": True, "shift": [0, 0], "pose": [3, 2.4, 15]}
        self.assertEqual(check.error([500, 620, 300], view, [300, 168]), 0)
        self.assertIsNone(check.error([500, 620, 300], view, None))
        self.assertIsNone(
            check.error([500, 620, 300], view | {"registered": False}, [300, 168])
        )

    def test_check_camera_misses_and_abstentions(self):
        import os

        if not os.environ.get("REPLAY_CROPS"):
            self.skipTest("Private municipal imagery required")
        from neighbourhood import kit_turn_check as check

        cards = list(check.cards())
        self.assertEqual(len(cards), 16)
        self.assertEqual(len({c["camera"] for c in cards}), 11)
        self.assertEqual(sum(c["errors"] is not None for c in cards), 8)
        self.assertEqual(sum(c["grades"][1] == "Withheld" for c in cards), 2)
        for card in cards:
            self.assertEqual(len(card["views"]), 3 if card["registered"] else 2)
