import json
import unittest
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_architect, kit_drawing

AVENUE = Path("runs/assemblies/architect/avenue")


def wall(rectangles):
    result = []
    for idx, (dx, dy) in enumerate([(0, 0), (9, -6)]):
        photo = np.full((1360, 1200, 3), 182, np.uint8)
        for l, t, r, b in rectangles:
            cv.rectangle(
                photo, (l + dx, t + 400 + dy), (r + dx, b + 400 + dy), (81, 79, 78), -1
            )
            cv.rectangle(
                photo,
                (l + dx, t + 400 + dy),
                (r + dx, b + 400 + dy),
                (215, 219, 224),
                5,
            )
        result.append(
            {
                "id": str(idx),
                "image": photo,
                "registered": True,
                "pose": [idx * 9, 2.4, 14],
                "shift": [dx, dy],
            }
        )
    return result


class FacadeDrawingTest(unittest.TestCase):
    def test_blank_or_unregistered(self):
        self.assertIsNone(kit_drawing.draw(8, wall([]), 7))
        views = wall([(280, 220, 416, 370)])
        views[1]["registered"] = False
        self.assertIsNone(kit_drawing.draw(8, views))
        views[1] = views[0]
        self.assertIsNone(kit_drawing.draw(8, views))

    def test_separate_twins_and_blank_brick(self):
        rects = [
            (258, 270, 356, 411),
            (740, 270, 892, 411),
            (260, 590, 358, 718),
            (540, 590, 632, 812),
            (658, 590, 750, 812),
        ]
        plan = kit_drawing.draw(8, wall(rects), 7)
        panels = block_architect.construct(plan, 8)["panels"]
        self.assertEqual([p["kind"] for p in panels], ["window"] * 3 + ["door"] * 2)
        for (_, *box), target in zip(plan["openings"], rects, strict=True):
            np.testing.assert_allclose(box, target, atol=10)
        self.assertEqual(plan["decks"], [])

    def test_artifact_in_one_view_only(self):
        pair = wall([(266, 230, 350, 398), (564, 236, 760, 396)])
        pair[1] = wall([])[1]
        self.assertIsNone(kit_drawing.draw(8, pair, 7))

    @unittest.skipUnless(
        (AVENUE / "7477-0.jpg").exists(), "Private paired images on the mini"
    )
    def test_working_pair(self):
        entry = json.loads((AVENUE / "source.json").read_text())["7477"]
        pair = [
            v | {"image": cv.imread(str(AVENUE / f"7477-{i}.jpg"))}
            for i, v in enumerate(entry["views"])
        ]
        plan = kit_drawing.draw(entry["width"], pair, entry["height"])
        model = block_architect.construct(plan, entry["width"])
        self.assertTrue(model["wallCells"])
        self.assertIn("stair", [r[0] for r in plan["openings"]])
        self.assertGreaterEqual(len(model["panels"]), 5)
        json.dumps(plan, allow_nan=False)

    @unittest.skipUnless(
        (AVENUE / "7477-0.jpg").exists(), "Private paired images on the mini"
    )
    def test_glass_grid_is_distinct_from_balcony(self):
        from neighbourhood.kit_enclosed import fit

        for key in ("7477", "7489", "7375"):
            with self.subTest(key=key):
                entry = json.loads((AVENUE / "source.json").read_text())[key]
                pair = [
                    v | {"image": cv.imread(str(AVENUE / f"{key}-{i}.jpg"))}
                    for i, v in enumerate(entry["views"])
                ]
                plan = kit_drawing.draw(entry["width"], pair, entry["height"])
                self.assertTrue(fit(plan, entry["width"], pair))

    @unittest.skipUnless(
        (AVENUE / "7431-0.jpg").exists(), "Private paired images on the mini"
    )
    def test_projecting_deck_and_door_seeds(self):
        entry = json.loads((AVENUE / "source.json").read_text())["7431"]
        pair = [
            v | {"image": cv.imread(str(AVENUE / f"7431-{i}.jpg"))}
            for i, v in enumerate(entry["views"])
        ]
        plan = kit_drawing.draw(entry["width"], pair, entry["height"])
        self.assertGreaterEqual(len(plan["decks"]), 1)
        for left, right, y, _, _ in plan["decks"]:
            self.assertTrue(
                any(
                    kind in ("panel", "side") and left < (a + c) / 2 < right and d == y
                    for kind, a, b, c, d in plan["openings"]
                )
            )
        self.assertGreaterEqual(len(plan["survey"]["heads"]), 3)

    @unittest.skipUnless(
        (AVENUE / "7347-0.jpg").exists(), "Private paired images on the mini"
    )
    def test_windows_above_walls_are_not_balcony_doors(self):
        entry = json.loads((AVENUE / "source.json").read_text())["7347"]
        pair = [
            v | {"image": cv.imread(str(AVENUE / f"7347-{i}.jpg"))}
            for i, v in enumerate(entry["views"])
        ]
        plan = kit_drawing.draw(entry["width"], pair, entry["height"])
        self.assertTrue(
            all(
                kind not in ("panel", "side")
                for kind, a, b, c, d in plan["openings"]
                if c <= 460
            )
        )

    @unittest.skipUnless(
        (AVENUE / "7437-0.jpg").exists(), "Private paired images on the mini"
    )
    def test_separate_windows_without_lobby(self):
        entry = json.loads((AVENUE / "source.json").read_text())["7437"]
        pair = [
            v | {"image": cv.imread(str(AVENUE / f"7437-{i}.jpg"))}
            for i, v in enumerate(entry["views"])
        ]
        plan = kit_drawing.draw(entry["width"], pair, entry["height"])
        self.assertNotIn("stair", [o[0] for o in plan["openings"]])

    def test_nonfinite_and_unusable_metadata(self):
        views = wall([(200, 292, 320, 458), (560, 286, 670, 451)])
        views[1]["shift"] = [0, float("nan")]
        self.assertIsNone(kit_drawing.draw(8, views))
        views[1]["shift"] = [0, 0]
        views[0]["image"] = views[0]["image"][:, :170]
        with self.assertRaisesRegex(ValueError, "paired"):
            kit_drawing.draw(8, views)

    @unittest.skipUnless(
        (AVENUE / "7477-0.jpg").exists(), "Private paired images on the mini"
    )
    def test_single_source(self):
        from neighbourhood.kit_drawing_batch import proposals

        entry = json.loads((AVENUE / "source.json").read_text())["7477"]
        results = proposals(AVENUE, {"7477": entry})
        self.assertTrue(results["7477"]["plan"])
        bad = entry | {"views": [*entry["views"], entry["views"][0]]}
        with self.assertRaises(ValueError):
            proposals(AVENUE, {"7477": bad})
