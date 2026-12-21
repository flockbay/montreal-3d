import tempfile
import unittest
from pathlib import Path

from neighbourhood import avenue_review as review


class ReviewTest(unittest.TestCase):
    def test_locally_registered_sources(self):
        if not review.CALIBRATION.exists():
            self.skipTest("Private municipal cache required")
        cases = review.references()
        self.assertEqual(len(cases), 53)
        self.assertEqual(sum(c["kind"] == "earlier check" for c in cases.values()), 38)
        for k, c in cases.items():
            self.assertTrue(c["reference"].is_file(), k)
            self.assertNotEqual(c["reference"], c["alternate"])
            if c["alternate"]:
                self.assertTrue(c["alternate"].is_file(), k)
        self.assertEqual(cases["7316"]["kind"], "working only")
        self.assertEqual(cases["7425"]["kind"], "development")

    def test_compare_only_complete_and_frozen_pairs(self):
        with tempfile.TemporaryDirectory() as name:
            folder = Path(name)
            (folder / "7469-A.png").write_bytes(b"A")
            with self.assertRaises(FileNotFoundError):
                review.pair(folder, "7469")
            (folder / "7469-B.png").write_bytes(b"B")
            a = review.pair(folder, "7469")
            (folder / "7469-B.png").write_bytes(b"B2")
            self.assertNotEqual(a, review.pair(folder, "7469"))

    def test_reserve_unused_boyer_cameras(self):
        if not review.VISITS.exists():
            self.skipTest("District coverage inventory required")
        block = review.reserve()
        self.assertEqual(len(block), 33)
        self.assertTrue(all(row["check"] for row in block))
        fit = {v for r in block for v in r["fit"]}
        check = {v for r in block for v in r["check"]}
        self.assertEqual((len(fit), len(check)), (17, 6))
        self.assertFalse(fit & check)

    def test_scoring_requires_one_decision_per_address(self):
        cases = ["7364", "7469"]
        scores = ["7364 hidden Tall hedge", "7469 A Upper door on left"]
        self.assertEqual(review.decisions(scores, cases)["7469"]["choice"], "A")
        for invalid in [
            scores[:1],
            scores * 2,
            ["7364 B", scores[-1]],
            ["7364 better Room", scores[-1]],
        ]:
            with self.assertRaises(ValueError):
                review.decisions(invalid, cases)

    def test_review_scope_cannot_silently_change(self):
        with tempfile.TemporaryDirectory() as name:
            dest = Path(name) / "manifest.json"
            review.freeze(dest, {"a": ["B"]})
            review.freeze(dest, {"a": ["B"]})
            with self.assertRaises(ValueError):
                review.freeze(dest, {"a": ["A"]})
