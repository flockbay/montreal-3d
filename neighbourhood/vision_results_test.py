import unittest

from neighbourhood.vision_results import study, verdicts


class Results(unittest.TestCase):
    def test_masked_votes_count_ties_unknowns_and_order(self):
        index = {f"{i:03d}": {"group": "u", "key": str(i), "ai": "R"} for i in range(4)}
        lines = ["000 R openings", "001 L walls", "002 T similar", "003 U dark"]
        result = verdicts(index, lines)["u"]
        self.assertEqual(
            [result[str(i)]["vote"] for i in range(4)],
            ["architect", "baseline", "tie", "unclear"],
        )
        for bad in [lines[:-1], lines + [lines[0]], ["000 Z invalid", *lines[1:]]]:
            with self.assertRaises(ValueError):
                verdicts(index, bad)

    def test_study_includes_all_primary_frontages_and_same_view(self):
        from neighbourhood.blind_review import ROOT, load

        for group, folder in zip(study(), ["a", "c", "u"], strict=True):
            rows = load(ROOT / "runs/vision" / folder / "input.json")
            self.assertEqual(
                [r["name"] for r in rows if not r.get("parent")],
                [x["name"] for x in group],
            )
            for item in group:
                self.assertIn("prior", item["renders"])
                self.assertIn("selected", item["renders"])
                self.assertIn("unfitted", item["renders"])

    def test_pairs_reproduce_the_sealed_review_order(self):
        from neighbourhood.blind_review import load
        from neighbourhood.vision_results import WORK, pairs

        index = load(WORK / "mapping.json")
        result = {tag: info for tag, info, images in pairs()}
        self.assertEqual(result, index)
        self.assertEqual(
            len({(x["group"], x["key"]) for x in result.values()}), len(index)
        )
