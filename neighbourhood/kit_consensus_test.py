import unittest

from neighbourhood import kit_consensus as many


class GalleryConsensusTest(unittest.TestCase):
    def test_two_independent_pairs_required(self):
        row = [345, 765, 30, 356, 1.9]
        self.assertFalse(
            many.estimate({("a", "b"): row, ("a", "c"): row, ("a", "d"): row})
        )
        self.assertFalse(
            many.estimate({("a", "b"): row, ("c", "d"): [490, 865, 73, 421, 1.2]})
        )
        rows = {
            ("a", "b"): row,
            ("c", "d"): [351, 769, 32, 354, 1.8],
            ("a", "d"): [500, 870, 84, 396, 2.6],
        }
        self.assertEqual(
            many.estimate(rows),
            [[348, 767, 31, 1.85, "plain"], [348, 767, 355, 1.85, "plain"]],
        )

    def test_sparse_or_divided_support_abstains(self):
        a = [350, 765, 30, 356, 1.9]
        b = [351, 763, 31, 360, 1.45]
        self.assertFalse(
            many.estimate({("a", "b"): a, ("c", "d"): a, ("a", "c"): b, ("b", "d"): b})
        )

    def test_inputs_exclude_all_check_cameras(self):
        used = {
            k: many.supplementary(k, r, {"x", "y"})
            for k, r in [
                (
                    "front-183",
                    {"views": [{"id": "1238664380553020"}, {"id": "428762526591878"}]},
                )
            ]
        }
        self.assertNotIn("1238664380553020", used["front-183"])
        self.assertTrue(used["front-183"])
        self.assertFalse(
            many.supplementary(
                "front-183",
                {"views": [{"id": "1238664380553020"}, {"id": "428762526591878"}]},
                set(used["front-183"]),
            )
        )

    def test_check_marks_inside_registration_bands_are_excluded(self):
        from neighbourhood import kit_register_check as report

        obs = {"id": "x", "corners": [[1, 130], [11, 170], None, [1, 370]]}
        with self.assertRaisesRegex(ValueError, "registration"):
            report.validate_marks(obs)

    def test_consensus_spread_flags_split_endpoints(self):
        from neighbourhood import kit_register_check as report

        _, results = many.replay()
        self.assertFalse(report.stable(results["front-171"]))
        self.assertTrue(report.stable(results["front-183"]))

    def test_annotation_rejects_check_and_unregistered_cameras(self):
        from neighbourhood import kit_register_check as report

        rows, results = many.replay()
        k = "front-171"
        labels = report.dk.read(report.CORNERS)[k]
        for cid in (rows[k]["reserved"], "bad-id"):
            with self.assertRaisesRegex(ValueError, "working"):
                report.marked(
                    rows[k], results[k], labels | {cid: next(iter(labels.values()))}
                )
        decks = report.marked(rows[k], results[k], labels)
        self.assertEqual(len(decks), 2)
        self.assertTrue(all(1.0 < deck[3] < 3.0 for deck in decks))

    def test_entrance_patterns_and_lateral_access(self):
        from neighbourhood import kit_register_check as report

        rows, results = many.replay()
        for key, doors, side in [("front-171", 6, "left"), ("front-183", 4, "right")]:
            plan = report.elevation(key, rows[key]["width"], results[key]["decks"])
            geometry = many.kit.construct(plan, rows[key]["width"], {})
            self.assertEqual(
                sum(p["kind"] == "door" for p in geometry["panels"]), doors
            )
            self.assertEqual(plan["access"], side)
            self.assertEqual(
                plan["flight"][2][0][0], plan["decks"][1][int(side == "right")]
            )

    def test_lower_courses_follow_openings_and_cover_the_head(self):
        from neighbourhood import kit_register_check as report

        plan = {
            "wall": [200, -310, 1100, 820],
            "openings": [
                ["sidelights", 565, 430, 735, 710],
                ["pair", 290, 480, 400, 650],
            ],
        }
        parts = report.courses(plan, 360, 28, "#ccc")
        total = 0
        for x, y, w, h, _, _, _ in parts:
            self.assertGreater(min(w, h), 0)
            self.assertGreaterEqual(y - h / 2, 360)
            self.assertLessEqual(y + h / 2, 820)
            total += w * h
            for _, l, b, r, t in plan["openings"]:
                self.assertTrue(
                    x + w / 2 <= l or x - w / 2 >= r or y + h / 2 <= b or y - h / 2 >= t
                )
        self.assertGreater(total, 0.92 * (900 * 460 - 170 * 280 - 110 * 170))
