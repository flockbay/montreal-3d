import unittest
from copy import deepcopy

from neighbourhood import block_architect as arch
from neighbourhood import block_visual_grades as review


class ReviewTest(unittest.TestCase):
    def test_hidden_parts_are_not_errors(self):
        self.assertEqual(
            review.tally(["close", "partial", "miss", "hidden"]), "1 of 3 close"
        )
        with self.assertRaises(ValueError):
            review.tally(["guess"])

    def test_stair_observations(self):
        plan = review.records()["7397"]["changes"]
        a, b = plan["marks"]["views"]
        pts = review.triangulate(a, b, plan["marks"]["pairs"])
        self.assertEqual(len(pts), 6)
        self.assertAlmostEqual(pts[-1][2], 274, delta=2)
        for x, y, z in pts:
            self.assertGreater(z, 0)
        with self.assertRaises(ValueError):
            review.triangulate(a, a, plan["marks"]["pairs"])
        bad = deepcopy(plan["marks"]["pairs"])
        bad[0][3] += 24
        with self.assertRaises(ValueError):
            review.triangulate(a, b, bad)

    def test_drawing_unchanged(self):
        plans = arch.plans()
        for key, record in review.records().items():
            original = deepcopy(plans[key])
            new = review.revise(plans[key], record)
            self.assertEqual(original, plans[key])
            self.assertEqual(len(new["openings"]), len(original["openings"]))
            geometry = arch.construct(new, 7.2)
            self.assertTrue(all(min(part[3:6]) > 0 for part in geometry["boxes"]))
            if key == "7397":
                self.assertTrue(
                    any(
                        len(part) == 8 and part[-1] < -0.2 for part in geometry["boxes"]
                    )
                )
                self.assertEqual(new["flight"][2][0][0], new["decks"][1][0])
                self.assertEqual(new["flight"][2][0][1], new["decks"][1][2])
            if key == "7469":
                legs = [
                    a[0]
                    for a, b, *_ in geometry["rods"]
                    if abs(a[2] - 1.75) < 0.01 and b[1] < 1.2 and a[1] > 3
                ]
                self.assertEqual(len(legs), 2)
                self.assertAlmostEqual(sum(legs) / 2, 5.27)

    def test_grades_cannot_follow_a_changed_model_or_camera(self):
        from pathlib import Path

        dest = Path.home() / "Downloads"
        if not (dest / "Montreal3D-Shape.html").exists():
            self.skipTest("private comparison unavailable")
        row = review.report.comparisons(dest, keys=["7397"])[0]
        key = "7397"
        candidate = arch.construct(
            review.revise(arch.plans()[key], review.records()[key]), row["width"]
        )
        row["models"] = [row["models"][1], candidate]
        digest = review.signature(row)
        row["models"][1]["boxes"][0][0] += 0.13
        self.assertNotEqual(review.signature(row), digest)
        second = review.signature(row)
        row["views"][0]["shift"][0] += 2
        self.assertNotEqual(review.signature(row), second)

    def test_photo_marks_bound_the_turn(self):
        import numpy as np

        rec = review.records()["7397"]
        plan = review.revise(arch.plans()["7397"], rec)
        path = np.array(arch.flight(plan["flight"]))
        centres = path.mean(axis=1) * [100, -100, 100] + [200, 860, 0]
        for p in plan["flight"][2][1:-1]:
            self.assertLess(np.linalg.norm(centres - p, axis=1).min(), 11)
        direction = np.diff(centres[:, [0, 2]], axis=0)
        sides = np.diff(path[:, :, [0, 2]], axis=0)
        self.assertTrue(np.all((sides * direction[:, None, :]).sum(axis=2) > 0))

    def test_glass_has_contrast_with_the_frame(self):
        rec = review.records()["7397"]
        plan = review.revise(arch.plans()["7397"], rec)
        self.assertNotEqual(plan["glass"], plan["trim"])
        self.assertIn("doorGlass", plan)

    def test_recheck_hides_old_verdicts(self):
        rec = review.records()["7469"]
        with self.assertRaises(ValueError):
            review.verdicts(rec, "not reviewed", False)
        grades, features = review.verdicts(rec, "not reviewed", True)
        self.assertEqual(grades[1], "Pending review")
        self.assertTrue(all(len(item) == 3 for item in features))

    def test_planter_is_on_the_balcony_rail(self):
        d = review.records()["7469"]["changes"]
        planter = next(item for item in d["details"] if item[-1] == "#a68470")
        a, b, y, z, _ = d["decks"][0]
        self.assertTrue(a < planter[0] < b)
        self.assertAlmostEqual(planter[4], z * 100, delta=5)
        self.assertAlmostEqual(
            planter[1] + planter[3] / 2, y - d["railHeight"], delta=3
        )

    def test_full_review_keeps_visible_checks_and_obscured_details_separate(self):
        reviews = review.records()
        self.assertEqual(set(arch.plans()), set(reviews))
        for record in reviews.values():
            names = [item[0] for item in record["items"]]
            self.assertEqual(len(names), len(set(names)))
            self.assertEqual(sum(item[1] != "hidden" for item in record["items"]), 8)
            review.verdicts(record, record["signature"], False)
        self.assertEqual(reviews["7415"]["changes"]["entrySide"], "right")
        self.assertTrue(reviews["7443"]["changes"]["unrailedSteps"])

    def test_projected_lip_uses_camera_shift_and_skips_hidden_corner(self):
        camera = {"pose": [3, 2.4, 12], "shift": [12, -6]}
        deck = [400, 700, 420, 2, "plain"]
        errors = review.corner_errors(deck, camera, [None, [752, 384]])
        self.assertEqual(errors, [10])
