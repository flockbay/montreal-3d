import json
import unittest
from pathlib import Path

from neighbourhood import block_quality as quality


class PhotoEvidence(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.crops = json.loads(Path("runs/blocks-older/crops.json").read_bytes())

    def test_measures_real_source_without_reusing_same_camera(self):
        first = max(self.crops, key=lambda x: x["building"])
        observed = quality.measure(first)
        self.assertGreater(observed["wall"], 0.85)
        self.assertTrue(0 <= observed["clarity"] <= 1)
        self.assertEqual(observed["id"], first["id"])
        with self.assertRaises(ValueError):
            quality.rank([observed, observed])

    def test_no_view_is_explicitly_missing(self):
        missing = quality.rank([])
        self.assertEqual(missing["score"], 0)
        self.assertIsNone(missing["best"])
        self.assertEqual(missing["issue"], "missing")

    def test_audit_disallows_reuse_of_cameras_across_addresses(self):
        first, second = list(dict.fromkeys(c["address"] for c in self.crops))[:2]
        x, y = [
            quality.measure(next(c for c in self.crops if c["address"] == a))
            for a in [first, second]
        ]
        record = json.loads(
            Path("runs/blocks-newer/feature-comparison.json").read_bytes()
        )
        self.assertTrue(record["details"])
        record["details"][-1]["test"].append(x["id"])
        with self.assertRaises(ValueError):
            quality.evaluate(
                {first: quality.rank([x]), second: quality.rank([y])}, record
            )

    def test_two_single_view_methods_select_from_the_same_wall(self):
        d = Path("runs/blocks-older")
        ranks = json.loads((d / "quality.json").read_bytes())
        baseline, selected = quality.singles(self.crops, ranks)
        self.assertEqual(
            [r["address"] for r in baseline], [r["address"] for r in selected]
        )
        self.assertEqual(len(selected), 123)
        self.assertGreater(
            sum(x["id"] != y["id"] for x, y in zip(baseline, selected, strict=True)), 0
        )
        for row in selected:
            self.assertEqual(row["id"], ranks[row["address"]]["best"]["id"])

    def test_extra_views_can_resolve_a_flag_but_cannot_weaken_a_good_view(self):
        names = ["dense", "check", "audit"]
        sets = [
            json.loads(Path(f"runs/blocks-{name}/quality.json").read_bytes())
            for name in names
        ]
        targets = json.loads(Path("runs/blocks-dense/targets.json").read_bytes())
        plan = quality.recapture(targets, *sets)
        self.assertEqual(len(plan["persistent"]), 19)
        self.assertEqual(len(plan["alternate"]), 8)
        self.assertEqual(
            len(plan["persistent"]) + len(plan["alternate"]),
            sum(r["issue"] != "clear" for r in sets[0].values()),
        )
        assigned = [a for span in plan["segments"] for a in span["addresses"]]
        self.assertEqual(sorted(assigned), sorted(plan["persistent"]))
        for segment in plan["segments"]:
            self.assertTrue(
                all(a.endswith(segment["street"]) for a in segment["addresses"])
            )
            self.assertGreater(segment["metres"], 0)

    def test_single_visibility_is_paired_only_where_both_estimators_have_a_score(self):
        reports = json.loads(Path("runs/blocks-audit/single-quality.json").read_bytes())
        score = quality.paired(*reports)
        self.assertEqual(
            (score["paired"], score["wins"], score["losses"]), (133, 34, 27)
        )
        reports[1][0]["test"] = ["different-camera"]
        with self.assertRaises(ValueError):
            quality.paired(*reports)
