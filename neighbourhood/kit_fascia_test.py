import unittest

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import kit_fascia


def cameras(repeat=True):
    vs = []
    for i, pose in enumerate([[1, 2.4, 15], [11, 2.4, 14]]):
        im = np.full((1360, 1200, 3), 70, np.uint8)
        for h in [122, 432] if repeat else [122]:
            a, b = [arch.project(x, h, 1.87, pose, [0, 0]) for x in (340, 850)]
            cv.rectangle(
                im,
                (round(a[0]), 400 + round(a[1])),
                (round(b[0]), 431 + round(b[1])),
                (216,) * 3,
                -1,
            )
        vs.append(
            {
                "id": str(i),
                "image": im,
                "pose": pose,
                "shift": [0, 0],
                "registered": True,
            }
        )
    return vs


class FasciaTest(unittest.TestCase):
    def test_recovers_visible_band_width_and_depth(self):
        decks = kit_fascia.find(cameras(), 600, [100, 405])
        self.assertEqual(len(decks), 2)
        for (l, r, y, z, _), h in zip(decks, [122, 432], strict=True):
            self.assertAlmostEqual(z, 1.87, delta=0.08)
            self.assertAlmostEqual(l, 340, delta=10)
            self.assertAlmostEqual(r, 850, delta=10)
            self.assertAlmostEqual(y, h, delta=7)

    def test_requires_both_floors(self):
        self.assertFalse(kit_fascia.find(cameras(False), 600, [100, 405]))

    def test_requires_two_views(self):
        views = cameras()
        views[1]["image"][:] = 0
        self.assertFalse(kit_fascia.find(views, 600, [100, 405]))

    def test_study_records_abstentions_and_connects_two_thresholds(self):
        from neighbourhood import kit
        from neighbourhood import kit_fascia_review as study

        rows, base, notes = study.inputs()
        results = study.frozen(rows)
        self.assertEqual(len(results), 10)
        self.assertEqual(sum(bool(d) for d in results.values()), 5)
        for k, decks in results.items():
            if not decks:
                continue
            source = study.layout(k, base, notes)
            before = kit.signature(source)
            plan = study.connect(source, decks, study.annotations()[k])
            self.assertEqual(kit.signature(source), before)
            self.assertEqual(len(plan["openings"]), len(source["openings"]))
            self.assertEqual(len(plan["decks"]), 3)
            self.assertTrue(kit.construct(plan, rows[k]["width"], {})["flight"])
            self.assertEqual(plan["flight"][2][0][1], decks[1][2])
            self.assertEqual(plan["flight"][2][-1][1], plan["wall"][3])
            for opening in plan["openings"]:
                if opening[0] != "sash":
                    self.assertIn(opening[4], {d[2] for d in plan["decks"]})

    def test_depth_errors_use_measured_corners_only_on_the_same_cases(self):
        from neighbourhood import kit_fascia_review as study

        measurements = study.measurements()
        self.assertEqual(len(measurements), 5)
        self.assertAlmostEqual(measurements["front-164"]["marks"], 1.88, delta=0.01)
        self.assertAlmostEqual(measurements["front-164"]["fit"], 1.89, delta=0.01)

    def test_independent_floors_required(self):
        self.assertFalse(kit_fascia.find(cameras(), 600, [100]))

    def test_street_entry_clears_both_doors(self):
        from neighbourhood import kit_fascia_review as study

        rows, base, notes = study.inputs()
        for k, decks in study.frozen(rows).items():
            if k in notes or not decks:
                continue
            plan = study.connect(
                study.layout(k, base, notes), decks, study.annotations()[k]
            )
            x, w, _ = plan["entry"]
            for kind, l, _, r, _ in plan["openings"]:
                if kind == "panel":
                    self.assertLessEqual(x - w / 2, l)
                    self.assertGreaterEqual(x + w / 2, r)
