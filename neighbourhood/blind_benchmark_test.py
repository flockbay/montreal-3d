import unittest

from neighbourhood import blind_benchmark as benchmark


class Registration(unittest.TestCase):
    def test_pick_by_coverage_excluding_whole_streets_with_prior_views(self):
        def row(street, number, ids):
            return dict(
                address=f"{number} {street}",
                roof=number,
                candidate_ids=ids,
                frontal_ids=ids,
            )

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
