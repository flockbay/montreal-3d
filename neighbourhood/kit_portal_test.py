import unittest

import cv2 as cv

from neighbourhood import kit_portal
from neighbourhood.kit_rhythm_test import rows


def separate(spread=300, spacing=134, count=3):
    views = rows(count=count)
    for i, v in enumerate(views):
        mid = 600 + 20 * i
        for y in [310, 602, 894]:
            for sign in [-1, 1]:
                x = mid + sign * 249
                cv.rectangle(v["image"], (x - 52, y), (x + 52, y + 174), (110,) * 3, -1)
                x = mid + sign * spread
                cv.rectangle(v["image"], (x - 50, y), (x + 50, y + 174), (28,) * 3, -1)
        cv.rectangle(v["image"], (mid - 80, 894), (mid + 80, 1110), (110,) * 3, -1)
        for side in [-1, 1]:
            x = mid + side * (spacing // 2)
            cv.rectangle(v["image"], (x - 45, 894), (x + 45, 1109), (24,) * 3, -1)
    return views


class PortalTest(unittest.TestCase):
    def test_two_street_doors_and_independent_outer_windows(self):
        plan = kit_portal.fit(8, separate(), 10.6)
        self.assertIsNotNone(plan)
        bottom = [o for o in plan["openings"] if o[2] > 400]
        self.assertEqual(len(bottom), 4)
        for o, x in zip(bottom, [300, 533, 667, 900], strict=True):
            self.assertAlmostEqual((o[1] + o[3]) / 2, x, delta=15)
        self.assertEqual(bottom[1][3] - bottom[1][1], bottom[2][3] - bottom[2][1])

    def test_no_false_ground_pair_or_triple(self):
        for views in (rows(), separate(count=4), separate(count=2)):
            self.assertIsNone(kit_portal.fit(8, views, 10.6))

    def test_no_phantom_windows(self):
        views = separate()
        for i, v in enumerate(views):
            cv.rectangle(
                v["image"], (245 + i * 20, 290), (355 + i * 20, 490), (110,) * 3, -1
            )
        self.assertIsNone(kit_portal.fit(8, views, 10.6))

    def test_abstain_on_invalid_crops(self):
        views = separate()
        for v in views:
            v["image"] = v["image"][360:]
        self.assertIsNone(kit_portal.fit(8, views, 10.6))

    def test_projection_does_not_overlap_lower_openings(self):
        plan = kit_portal.fit(8, separate(), 10.6)
        for a, b, c, d in [r[1:] for r in plan["openings"]]:
            for _, l, t, r, g in plan["openings"]:
                if t > b:
                    self.assertLess(d, t)
                if t == b and l > a:
                    self.assertLess(c, l)


class PortalTrialTest(unittest.TestCase):
    def test_trials_hold_back_all_reserved_cameras(self):
        from neighbourhood import kit_portal_review as review

        rows, _, notes = review.inputs()
        exposed = {rows[k]["reserved"] for k in notes}
        self.assertEqual(
            review.unseen(rows, notes),
            {k for k, r in rows.items() if r["reserved"] not in exposed},
        )
        self.assertFalse(review.unseen(rows, notes) & set(notes))
        self.assertTrue(review.unseen(rows, notes))

    def test_saved_layout_still_produces_identical_geometry(self):
        from neighbourhood import kit_portal_review as review

        rows, _, _ = review.inputs()
        models = review.replay(rows)
        self.assertGreater(len(models), 0)
        for model in models.values():
            self.assertEqual(len(model["panels"]), 13)

    def test_reserved_photo_overlap_counts_by_kind(self):
        from neighbourhood import kit_portal_review as review

        before, after = review.compare()
        self.assertEqual([before[k]["correct"] for k in ("door", "window")], [1, 5])
        self.assertEqual([after[k]["correct"] for k in ("door", "window")], [7, 6])

    def test_door_and_window_count(self):
        from neighbourhood import kit_crosscheck

        self.assertEqual(
            kit_crosscheck.stats({"panels": [{"kind": "door"}, {"kind": "window"}]}),
            "1 door · 1 window",
        )
