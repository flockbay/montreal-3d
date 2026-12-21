import unittest

from neighbourhood import kit_district as dk
from neighbourhood import kit_stack


class StackTest(unittest.TestCase):
    def test_independent_repeated_returns(self):
        row = dk.examples()["sh8013"]
        if not (dk.DIST / "sh8013-1.jpg").exists():
            self.skipTest("Municipal working photos required")
        views = dk.working("sh8013", row)
        decks = kit_stack.fit(row["width"], views)
        self.assertEqual(len(decks), 2)
        for deck in decks:
            self.assertAlmostEqual(deck[3], 1.32, delta=0.15)
            self.assertAlmostEqual(deck[1] - deck[0], 225, delta=24)
        self.assertEqual(kit_stack.fit(row["width"], [views[0], views[0]]), [])

    def test_clutter_does_not_create_decks(self):
        for k in ("be7331", "sd7497", "vi1855"):
            if not (dk.DIST / f"{k}-1.jpg").exists():
                self.skipTest("Municipal working photos required")
            r = dk.examples()[k]
            self.assertFalse(kit_stack.fit(r["width"], dk.working(k, r)))

    def test_replace_fragments(self):
        plan = {
            "wall": [200, -250, 1020, 850],
            "openings": [
                ["pair", 210, 5, 348, 121],
                ["pair", 228, 145, 361, 278],
                ["pair", 373, 4, 501, 125],
            ],
        }
        kit_stack.insert_bay(plan, [215, 0, 362, 320])
        self.assertEqual(
            plan["openings"], [["pair", 373, 4, 501, 125], ["stair", 215, 0, 362, 320]]
        )

    def test_centred_opening_reaches_deck_but_adjacent_windows_stay(self):
        plan = {
            "openings": [
                ["sash", 260, 170, 356, 349],
                ["sash", 501, 173, 595, 355],
                ["sash", 710, 178, 820, 337],
            ],
            "decks": [],
        }
        kit_stack.attach(plan, [[430, 650, 410, 1.34, "plain"]])
        self.assertEqual(plan["openings"][1], ["glazed", 501, 173, 595, 410])
        self.assertEqual(plan["openings"][2][0], "sash")
        self.assertEqual(len(plan["decks"]), 1)
        self.assertFalse(plan["posts"])

    def test_no_access_invented_when_post_hides_threshold(self):
        plan = {
            "openings": [["sash", 260, 170, 356, 349], ["sash", 531, 302, 592, 355]],
            "decks": [],
        }
        kit_stack.attach(plan, [[430, 650, 410, 1.34, "plain"]])
        self.assertEqual(plan["openings"][1][0], "sash")
