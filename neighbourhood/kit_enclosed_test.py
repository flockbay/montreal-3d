"""Synthetic elevations exercise bright pane grids and missing evidence."""

import unittest

import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import kit_enclosed as kit


def sample():
    plan = {
        "wall": [200, -180, 840, 850],
        "openings": [["picture", 425, 0, 575, 440], ["side", 425, 500, 575, 700]],
        "trim": "#abacac",
        "iron": "#765432",
        "stone": "#9b9992",
        "brick": "#844538",
        "decks": [],
        "details": [[500, y, 148, 7, 6, 5, "#ddccbb"] for y in (80, 132, 199, 360)],
    }
    views = []
    for i, (dx, dy) in enumerate([(0, 0), (-32, 12)]):
        image = np.full((1360, 1200, 3), 115, dtype=np.uint8)
        crop = image[400 + dy : 860 + dy, 425 + dx : 575 + dx]
        crop[:] = 47
        crop[:, 76:82] = 230
        for y in [0, 80, 160, 196, 276, 356, 436]:
            crop[y : y + 6] = 215
        views.append(
            {
                "id": str(i),
                "image": image,
                "shift": [dx, dy],
                "registered": True,
                "pose": [i * 7, 2.4, 14],
            }
        )

    return plan, views


class EnclosedTest(unittest.TestCase):
    def test_fit_without_stair_label(self):
        plan, views = sample()
        result = kit.fit(plan, 6.4, views)
        self.assertEqual(len(result["rows"]), 7)
        self.assertAlmostEqual(result["rows"][2], 163, delta=3)
        self.assertAlmostEqual(result["rows"][3], 199, delta=3)
        self.assertAlmostEqual(result["centre"], 504, delta=2)
        self.assertEqual(len(kit.landmarks(plan, 6.4, result)), 4)
        kit.apply(plan, 6.4, result)
        model = arch.construct(plan, 6.4)
        kit.decorate(model, plan, 6.4, result)
        self.assertGreater(len(model["boxes"]), 20)
        self.assertFalse(any(b[-1] == "#ddccbb" for b in model["boxes"]))

    def test_reject_one_view_or_flat_photo(self):
        plan, views = sample()
        self.assertIsNone(kit.fit(plan, 6.4, views[:1]))
        views[1]["image"][:] = 0
        self.assertIsNone(kit.fit(plan, 6.4, views))

    def test_reject_opening_without_door(self):
        plan, views = sample()
        plan["openings"][1][0] = "sash"
        self.assertIsNone(kit.fit(plan, 6.4, views))

    def test_repeated_camera_is_not_confirmation(self):
        plan, views = sample()
        views[1]["pose"] = views[0]["pose"]
        self.assertIsNone(kit.fit(plan, 6.4, views))

    def test_no_landing_band_on_uniform_rows(self):
        plan, views = sample()
        for v in views:
            x, y = v["shift"]
            img = v["image"][400 + y : 840 + y, 425 + x : 575 + x]
            img[:] = 47
            img[:, 76:82] = 230
            for start in range(0, 440, 87):
                img[start : start + 5] = 228
        fit = kit.fit(plan, 6.4, views)
        self.assertEqual(len(fit["rows"]), 6)
        self.assertNotIn("Landing band", fit["parameters"])

    def test_contrasting_masonry_head(self):
        plan, views = sample()
        for v in views:
            x, y = v["shift"]
            v["image"][310 + y : 400 + y, 425 + x : 575 + x] = [43, 52, 68]
        fit = kit.fit(plan, 6.4, views)
        self.assertTrue(fit["accent"])
        self.assertLessEqual(fit["rows"][0], 8)

    def test_prior_marks_use_drawn_mullions(self):
        plan, views = sample()
        width = 6.4
        fit = kit.fit(plan, width, views)
        old = [round(860 - 100 * xyz[1]) for xyz, _ in kit.landmarks(plan, width, fit)]
        self.assertIn(132, old)

    def test_prior_bar_coordinates(self):
        plan, views = sample()
        fit = kit.fit(plan, 6.4, views)
        old = next(
            xyz
            for xyz, _ in kit.landmarks(plan, 6.4, fit)
            if round(860 - 100 * xyz[1]) == 132
        )
        self.assertAlmostEqual(old[2], 0.06)

    def test_no_competing_pane_grid(self):
        plan, views = sample()
        fit = kit.fit(plan, 6.4, views)
        kit.apply(plan, 6.4, fit)
        m = arch.construct(plan, 6.4)
        kit.decorate(m, plan, 6.4, fit)
        bars = [b for b in m["boxes"] if b[3] == 1.5 and b[4] == 0.07]
        self.assertEqual(len(bars), len(fit["rows"]))
        for a, b in kit.landmarks(plan, 6.4, fit):
            self.assertTrue(any(np.allclose([bar[1], bar[2]], b[1:]) for bar in bars))
