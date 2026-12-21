import unittest

import numpy as np

from neighbourhood import kit
from neighbourhood import kit_parapet as roof


def pair(kind, wire=True):
    views = []
    for i, (dx, dy) in enumerate([(0, 0), (-60, 9)]):
        im = np.full((875, 1200, 3), 240, np.uint8)
        x = np.abs(np.arange(1200) - dx - 630) / 145
        height = {
            "arch": np.maximum(0, 1 - x**2) * 86,
            "gable": np.maximum(0, 1 - x) * 105,
            "step": (x <= 1) * 32,
            "flat": np.zeros_like(x),
            "tiered": (x <= 1) * 26 + (x <= 0.67) * 33 + (x <= 0.09) * 30,
        }[kind]
        im[np.arange(len(im))[:, None] >= 380 - height + dy] = [50, 75, 112]
        if wire:
            im[195:201] = 30
        views.append({"id": str(i), "shift": [dx, dy], "registered": True, "image": im})
    return views


class ParapetTest(unittest.TestCase):
    def test_shape_base_and_position_ignore_wires(self):
        for kind in ["arch", "gable", "step"]:
            fit = roof.fit(8, pair(kind))
            self.assertEqual(fit["shape"], kind)
            self.assertAlmostEqual(fit["center"], 630, delta=9)
            self.assertAlmostEqual(fit["base"], -330, delta=7)
            self.assertAlmostEqual(fit["span"], 290, delta=30)

    def test_two_tiers_and_center_finial(self):
        fit = roof.fit(8, pair("tiered"))
        self.assertEqual(fit["shape"], "tiered")
        self.assertAlmostEqual(fit["rise"], 59, delta=7)

    def test_flat_occluded_disagreeing_and_boundary_cases(self):
        self.assertIsNone(roof.fit(8, pair("flat")))
        views = pair("arch")
        views[1]["image"] = pair("flat")[1]["image"]
        self.assertIsNone(roof.fit(8, views))
        views = pair("arch")
        views[1]["image"][:] = 50
        self.assertIsNone(roof.fit(8, views))
        views = pair("arch")
        views[1]["id"] = "0"
        self.assertIsNone(roof.fit(8, views))

    def test_solid_cap_follows_fitted_profile(self):
        plan = {
            "brick": "#755452",
            "trim": "#b9b6ad",
            "iron": "#303031",
            "stone": "#aa9867",
            "wall": [200, -305, 1000, 850],
            "openings": [["sash", 400, -210, 490, 0]],
        }
        part = roof.fit(8, pair("arch"))
        revised = roof.apply(plan, part)
        self.assertEqual(plan["wall"][1], -305)
        self.assertEqual(revised["wall"][1], part["base"])
        model = kit.construct(revised, 8, {})
        self.assertGreater(len(model["boxes"]), 70)
        self.assertTrue(all(min(b[3:6]) > 0 for b in model["boxes"]))
        self.assertIsNone(roof.apply(plan, part | {"base": -180}))
        self.assertIsNone(roof.apply(plan | {"arch": True}, part))

    def test_rebuild_private_models_before_checks(self):
        from neighbourhood import kit_parapet_trial as trial

        rows, records = trial.replay()
        self.assertEqual(len(rows), 57)
        chosen = {k for k, r in records.items() if r.get("review")}
        self.assertEqual(chosen, {"front-008", "front-017", "front-147"})
        self.assertEqual(len({rows[k]["reserved"] for k in chosen}), 3)
        for key in chosen:
            models = trial.models(records[key], rows[key]["width"])
            self.assertEqual(len(models), 3)
            self.assertEqual(len(set(map(kit.signature, models))), 3)

    def test_score_visible_outline_only(self):
        from neighbourhood import kit_parapet_check as check

        view = {"shift": [30, -2]}
        part = {
            "center": 600,
            "base": -280,
            "rise": 20,
            "shape": "step",
            "spring": 0,
            "span": 300,
        }
        self.assertEqual(
            check.errors(view, part, -280, [[390, 154], [265, 164]]), [10, 0]
        )
        self.assertIsNone(check.errors(view, part, -280, []))
        self.assertIsNone(check.errors({"shift": None}, part, -280, [[390, 154]]))
        with self.assertRaises(ValueError):
            check.errors(view, part, -280, [[390, 355]])

    def test_registered_comparisons(self):
        import os

        if not os.environ.get("REPLAY_CROPS"):
            self.skipTest("Local municipal imagery required")
        from neighbourhood import kit_parapet_check as check

        cards = check.cards()
        self.assertEqual([len(c["views"]) for c in cards], [3, 3, 2])
        for card in cards[:2]:
            self.assertLess(card["error"][1], card["error"][0])
        self.assertIsNone(cards[-1]["error"])
        for card in cards[:2]:
            self.assertNotEqual(card["draftError"], card["error"][0])
            self.assertEqual(card["grades"][0], f"{card['error'][0]:.1f} px")
            self.assertGreater(card["draftError"], card["error"][1])
