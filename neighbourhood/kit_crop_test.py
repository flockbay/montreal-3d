import os
import unittest

from neighbourhood import kit_crop as crop
from neighbourhood.kit_posts_test import balconies


class EdgeTest(unittest.TestCase):
    def setUp(self):
        self.decks = [[460, 800, h, 1.94, "plain"] for h in (71, 395)]

    def test_crop_margin_covers_both_levels_in_both_cameras(self):
        views = balconies()
        self.assertEqual(crop.at_risk(self.decks, views), set())
        views[0]["shift"][0] -= 500
        self.assertEqual(crop.at_risk(self.decks, views), {0})
        views[1]["shift"][0] += 400
        self.assertEqual(crop.at_risk(self.decks, views), {0, 1})

    def test_extend_only_supported_side(self):
        refined = crop.extend(self.decks, balconies(), {0})
        self.assertAlmostEqual(refined[0][0], 400, delta=10)
        self.assertEqual(refined[0][0], refined[1][0])
        self.assertEqual(refined[0][1:], self.decks[0][1:])
        self.assertEqual(self.decks[0][0], 460)
        self.assertEqual(crop.extend(self.decks, balconies(), {1}), self.decks)
        self.assertFalse(crop.extend(self.decks, balconies(missing=True), {0}))

    def test_invalid_or_disagreeing_views_are_withheld(self):
        self.assertFalse(crop.extend(self.decks, balconies()[:1], {0}))
        views = balconies()
        views[1]["image"][:] = 0
        self.assertFalse(crop.extend(self.decks, views, {0}))

    @unittest.skipUnless(
        os.environ.get("REPLAY_CROPS"), "Private municipal photos required"
    )
    def test_recover_span_from_panoramas(self):
        from neighbourhood import kit_gallery_trial

        rows, results = kit_gallery_trial.replay()
        k = "front-187"
        decks = results[k]["posts"]
        views = crop.expand(rows[k])
        revised = crop.extend(decks, views, {0})
        self.assertAlmostEqual(revised[0][0], 325, delta=10)
        self.assertEqual(revised[0][1:], decks[0][1:])

    def test_frozen_batch_retains_the_misses(self):
        rows, results = crop.replay()
        self.assertEqual(len(rows), 55)
        self.assertEqual(sum(bool(r["original"]) for r in results.values()), 12)
        risks = {k: r for k, r in results.items() if r["risk"]}
        self.assertEqual(len(risks), 4)
        self.assertEqual(
            [k for k, r in risks.items() if not r["revised"]],
            ["front-171", "front-183"],
        )

    @unittest.skipUnless(
        os.environ.get("REPLAY_CROPS"), "Private municipal photos required"
    )
    def test_changed_drawings_preserve_other_openings_and_camera_order(self):
        from neighbourhood import kit_crop_review as review

        cards = review.cards()
        self.assertEqual(len(cards), 3)
        self.assertEqual(
            [c["name"].split("–")[0] for c in cards], ["7483", "7477", "7450"]
        )
        for c in cards:
            self.assertEqual(len(c["views"]), 3)
            self.assertEqual(len(c["models"]), 2)
            self.assertEqual(
                sum(p["kind"] == "door" for p in c["models"][1]["panels"]), 6
            )
            self.assertNotEqual(c["models"][0], c["models"][1])

    def test_canopy_and_deck_can_have_separate_colours(self):
        from neighbourhood import kit, kit_gallery_trial

        rows, results = kit_gallery_trial.replay()
        key = "front-185"
        plan = results[key]["plan"] | {"canopyColor": "#267744", "fascia": "#decdaa"}
        model = kit.construct(plan, rows[key]["width"], {})
        slabs = [
            b for b in model["boxes"] if b[5] > 1.90 and b[3] > 3.7 and b[4] == 0.18
        ]
        self.assertEqual(
            [b[6] for b in slabs], ["#decdaa", "#decdaa", plan["base"], "#267744"]
        )
