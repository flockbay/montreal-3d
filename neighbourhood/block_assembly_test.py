import unittest

import numpy as np

from neighbourhood import block_assembly as a


class Assemblies(unittest.TestCase):
    def test_frontage_requires_paired_measured_doors(self):
        refs = a.references()
        self.assertGreater(len(refs), 5)
        self.assertTrue(all(r["views"] and 0.7 < r["span"] < 1.4 for r in refs))
        self.assertEqual(
            a.closest(refs, 8, 7, {v for r in refs for v in r["views"]}), []
        )

    def test_stair_starts_at_deck_ends_at_ground_and_mirrors(self):
        t = np.linspace(0, 1, 51)
        x, y, z = a.path(t, 1, 3.7, 4, 1, 1.4, 1.1, 0.8)
        self.assertAlmostEqual(x[0], 3.7)
        self.assertAlmostEqual(y[0], 4)
        self.assertAlmostEqual(y[-1], 0)
        self.assertTrue((np.diff(z) >= -1e-6).all())
        self.assertGreater(z[-1], 3)
        self.assertTrue(
            np.allclose(x - 3.7, 3.7 - a.path(t, -1, 3.7, 4, 1, 1.4, 1.1, 0.8)[0])
        )

    def test_need_multiple_views_and_consistent_direction(self):
        self.assertFalse(a.accept([0.8], [0.1]))
        self.assertFalse(a.accept([0.8, 0.7], [0.6, 0.9]))
        self.assertFalse(a.accept([0.08, 0.07], [0.02, 0.03]))
        self.assertTrue(a.accept([0.8, 0.7], [0.2, 0.25]))

    def test_deep_lot_and_supported_upper_bay_required(self):
        row = next(
            r
            for r in a.read(a.WORK / "threshold-restricted.json")["observations"]
            if r["address"] == a.PILOT[1]
        )
        self.assertEqual(len(a.bays(row["openings"], 7.84, 7.57, 5.12)), 1)
        self.assertFalse(a.bays(row["openings"], 7.84, 7.57, 0.8))
        self.assertFalse(
            a.bays([{**p, "support": 1} for p in row["openings"]], 7.84, 7.57, 5.12)
        )


class LandingFit(unittest.TestCase):
    def test_both_rails_meet_open_side_of_slab(self):
        for side in [-1, 1]:
            for edge in [-1, 1]:
                x, _y, z = a.path(
                    np.array([0.0, 1.0]), side, 3.6, 4, 1, 1, 0.2, 0.85, 4.2, edge
                )
                self.assertAlmostEqual(x[0], 3.6)
                self.assertAlmostEqual(z[0], 0.85 - edge * 0.5)
                self.assertAlmostEqual(z[-1], 4.2)
                self.assertAlmostEqual(x[-1], 3.6 + side * (1.2 + edge * 0.5))

    def test_camera_with_no_edges_fails(self):
        image = np.zeros((100, 100), np.float32)
        field = a.field(image, np.ones_like(image))
        self.assertEqual(
            a.score(
                field, np.array([[20.0, 50.0, 80.0]]), np.array([[30.0, 50.0, 70.0]])
            ).item(),
            0,
        )

    def test_line_score_prefers_aligned_edge(self):
        image = np.zeros((100, 100), np.float32)
        image[:50] = 195
        field = a.field(image, np.ones_like(image))
        x = np.linspace(10, 90, 45)[None, :]
        self.assertGreater(
            a.score(field, x, x * 0 + 50).item(),
            a.score(field, x, x * 0 + 38).item() + 0.25,
        )


class Direction(unittest.TestCase):
    def test_slanted_edges_must_point_up_toward_the_entry(self):
        import cv2 as cv

        image = np.zeros((400, 400), np.uint8)
        cv.line(image, (20, 300), (145, 165), 255, 3)
        cv.line(image, (270, 145), (270, 315), 255, 3)
        left, right = a.inclines(image, np.ones_like(image), 0.5)
        self.assertGreater(left, 0.2)
        self.assertLess(right, 0.01)
        self.assertEqual(a.inclines(image, np.zeros_like(image), 0.5), [0, 0])


class Decisions(unittest.TestCase):
    def test_unconfirmed_cases_keep_local_geometry_and_never_get_stairs(self):
        row = {"openings": []}
        self.assertEqual(a.apply(row, {"status": "uncertain"}, {}), row)

    def test_projection_rejects_shared_test_photos(self):
        with self.assertRaisesRegex(ValueError, "Shared"):
            a.check_split([{"id": "a"}], [{"id": "a"}])

    def test_wrong_height_cannot_outscore_the_stair(self):
        case = {
            "flight": [-1],
            "inclined": [[0.5, 0.5], [0, 0]],
            "slab": [0.4, 0.4],
            "scores": [0.1, 0.1],
            "control": [0.3, 0.2],
        }
        self.assertFalse(a.supported(case))

    def test_stair_and_balcony_do_not_share_a_barrier(self):
        p = {"kind": "window", "x": 0.4, "w": 0.15, "y": 0.2, "h": 0.15}
        r = a.apply(
            {"openings": [p]},
            {
                "status": "accepted",
                "box": p,
                "deck": [4, 4, 3, 1.5],
                "flight": [-1, 2.5, 4, 1, 1, 0.2, 0.75, 4],
            },
            {"width": 8, "height": 8},
        )
        door, deck = r["openings"]
        self.assertEqual(door["kind"], "door")
        self.assertAlmostEqual(door["y"] + door["h"], deck["y"] + deck["h"])
        self.assertAlmostEqual(deck["x"] * 8, r["flight"][1])
        self.assertEqual(p["kind"], "window")


class Compare(unittest.TestCase):
    def test_fixed_dimensions_never_take_a_drolet_lot(self):
        self.assertEqual(a.fixed()[0]["lot"], None)
        self.assertEqual(a.fixed()[0]["depth"], 1.42)


class Clearance(unittest.TestCase):
    def test_door_must_land_fully_on_deck(self):
        case = {"deck": [4, 4, 2, 1.4], "box": {"x": 0.3, "w": 0.2}}
        self.assertFalse(a.clears(case, 8))
        case["box"] = {"x": 0.4, "w": 0.2}
        self.assertTrue(a.clears(case, 8))

    def test_stair_rise_and_width_stay_finite(self):
        self.assertTrue(a.accept([0.31, 0.37, 0.05, 0.01, 0.42], [0, 0.1, 0, 0, 0.03]))
        self.assertFalse(a.accept([0.4, 0.31, 0.22], [0.38, 0.35, 0.22]))


class GroundAccess(unittest.TestCase):
    def test_low_rail_without_a_door_has_no_separate_landing(self):
        p = {"kind": "window", "x": 0.42, "w": 0.16, "y": 0.2, "h": 0.15}
        stray = {"kind": "balcony", "x": 0.75, "w": 0.2, "y": 0.7, "h": 0.1}
        model = a.apply(
            {"openings": [p, stray]},
            {
                "status": "accepted",
                "box": p,
                "deck": [4, 4, 3, 1.5],
                "flight": [1, 5.5, 4, 1, 1, 0.2, 0.75, 4],
            },
            {"width": 8, "height": 8},
        )
        self.assertNotIn(stray, model["openings"])
