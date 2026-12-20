"""Door sills and landing edges measured on two or more municipal views."""

import unittest

import numpy as np

from neighbourhood import block_thresholds as t


class Thresholds(unittest.TestCase):
    def setUp(self):
        self.wall = {
            "height": 8,
            "width": 8,
            "setback": 3,
            "cameras": {"a": (0, 2, 14), "b": (8, 2, 14), "c": (4, 2, 18)},
        }
        self.door = {"kind": "door", "x": 0.45, "y": 0.25, "w": 0.10, "h": 0.19}

    def test_aligned_edge_requires_distinct_views(self):
        def photo(y):
            gray = np.zeros((400, 400), np.uint8)
            gray[: round(400 * y / 8), 120:280] = 180
            return t.edges(gray, np.ones_like(gray))

        views = {"a": photo(4.12), "b": photo(4.09), "c": photo(3.50)}
        sill = t.measure(self.door, self.wall, views, 0)
        self.assertEqual(sill["support"], 2)
        self.assertAlmostEqual(sill["bottom"], 4.10, delta=0.08)
        self.assertIsNone(t.measure(self.door, self.wall, {"a": views["a"]}, 0))
        self.assertIsNone(
            t.measure(self.door, self.wall, {"a": views["a"], "c": views["c"]}, 0)
        )

    def test_parallax_projects_slab_displaced_from_wall(self):
        gray = np.zeros((400, 400), np.uint8)
        gray[190:] = 100
        edge = t.edges(gray, np.ones_like(gray))
        result = t.measure(self.door, self.wall, {"a": edge, "b": edge}, 1.4)
        self.assertAlmostEqual(result["bottom"], 4.02, delta=0.06)
        invisible = t.edges(gray, np.zeros_like(gray))
        self.assertIsNone(
            t.measure(self.door, self.wall, {"a": invisible, "b": edge}, 1.4)
        )

    def test_growth_keeps_head_and_never_overlaps_openings(self):
        below = {"kind": "window", "x": 0.43, "y": 0.50, "w": 0.20, "h": 0.18}
        self.assertIsNone(t.extend(self.door, 4.10, [below], 8))
        grown = t.extend(self.door, 4.10, [{**below, "kind": "balcony"}], 8)
        self.assertAlmostEqual(grown["h"], 2.1 / 8)
        self.assertEqual(grown["y"], 0.25)
        self.assertIsNone(t.extend(self.door, 3.25, [], 8))
        self.assertIsNone(t.extend(self.door, 8.1, [], 8))

    def test_do_not_model_a_second_platform_on_an_existing_deck(self):
        existing = {"kind": "balcony", "x": 0.4, "y": 0.4, "w": 0.18, "h": 0.1}
        candidate = {"kind": "balcony", "x": 0.5, "y": 0.4, "w": 0.22, "h": 0.11}
        self.assertFalse(t.clear(candidate, [existing], 8))
        self.assertTrue(t.clear({**candidate, "y": 0.7}, [existing], 8))

    def test_adjacent_doors_share_a_deck_with_a_consistent_sill(self):
        first = {**self.door, "h": 0.26}
        other = {**first, "x": 0.58, "h": 0.27}
        deck = t.platform([first, other], self.wall)
        self.assertLess(deck["x"], 0.45)
        self.assertGreater(deck["x"] + deck["w"], 0.68)
        self.assertAlmostEqual(deck["y"] + deck["h"], 0.515)
        self.assertIsNone(t.platform([first], {**self.wall, "setback": 0.3}))

    def test_slab_requires_railing_votes_and_visibility(self):
        deck = t.platform([{**self.door, "h": 0.26}], self.wall)
        visible = np.ones((128, 128), "f")
        self.assertTrue(
            t.rail_support(deck, self.wall, {"a": visible, "b": visible}, 1)
        )
        self.assertFalse(
            t.rail_support(deck, self.wall, {"a": visible, "b": visible * 0}, 1)
        )

    def test_deck_support_preserves_adjacent_opening_shapes(self):
        second = {**self.door, "x": 0.62}
        scene = [self.door, second]
        fixed = t.adjust(scene, self.wall, {}, {}, "prior")
        self.assertEqual(len(fixed), 2)
        self.assertAlmostEqual(fixed[0]["h"] * 8, 2.15)
        self.assertEqual(t.adjust(scene, self.wall, {}, {}, "depth"), scene)
        self.assertEqual(scene[0]["h"], 0.19)

    def test_threshold_errors_keep_one_to_one_matches_fixed(self):
        from neighbourhood.block_landmarks import WORK, read

        source = read(WORK / "entrance-panels.json")
        result = t.errors(source, source)
        self.assertGreater(len(result), 30)
        self.assertTrue(all(p["before"] == p["after"] for p in result))

    def test_repeated_rail_top_and_deck_allow_a_shared_platform(self):
        deck = t.platform([{**self.door, "h": 0.26}], self.wall)
        lower = round(400 * (deck["y"] + deck["h"]))
        image = np.zeros((400, 400), "f")
        image[lower - 1 : lower + 2, 140:260] = 0.6
        self.assertFalse(t.paired_lines(deck, self.wall, {"a": image, "b": image}))
        image[lower - 51 : lower - 48, 140:260] = 0.6
        self.assertTrue(t.paired_lines(deck, self.wall, {"a": image, "b": image}))
        self.assertFalse(t.paired_lines(deck, self.wall, {"a": image}))

    def test_adjacent_landings_merge_when_doors_and_slabs_agree(self):
        first = {**self.door, "h": 0.26}
        second = {**first, "x": 0.59, "h": 0.27}
        left = {"kind": "balcony", "x": 0.31, "y": 0.39, "w": 0.25, "h": 0.12}
        right = {**left, "x": 0.57, "w": 0.19}
        result = t.connect([first, second, left, right], self.wall, {}, {})
        doors = [p for p in result if p["kind"] == "door"]
        rails = [p for p in result if p["kind"] == "balcony"]
        self.assertEqual(len(rails), 1)
        self.assertEqual(len(doors), 2)
        self.assertAlmostEqual(rails[0]["x"], 0.31)
        self.assertAlmostEqual(rails[0]["x"] + rails[0]["w"], 0.76)
        for door in doors:
            self.assertAlmostEqual(door["y"] + door["h"], rails[0]["y"] + rails[0]["h"])

    def test_upper_candidate_without_access_stays_a_window_in_strict_mode(self):
        original = [{**self.door, "kind": "window"}]
        proposed = [{**self.door, "h": 0.26}]
        self.assertEqual(t.restrict(original, proposed, self.wall), original)
        deck = t.platform(proposed, self.wall)
        self.assertEqual(
            t.restrict(original, proposed + [deck], self.wall), proposed + [deck]
        )
