import unittest

import cv2 as cv
import numpy as np

from neighbourhood import kit, kit_axes


def elevation(single=False, blank=False):
    a = np.full((1360, 1200, 3), [48, 67, 104], np.uint8)
    for row in range(3):
        y = 232 + row * 320
        for x in [256] if single else [256, 808]:
            cv.rectangle(a, (x - 54, y), (x + 54, y + 180), (194, 194, 194), 8)
            cv.rectangle(a, (x - 48, y + 6), (x + 48, y + 171), (44, 32, 28), -1)
    if blank:
        a[:] = 110
    b = cv.warpAffine(a, np.float32([[1, 0, 90], [0, 1, -16]]), (1200, 1360))
    b[465:960, :412] = 55
    return [
        {
            "id": "east",
            "registered": True,
            "shift": [0, 0],
            "pose": [-6, 2.4, 16],
            "image": a,
        },
        {
            "id": "west",
            "registered": True,
            "shift": [90, -16],
            "pose": [5, 2.4, 16],
            "image": b,
        },
    ]


class AxisTests(unittest.TestCase):
    def test_two_aligned_flanks_with_partial_occlusion(self):
        grid = kit_axes.measure(8, elevation(), {"base": -380, "center": 538})
        self.assertAlmostEqual(grid["center"], 532, delta=10)
        self.assertAlmostEqual(grid["flank"], 276, delta=10)
        self.assertAlmostEqual(grid["sash"], 108, delta=17)
        self.assertAlmostEqual(grid["height"], 180, delta=16)
        for y, h in zip(grid["heads"], [-168, 152, 472], strict=True):
            self.assertAlmostEqual(y, h, delta=14)

    def test_no_mirroring_a_single_column_or_guessing_without_contrast(self):
        part = {"center": 538, "base": -380}
        self.assertIsNone(kit_axes.measure(8, elevation(single=True), part))
        self.assertIsNone(kit_axes.measure(8, elevation(blank=True), part))
        self.assertIsNone(kit_axes.measure(8, elevation(), None))
        self.assertIsNone(kit_axes.measure(8, elevation(), part | {"center": 800}))
        views = elevation()
        views[1]["id"] = "east"
        self.assertIsNone(kit_axes.measure(8, views, part))

    def test_posts_must_agree_with_axes_and_levels(self):
        axes = {"center": 520, "heads": [-140, 164, 468], "flank": 270}
        right = (1.8, [320, 720, 83, 386, 1.92])
        wrong = (1.9, [320, 802, 83, 386, 1.72])
        tied = (1.78, [330, 721, 93, 396, 1.45])
        high = (3.1, [320, 720, 20, 387, 1.4])
        self.assertEqual(
            kit_axes.balconies(axes, [right, wrong, high]),
            [[320, 720, 83, 1.92, "plain"], [320, 720, 386, 1.92, "plain"]],
        )
        self.assertFalse(kit_axes.balconies(axes, [right, tied]))
        self.assertFalse(kit_axes.balconies(axes, [high]))

    def test_blank_bay_never_fills_with_doors_or_stairs(self):
        part = {
            "center": 538,
            "base": -380,
            "shape": "step",
            "span": 196,
            "rise": 28,
            "spring": 0,
        }
        plan = kit_axes.draw(8, elevation(), part, 3)
        self.assertEqual(len(plan["openings"]), 6)
        self.assertFalse(plan.get("decks"))
        self.assertTrue(all(o[0] == "sash" for o in plan["openings"]))
        self.assertGreater(len(kit.construct(plan, 8, {})["boxes"]), 60)
        self.assertIsNone(kit_axes.draw(8, elevation(), part, 2))

    def test_upper_pair_and_triple_are_supported_by_door_jambs(self):
        views = elevation()
        for v in views:
            dx, dy = v["shift"]
            for y, positions in [(232, [424, 640]), (552, [424, 532, 640])]:
                for x in positions:
                    cv.rectangle(
                        v["image"],
                        (dx + x - 42, dy + y),
                        (dx + x + 42, dy + y + 236),
                        (210, 210, 210),
                        8,
                    )
        axes = {"center": 532, "flank": 276, "sash": 108, "heads": [-168, 152, 472]}
        decks = [[332, 732, y, 1.82, "plain"] for y in (68, 388)]
        doors = kit_axes.portals(axes, views, decks)
        self.assertEqual([o[-1] for o in doors], [68, 68, 388, 388, 388])
        self.assertFalse(kit_axes.portals(axes, views, []))

    def test_closed_predictions_for_two_empty_drafts(self):
        from neighbourhood import kit_axes_trial

        rows, results = kit_axes_trial.replay()
        self.assertEqual(len(rows), 57)
        for n in (149, 150):
            r = results[f"front-{n}"]
            self.assertEqual(r["initial"], 0)
            self.assertEqual(len(r["grid"]["decks"]), 2)
            self.assertEqual(len(r["grid"]["openings"]), 11)
            self.assertNotIn("flight", r["grid"])
        self.assertFalse(results["front-161"]["grid"]["decks"])
        self.assertFalse(results["front-008"]["grid"])

    def test_score_only_visible_marks_by_type_after_offset(self):
        from neighbourhood import kit_axes_check as check

        marked = [["glazed", 220, 145, 268, 268], ["sash", 50, 120, 102, 212]]
        proposed = [["double", 425, -100, 521, 146], ["panel", 85, -150, 189, 34]]
        self.assertEqual(check.tally(proposed, marked, [15, -10]), [1, 1, 1])
        self.assertEqual(check.tally([], marked, [15, -10]), [0, 2, 0])

    def test_registered_grids_and_balcony_masks(self):
        import os

        if not os.environ.get("REPLAY_CROPS"):
            self.skipTest("Local municipal imagery required")
        from neighbourhood import kit_axes_check as check

        cards = check.cards()
        self.assertEqual(len(cards), 4)
        self.assertEqual(len({c["views"][0]["id"] for c in cards}), 1)
        self.assertEqual([len(c["corners"]) for c in cards], [4, 0, 3, 3])
        for card in cards[:2]:
            self.assertGreater(card["counts"][1][0], card["counts"][0][0])
