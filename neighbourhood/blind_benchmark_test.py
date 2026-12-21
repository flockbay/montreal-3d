import unittest
from typing import ClassVar

from neighbourhood import blind_benchmark as benchmark


class Registration(unittest.TestCase):
    def test_pick_by_coverage_excluding_whole_streets_with_prior_views(self):
        def row(street, number, ids):
            return {
                "address": f"{number} {street}",
                "roof": number,
                "candidate_ids": ids,
                "frontal_ids": ids,
            }

        rows = [
            row("rue A", 7300, ["1", "2", "3"]),
            row("rue A", 7301, ["4", "5", "6"]),
            row("rue A", 7500, ["7"]),
            row("rue B", 7300, ["8", "9", "10"]),
            row("rue B", 7400, []),
            row("rue B", 7500, []),
        ]
        street, sample = benchmark.choose(rows, {"7"})
        self.assertEqual(street, "rue B")
        self.assertEqual(sample, rows[3:5])


class Evaluation(unittest.TestCase):
    ref: ClassVar = {
        "wall": [0, 0, 100, 100],
        "openings": [
            ["pair", 10, 10, 30, 30],
            ["dark", 60, 70, 80, 100],
        ],
        "decks": [[0, 80, 50, 1, "access"], [0, 80, 90, 1, "low"]],
        "flight": [14, 100, [[10, 50, 50], [80, 100, 200]]],
    }
    face: ClassVar = {
        "name": "7300 rue Test",
        "id": "abc",
        "roof": 7,
        "views": [{"id": "10"}],
        "reserved": {"id": "11"},
    }

    def test_normalized_assignment_one_to_one_and_same_role(self):
        guess = {
            "wall": [100, -100, 300, 100],
            "openings": [["sash", 120, -80, 160, -40]] * 2
            + [["sash", 220, 40, 260, 100]],
        }
        row = benchmark.compare(self.ref, guess)
        self.assertEqual(row["window"]["matched"], 1)
        self.assertEqual(row["window"]["extra"], 2)
        self.assertEqual(row["door"]["missed"], 1)
        self.assertEqual(row["balcony"]["reference"], 1)
        self.assertEqual(row["flight"]["under"], 1)

    def test_wrong_placement_can_get_exact_counts(self):
        guess = dict(
            self.ref, openings=[["pair", 70, 10, 90, 30], ["light", 60, 70, 80, 100]]
        )
        result = benchmark.compare(self.ref, guess)
        self.assertTrue(result["window"]["exact"])
        self.assertEqual(result["window"]["matched"], 0)
        self.assertEqual(result["door"]["matched"], 1)

    def test_missing_plan_stays_in_denominator(self):
        sample = [self.face]
        references = {("7300 rue Test", 7): self.ref}
        result = benchmark.evaluate(sample, references, {})
        self.assertEqual(result["summary"]["coverage"], 0)
        self.assertEqual(result["summary"]["fronts"], 1)
        self.assertEqual(result["summary"]["door"]["missed"], 1)
        self.assertEqual(result["summary"]["garage"]["exact"], 0)

    def test_refuse_reserved_evidence_and_misjoined_reference(self):
        references = {("7300 rue Test", 7): self.ref}
        with self.assertRaises(ValueError):
            benchmark.evaluate(
                [self.face], references, {"abc": {"evidence": ["11"], "plan": self.ref}}
            )
        with self.assertRaises(ValueError):
            benchmark.evaluate([self.face], {("7300 rue Test", 8): self.ref}, {})

    def test_camera_registration_excludes_other_facades_and_prior_studies(self):
        second = dict(
            self.face,
            id="b",
            name="7444 rue Test",
            views=[{"id": "11"}],
            reserved={"id": "13"},
        )
        with self.assertRaises(ValueError):
            benchmark.cameras([self.face, second], set())
        with self.assertRaises(ValueError):
            benchmark.cameras([self.face], {"11"})
        self.assertEqual(benchmark.cameras([self.face], set())["abc"]["reserved"], "11")

    def test_selection_must_come_from_supplied_raw_plans(self):
        raw = {"abc": {"plan": self.ref, "alternatives": [{"openings": []}]}}
        selected = {"abc": {"choice": 1, "plan": self.ref}}
        with self.assertRaises(ValueError):
            benchmark.verify_choices(raw, selected)
        selected["abc"]["choice"] = 0
        benchmark.verify_choices(raw, selected)

    def test_nonempty_plan_requires_working_evidence(self):
        with self.assertRaises(ValueError):
            benchmark.evaluate(
                [self.face],
                {("7300 rue Test", 7): self.ref},
                {"abc": {"plan": self.ref}},
            )
