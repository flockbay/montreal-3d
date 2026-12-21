import os
import unittest

import cv2 as cv
import numpy as np

from neighbourhood import kit, kit_storefront
from neighbourhood.block_architect import cells


def pair(two=True, upper=True, lower=True):
    result = []
    for i in range(2):
        im = np.full((1360, 1400, 3), 230, np.uint8)

        def rect(x, y, r, b, color, im=im):
            cv.rectangle(im, (x, y), (r, b), color, -1)

        rect(200, 300, 1200, 1250, (60, 85, 140))
        rect(200, 782, 1200, 1250, (158, 166, 172))

        def glass(x, t, pitch, n, b, transom=None):
            for j in range(n):
                u = x + pitch * j
                rect(u, t, u + pitch - 1, b, (25,) * 3)
                rect(u + 4, t + 6, u + pitch - 5, b - 6, (110, 115, 107))
                if transom:
                    rect(u, t + transom - 4, u + pitch - 1, t + transom + 4, (30,) * 3)

        if upper:
            for x in [322, 818]:
                glass(x, 460, 78, 3, 648)
        if lower:
            if two:
                for x in [276, 768]:
                    glass(x, 842, 118, 3, 1190, 66)
            else:
                glass(256, 842, 81, 2, 1212, 68)
                glass(418, 842, 123, 3, 1160, 68)
                glass(972, 842, 82, 2, 1160, 68)
        dx, dy = (23, -11) if i else (0, 0)
        im = cv.warpAffine(im, np.float32([[1, 0, dx], [0, 1, dy]]), (1400, 1360))
        if i:
            rect(595, 40, 639, 1280, (27,) * 3)
        result.append(
            {
                "image": im,
                "id": str(i),
                "shift": [dx, dy],
                "pose": [i * 12, 2.4, 15],
                "registered": True,
            }
        )
    return result


class StorefrontTest(unittest.TestCase):
    def test_paired_display_windows_are_two_openings_not_six(self):
        p = kit_storefront.draw(10, pair(), 2, 9.3)
        self.assertEqual([o[0] for o in p["openings"]], ["wide"] * 4)
        for o, box in zip(
            p["openings"],
            [
                [322, 60, 556, 248],
                [818, 60, 1052, 248],
                [276, 442, 630, 790],
                [768, 442, 1122, 790],
            ],
            strict=True,
        ):
            np.testing.assert_allclose(o[1:], box, atol=19)
        self.assertTrue(list(cells(p)))
        self.assertEqual(len(kit.construct(p, 10, {})["panels"]), 4)

    def test_single_display_between_two_glazed_entrances(self):
        p = kit_storefront.draw(10, pair(False), 2, 9.3)
        self.assertEqual(
            [o[0] for o in p["openings"]], ["wide", "wide", "side", "wide", "side"]
        )
        self.assertTrue(list(cells(p)))
        self.assertAlmostEqual(p["openings"][3][1], 418, delta=19)
        self.assertAlmostEqual(p["openings"][3][4], 760, delta=19)
        self.assertTrue(p["details"])

    def test_withholds_unsupported_grids(self):
        views = pair()
        views[1]["image"][:] = 90
        for v in [views, pair(upper=False), pair(lower=False), [views[0], views[0]]]:
            self.assertIsNone(kit_storefront.draw(10, v, 2, 9.3))
        self.assertIsNone(kit_storefront.draw(10, pair(), 3, 9.3))

    def test_flat_roof_above_shop_blocks_a_stronger_neighbour_edge(self):
        views = pair()
        for v in views:
            dx, dy = v["shift"]
            cv.line(
                v["image"], (114 + dx, 412 + dy), (114 + dx, 1175 + dy), (0,) * 3, 10
            )
        p = kit_storefront.draw(10, views, 2, 9.3)
        self.assertAlmostEqual(p["wall"][0], 200, delta=10)

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "Requires local municipal crops")
    def test_street_cohort_rejects_other_two_storey_fronts(self):
        from neighbourhood.kit_duplex_trial import cohort, dk

        rows, _ = cohort()
        found = {}
        for k, r in rows.items():
            p = kit_storefront.draw(r["width"], dk.working(k, r), 2, r["height"])
            if p:
                found[k] = p
        self.assertEqual(set(found), {"front-142", "front-144"})
        for plan in found.values():
            self.assertTrue(list(cells(plan)))
        self.assertGreater(found["front-142"]["wall"][0], 184)
        self.assertEqual(sum(o[0] == "side" for o in found["front-142"]["openings"]), 2)
        self.assertEqual(found["front-144"]["openings"][0][0], "sash")
        self.assertGreater(found["front-144"]["openings"][-1][-1], 792)

    def test_frozen_seven_drawings_include_five_abstentions(self):
        from neighbourhood import kit_storefront_trial

        rows, _, fits = kit_storefront_trial.replay()
        self.assertEqual(len(rows), 7)
        self.assertEqual(sum(r["plan"] is not None for r in fits.values()), 2)
        self.assertEqual(sum(bool(r["reason"]) for r in fits.values()), 5)
        for r in fits.values():
            self.assertEqual(r["geometry"][0] == r["geometry"][1], r["plan"] is None)

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "Requires local photographs")
    def test_score_all_frozen_storefronts_with_visible_bay_and_window_counts(self):
        from neighbourhood import kit_storefront_check

        cards = kit_storefront_check.cards()
        self.assertEqual(len(cards), 2)
        self.assertEqual(len({c["views"][0]["id"] for c in cards}), 2)
        for c in cards:
            self.assertEqual(sum(c["counts"][1][:2]), 5)
            self.assertNotIn(c["views"][0]["id"], [v["id"] for v in c["views"][1:]])
        self.assertEqual(sum(cards[1]["individual"][1][:2]), 9)
        self.assertEqual(len(cards[0]["corners"]), 2)
