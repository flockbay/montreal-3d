import unittest

import cv2 as cv
import numpy as np

from neighbourhood import block_railings as rail


class RailingEvidence(unittest.TestCase):
    def test_short_pieces_survive_occlusion_and_keep_their_direction(self):
        im = np.full((400, 400), 40, np.uint8)
        for i in range(10):
            k = 12 * i
            cv.line(im, (40 + k, 240 - k), (49 + k, 231 - k), 90, 2)
        cv.line(im, (240, 50), (240, 350), 245, 5)
        cv.rectangle(im, (80, 0), (109, 399), 120, -1)
        left, right = rail.fragments(im)
        self.assertGreater(left[120:245, 40:165].max(), 0.4)
        self.assertLess(right.mean(), 0.01)
        self.assertEqual(left[:, 220:260].sum(), 0)
        self.assertEqual(left[:, 90:99].sum(), 0)

    def test_projection_includes_the_street_beyond_the_wall(self):
        x, y = rail.screen(
            (6, 2, 10), np.array([0, 3]), np.array([2, 3]), np.array([2, 0])
        )
        self.assertAlmostEqual(x[0], rail.PPM * (rail.PAD - 1.5))
        self.assertAlmostEqual(y[1], rail.PPM * (rail.TOP - 3))

    def test_shapes_stay_on_grade_and_touch_the_landing(self):
        for side in [-1, 1]:
            for kind in ["straight", "curve", "landing"]:
                flight = [side, 4, 3, 1, 0.9, 1.1, 0.72, 3.9]
                edges = rail.mesh(kind, flight)
                self.assertAlmostEqual(edges[0][0][1], 3)
                self.assertAlmostEqual(edges[-1][1][1], 0)
                self.assertTrue(np.allclose(np.array(edges)[0, :, 0], 4))
                self.assertTrue(np.allclose(np.array(edges)[0, :, 2], [0.22, 1.22]))
                self.assertTrue(np.all(np.diff(np.array(edges)[:, 0, 1]) <= 0))
                self.assertAlmostEqual(
                    edges[-1][1][2], 1.22 if kind == "straight" else 3.9
                )
                self.assertEqual(
                    np.sum(np.diff(np.array(edges)[:, 0, 1]) == 0),
                    1 if kind == "landing" else 0,
                )

    def test_no_overshoot_or_clipping_for_any_family(self):
        shapes = rail.choices(np.array([[5.0, 3.3, 2.0, 1.4]]), 11, 5, 1.0)
        self.assertEqual(set(shapes), {"curve", "landing", "straight"})
        for kind, rows in shapes.items():
            for _, *params in rows:
                coords = np.array(rail.mesh(kind, params))
                self.assertTrue((coords >= [0, 0, 0]).all())
                self.assertTrue((coords <= [11, 3.3, 5]).all())

    def test_projected_direction_and_displaced_control(self):
        camera = (5.0, 2.0, 12.0)
        params = [-1, 4, 3.2, 1, 0.0, 3.0, 0.7, 1.2]
        im = np.zeros((365, 900), np.uint8)
        for height in [0.0, 1.0]:
            x, y = rail.screen(
                camera, np.array([4, 1]), np.array([3.2, 0]) + height, 1.2
            )
            cv.line(im, (round(x[0]), round(y[0])), (round(x[1]), round(y[1])), 240, 2)
        views = [(camera, rail.fragments(im))]
        scores = rail.support("straight", np.array([params]), views)
        self.assertGreater(scores[0, 0], 0.25)
        self.assertGreater(
            scores[0, 0],
            rail.support("straight", np.array([params]), views, 0.68)[0, 0] + 0.2,
        )

    def test_existing_upper_door_preferred_to_a_window_on_the_same_landing(self):
        win = {"kind": "window", "x": 0.27, "w": 0.09, "y": 0.4, "support": 3}
        door = {"kind": "door", "x": 0.44, "w": 0.09, "y": 0.42, "support": 2}
        self.assertEqual(rail.anchor(win, [win, door], 8, 10), door)
        for other in [dict(door, support=1), dict(door, y=0.75), dict(door, x=0.91)]:
            self.assertEqual(rail.anchor(win, [win, other], 8, 10), win)

    def test_landing_covers_both_supported_upper_doors(self):
        left = {"kind": "door", "x": 0.35, "w": 0.10, "y": 0.32, "support": 3}
        right = dict(left, x=0.55)
        low = dict(left, y=0.69, h=0.21)
        case = rail.entrance({"box": left}, [right, left, low], 8.0, 10.0)
        self.assertAlmostEqual(case["bounds"][0], 2.8)
        self.assertAlmostEqual(case["bounds"][1], 5.2)
        case.update(
            deck=[4, 4.4, 2.8, 1.4],
            status="accepted",
            flight=[1, 5.4, 4.4, 1, 0.8, 0.4, 0.7, 4],
        )
        row = rail.connect(
            {"openings": [left, right, low]}, case, {"width": 8.0, "height": 10.0}
        )
        for p in row["openings"][:2]:
            self.assertAlmostEqual(1 - p["y"] - p["h"], 0.44)
        self.assertEqual(row["openings"][2], low)

    def test_reject_one_angle_clutter_and_ambiguous_sides(self):
        best = {
            "slab": [0.4, 0.5, 0.3],
            "scores": [0.1, 0.23, 0.24],
            "control": [0.1, 0.1, 0.12],
            "flight": [1],
            "rank": 0.24,
        }
        rival = dict(best, flight=[-1], rank=0.12)
        self.assertTrue(rail.accept([best, rival]))
        self.assertFalse(rail.accept([best, dict(rival, rank=0.23)]))
        self.assertFalse(rail.accept([dict(best, scores=[0.05, 0.05, 0.64])]))
        self.assertFalse(rail.accept([dict(best, slab=[0.02, 0.4, 0.01])]))
        self.assertFalse(rail.accept([dict(best, control=best["scores"])]))

    def test_frozen_baseline_must_match_manifest(self):
        self.assertRaises(ValueError, rail.verified, b"{}", "wrong")
        self.assertEqual(
            rail.verified(
                b"{}",
                "44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a",
            ),
            {},
        )

    def test_different_cameras_required_for_evaluation(self):
        self.assertRaises(
            ValueError, rail.independent, [[{"id": "a"}], [{"id": "b"}], [{"id": "a"}]]
        )

    def test_holdout_score_reports_support_and_vertical_controls(self):
        view = ((4, 2, 12), np.zeros((2, 360, 640), np.float32))
        data = rail.compare("curve", [-1, 3, 4, 1, 0.9, 0.4, 0.7, 4], [view])
        self.assertEqual(data, [{"score": 0.0, "delta": 0.0}])

    def test_pilot_and_whole_block_predictions_agree(self):
        pilot = rail.frozen(rail.OUT / "pilot", "model")
        full = rail.frozen(rail.OUT, "model")
        self.assertEqual(len(full["observations"]), 193)
        self.assertEqual(len(pilot["observations"]), 7)
        for row in pilot["observations"]:
            self.assertIn(row, full["observations"])

    def test_trim_small_window_overlap_without_moving_the_threshold(self):
        door = {"x": 0.48, "w": 0.1, "y": 0.3, "h": 0.25, "kind": "door"}
        window = {"x": 0.31, "w": 0.177, "y": 0.31, "h": 0.19, "kind": "window"}
        adjusted = rail.clearance(window, door, 10.0)
        self.assertLess(adjusted["x"] + adjusted["w"], door["x"])
        self.assertEqual(adjusted["x"], window["x"])
        lower = dict(window, y=0.6)
        self.assertEqual(rail.clearance(lower, door, 10.0), lower)

    def test_no_regressions_on_reviewed_sides_or_absences(self):
        report = rail.base.read(rail.OUT / "evaluation.json")
        for name, label in rail.marks().items():
            if label is not None:
                self.assertEqual(
                    report[name]["side"], None if label == "absent" else label, name
                )

    def test_competing_entrances_must_resolve_door_as_well_as_direction(self):
        best = {
            "rank": 0.32,
            "flight": [-1],
            "box": 1,
            "slab": [0.4, 0.35],
            "scores": [0.24, 0.25],
            "control": [0.13, 0.1],
        }
        self.assertIsNone(rail.choose_bay([best, dict(best, rank=0.31, box=2)]))
        self.assertEqual(rail.choose_bay([best, dict(best, rank=0.31)]), best)
        self.assertEqual(rail.choose_bay([dict(best, rank=0.18, box=2), best]), best)
        self.assertIsNone(rail.choose_bay([]))

    def test_competing_bays_scored_separately_from_development_set(self):
        result = rail.competition_score()
        self.assertEqual(result["buildings"], 8)
        self.assertEqual(
            result["agreed"]
            + result["wrong"]
            + result["deferred"]
            + result["unverified"],
            8,
        )
        self.assertGreater(result["agreed"], 0)
        self.assertEqual(result["wrong"], 0)
