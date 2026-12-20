import unittest

import numpy as np

from neighbourhood import block_assembly as base
from neighbourhood import block_landings as landing


class SharedLanding(unittest.TestCase):
    def test_two_door_cluster_ignores_window_outside_and_other_storey(self):
        door = {"x": 0.39, "w": 0.1, "h": 0.22, "y": 0.34, "kind": "door", "support": 3}
        adjacent = dict(door, x=0.53)
        openings = [door, adjacent, dict(door, x=0.8), dict(door, y=0.02)]
        self.assertEqual(
            landing.members(openings, [4.0, 4.2, 3.0, 1.4], 8, 10), [door, adjacent]
        )

    def test_insufficient_views_do_not_authorize_a_door(self):
        window = {
            "x": 0.4,
            "w": 0.1,
            "h": 0.17,
            "y": 0.33,
            "kind": "window",
            "support": 1,
        }
        self.assertFalse(landing.members([window], [4.0, 4.2, 3.0, 1.4], 8, 10))

    def test_slab_and_posts_select_one_continuous_span(self):
        import cv2 as cv

        wall = {"width": 8.0, "height": 8.0}
        views = {}
        for cx in (1, 4, 7):
            im = np.zeros((480, 480), np.uint8)

            def pt(x, y, camera=cx):
                return round(60 * (12 * x - camera * 1.5) / 10.5), round(
                    60 * (8 - (12 * y - 3) / 10.5)
                )

            for y in [4, 3.8, 5]:
                cv.line(im, pt(2, y), pt(6, y), 200, 3)
            for x in [2, 6]:
                cv.line(im, pt(x, 1), pt(x, 5), 200, 3)
            views[cx] = ((cx, 2, 12), base.field(im, np.ones_like(im)), [])
        decks, scores = landing.platforms(wall, views)
        self.assertTrue(len(decks))
        self.assertTrue(np.allclose(decks[0], [4, 4, 4, 1.5], atol=0.3), decks[0])
        self.assertEqual(scores.shape, (len(decks), 3))

    def test_low_repeated_jamb_edges_required_to_promote_window(self):
        self.assertTrue(landing.continues([0.4, 0.4, 0.1], 0.25, 1.0))
        self.assertFalse(landing.continues([0.1, 0.4, 0.1], 0.25, 1.0))
        self.assertFalse(landing.continues([0.6, 0.6, 0.6], 1.4, 1.0))
        self.assertFalse(landing.continues([0.6, 0.6, 0.6], 0.2, 0.42))

    def test_duplicated_bay_cannot_create_overlapping_doorways(self):
        a = {"x": 0.3, "w": 0.123, "kind": "window", "support": 3}
        b = dict(a, x=0.41)
        c = dict(a, x=0.415)
        pair = landing.separate([a, b], 8.0)
        self.assertEqual(len(pair), 2)
        self.assertGreaterEqual(pair[1]["x"] - pair[0]["x"] - pair[0]["w"], 0.005)
        self.assertIsNone(landing.separate([b, c], 8.0))
        self.assertEqual(a["w"], 0.123)

    def test_projection_requires_a_supported_stair_not_just_a_deck(self):
        self.assertFalse(landing.decide([]))
        o = {
            "rank": 0.31,
            "flight": [1],
            "slab": [0.5, 0.4],
            "scores": [0.1, 0.03],
            "control": [0.01, 0.02],
        }
        self.assertFalse(landing.decide([o]))
        good = dict(o, scores=[0.32, 0.25])
        self.assertTrue(landing.decide([good]))
        self.assertFalse(landing.decide([good, dict(good, rank=0.30, flight=[-1])]))

    def test_jamb_is_visible_above_the_rail_and_runs_to_the_threshold(self):
        self.assertFalse(landing.continues([0.35, 0.32, 0.45], 0.3, 1.0, 0.21))
        self.assertFalse(landing.continues([0.21, 0.22, 0.1], 0.82, 1.0, 0.50))
        self.assertTrue(landing.continues([0.3, 0.32, 0.38], 0.28, 0.8, 0.49))

    def test_narrow_landing_can_reach_a_cropped_party_wall_but_stays_inside(self):
        a = {"x": 0.02, "y": 0.45, "w": 0.14, "h": 0.16, "kind": "window", "support": 4}
        b = dict(a, x=0.22)
        c = dict(a, x=0.42)
        self.assertEqual(
            landing.members([a, b, c], [1.49, 4.2, 2.90, 1.4], 5, 11), [a, b, c]
        )

    def test_connected_pair_keeps_the_window_and_uses_a_single_slab(self):
        a = {"kind": "window", "x": 0.40, "w": 0.1, "y": 0.32, "h": 0.18, "support": 4}
        b = dict(a, x=0.54)
        c = dict(a, x=0.74)
        row = {
            "openings": [
                a,
                b,
                c,
                {"kind": "balcony", "x": 0.37, "w": 0.33, "y": 0.5, "h": 0.1},
            ]
        }
        fit = {
            "doors": [a, b],
            "deck": [4.0, 4.2, 3.0, 1.4],
            "kind": "curve",
            "flight": [-1, 2.5, 4.2, 1, 0.78, 0.46, 0.7, 4.1],
        }
        for attach in [True, False]:
            result = landing.connect(row, fit, {"width": 8, "height": 10}, attach)
            self.assertEqual("flight" in result, attach)
            self.assertEqual(sum(p["kind"] == "balcony" for p in result["openings"]), 1)
            self.assertIn(c, result["openings"])
            doors = [p for p in result["openings"] if p["kind"] == "door"]
            self.assertEqual(len(doors), 2)
            for p in doors:
                self.assertAlmostEqual(1 - p["y"] - p["h"], 0.42)
            self.assertEqual(a["kind"], "window")

    def test_edges_of_one_continuous_slab_are_checked_in_another_view(self):
        deck = [4.0, 4.0, 3.0, 1.4]
        stats = landing.slab_check({"height": 8.0, "width": 8.0}, deck, {})
        self.assertEqual(stats, [])

    def test_small_edge_extension_does_not_move_the_stair_or_cross_wall(self):
        corner = landing.extend(np.array([1.6, 4.35, 2.2, 1.2]), 1, 5.0)
        self.assertAlmostEqual(corner[0] - corner[2] / 2, 0.5)
        self.assertAlmostEqual(corner[0] + corner[2] / 2, 2.9)
        self.assertIsNone(landing.extend(np.array([1.6, 4.35, 2.2, 1.2]), 1, 2.8))

    def test_trace_draws_thresholds_and_platform_at_different_depths(self):
        row = {
            "shared": {
                "doors": [{"x": 0.4, "y": 0.2, "w": 0.12, "h": 0.3}],
                "deck": [4.0, 4.0, 3.0, 1.4],
            }
        }
        lines = landing.outlines(row, (2, 2, 10), {"width": 8.0, "height": 8.0})
        self.assertEqual(len(lines), 2)
        self.assertAlmostEqual(
            lines[1][0][0], (3.2 + landing.rails.PAD) * landing.rails.PPM, places=1
        )
        self.assertNotEqual(lines[0][0][1], lines[1][0][1])


