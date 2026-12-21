import os
import unittest

from neighbourhood import block_architect as arch
from neighbourhood import kit_columns
from neighbourhood.kit_fascia_test import cameras

DECKS = [[315, 885, 415, 1.62, "access"], [315, 885, 702, 1.62, "low"]]


def pair(width=24):
    views = cameras()
    for v in views:
        v["image"][:] = 56
        for x in (350, 850):
            corners = [
                arch.project(x + d, 415, z, v["pose"], v["shift"])[0]
                for d in (-width / 2, width / 2)
                for z in (1.30 - width / 200, 1.30 + width / 200)
            ]
            v["image"][840:1120, round(min(corners)) : round(max(corners))] = 182
    return views


class ColumnsTest(unittest.TestCase):
    def test_common_section_inset_and_setback(self):
        for w in [18, 28]:
            result = kit_columns.fit(pair(w), DECKS)
            self.assertAlmostEqual(result["width"], w, delta=3)
            self.assertAlmostEqual(result["inset"], 35, delta=3)
            self.assertAlmostEqual(result["setback"], 32, delta=4)

    def test_reject_iron_posts_or_missing_support(self):
        self.assertIsNone(kit_columns.fit(pair(3), DECKS))
        views = pair()
        views[0]["image"][:, :530] = 56
        self.assertIsNone(kit_columns.fit(views, DECKS))
        self.assertIsNone(kit_columns.fit(pair(), DECKS[:1]))

    def test_assembly_needs_no_iron_posts_or_overlap_at_threshold(self):
        plan = {
            "posts": True,
            "decks": DECKS,
            "entry": [600, 136, 3],
            "trim": "#d8d5ca",
        }
        result = kit_columns.attach(plan, kit_columns.fit(pair(), DECKS))
        self.assertTrue(plan["posts"])
        self.assertFalse(result["posts"])
        self.assertEqual(len(result["details"]), 6)
        self.assertEqual(result["details"][0][6], plan["trim"])
        for x, y, w, h, z, d, _ in result["details"]:
            self.assertLessEqual(y + h / 2, 702)
            self.assertGreaterEqual(y - h / 2, 433)
            self.assertLessEqual(z + d / 2, 162)
            self.assertGreater(abs(x - 600) - w / 2, 68)
        self.assertIsNone(
            kit_columns.attach(
                dict(plan, entry=[421, 156, 3]), kit_columns.fit(pair(), DECKS)
            )
        )

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "Local photographs required")
    def test_solid_supports_in_one_of_two_balcony_pairs(self):
        from neighbourhood import kit_crop, kit_ledge

        rows, base, fits = kit_ledge.replay()
        parts = []
        for k in ["front-008", "front-019"]:
            plan = fits[k] or base[k]["plan"]
            parts.append(kit_columns.fit(kit_crop.expand(rows[k]), plan["decks"]))
        self.assertTrue(parts[0])
        self.assertIsNone(parts[1])

    def test_frozen_parts_preserve_the_scored_balcony_coordinates(self):
        from neighbourhood import kit_ledge

        rows, base, fits = kit_ledge.replay()
        parts = kit_columns.replay(rows, base, fits)
        self.assertEqual([k for k, p in parts.items() if p], ["front-008"])
        for k, part in parts.items():
            if part:
                result = kit_columns.attach(fits[k], part)
                self.assertEqual(result["decks"], fits[k]["decks"])
                self.assertEqual(result["flight"], fits[k]["flight"])
