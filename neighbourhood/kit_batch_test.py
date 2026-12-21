import os
import unittest

from neighbourhood import kit_batch as batch


class Batch(unittest.TestCase):
    def test_single_address_keeps_joined_wall(self):
        a = {"name": "North", "width": 6}
        b = {"name": "North", "width": 11}
        self.assertEqual(
            batch.longest(
                {"fragment": a, "whole": b, "other": {"name": "South", "width": 5}}
            ),
            ["whole", "other"],
        )
        self.assertEqual(batch.longest({"whole": b, "fragment": a}), ["whole"])

    def test_repeated_windows_cannot_remove_supported_entrance(self):
        initial = {"openings": [["panel", 258, 600, 358, 818]]}
        windows = {"openings": [["sash", 294, 562, 387, 714]]}
        self.assertFalse(batch.prefer_grid(initial, windows))
        self.assertTrue(batch.prefer_grid(None, windows))
        self.assertTrue(batch.prefer_grid(windows, initial))

    def test_flag_upper_door_even_when_deck_at_wrong_level_or_position(self):
        door = ["panel", 320, 124, 425, 321]
        p = {
            "wall": [200, -140, 900, 860],
            "openings": [door],
            "decks": [[405, 803, 321, 1.38, "plain"], [220, 805, 634, 1.4, "plain"]],
        }
        self.assertIn("unsupported upper door", batch.flags(p))
        p["decks"][0][0] = 310
        self.assertNotIn("unsupported upper door", batch.flags(p))
        self.assertIn("no street door", batch.flags(p))
        self.assertEqual(batch.flags(None), ["no drawing"])

    def test_supplementary_view_cannot_be_any_check(self):
        rows = {"a": {"reserved": "r"}, "b": {"reserved": "s"}}
        with self.assertRaises(ValueError):
            batch.exclude_checks(rows, {"a": ["1", "2", "s"], "b": ["3", "4"]})

    @unittest.skipUnless(os.environ.get("REPLAY_CROPS"), "needs local cameras")
    def test_replay_signed_models(self):
        rows, drawings = batch.replay()
        self.assertEqual(len(rows), len({r["name"] for r in rows.values()}))
        self.assertEqual(set(rows), set(drawings))
        self.assertEqual(len(rows), 46)
        self.assertEqual(drawings["front-159"]["family"], "flank")
        self.assertEqual(drawings["front-010"]["family"], "ribbon")
        self.assertEqual(drawings["front-008"]["plan"]["decks"][0][3], 1.49)
        self.assertEqual(len(drawings["front-144"]["plan"]["openings"]), 9)
        self.assertTrue(drawings["front-149"]["plan"]["flight"])
        self.assertIn("no street door", batch.flags(drawings["front-144"]["plan"]))