class PairedDoors(unittest.TestCase):
    def setUp(self):
        self.wall = {"width": 8, "height": 8}
        self.pair = [
            {"x": 0.32, "w": 0.11, "y": 0.26, "h": 0.24, "kind": "door"},
            {"x": 0.46, "w": 0.108, "y": 0.23, "h": 0.27, "kind": "door"},
        ]

    def views(self, tops, count=3):
        import cv2 as cv

        result = {}
        for i in range(count):
            im = np.full((800, 800), 70, np.uint8)
            for p, top in zip(self.pair, tops, strict=True):
                x = round(p["x"] * 800)
                cv.rectangle(
                    im,
                    (x, 400 - round(top * 100)),
                    (x + 86, 400),
                    110 if i else 180,
                    -1,
                )
            cv.line(im, (256, 208), (342, 208), 20, 3)
            cv.line(im, (200, 135), (500, 135), 255, 4)
            result[i] = ((i, 2, 10), base.field(im, np.ones_like(im)), [])
        return result

    def test_common_frame_beats_panel_shadow_and_overhead_canopy(self):
        fit = landing.match_pair(self.wall, self.views([2.2, 2.2]), self.pair)
        a, b = fit
        self.assertEqual((a["w"], a["y"], a["h"]), (b["w"], b["y"], b["h"]))
        self.assertAlmostEqual(a["h"] * 8, 2.2, delta=0.05)
        for old, p in zip(self.pair, fit, strict=True):
            self.assertAlmostEqual(old["x"] + old["w"] / 2, p["x"] + p["w"] / 2)
            self.assertAlmostEqual(p["y"] + p["h"], 0.5)
        self.assertEqual(self.pair[0]["h"], 0.24)

    def test_conflicting_frames_and_weak_evidence_keep_dimensions(self):
        for v in [self.views([2.01, 2.29]), self.views([2.2, 2.2], 1), {}]:
            self.assertEqual(landing.match_pair(self.wall, v, self.pair), self.pair)

    def test_unrelated_doors_are_not_twins(self):
        views = self.views([2.2, 2.2])
        a, b = self.pair
        for group in [
            [a],
            [a, b, dict(b, x=0.63)],
            [a, dict(b, w=0.15)],
            [a, dict(b, x=0.7)],
            [a, dict(b, y=0.21)],
        ]:
            self.assertEqual(landing.match_pair(self.wall, views, group), group)
