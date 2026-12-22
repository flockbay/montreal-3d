import unittest

from neighbourhood.house_survey import ranked


def answer(*missing, visible="good"):
    return {"visible": visible, "missing": [dict(id=k, effect=e) for k, e in missing]}


class Ranking(unittest.TestCase):
    def test_counts_buildings_once_by_their_worst_effect_and_skips_hidden_ones(self):
        count, rows = ranked({
            "a": answer(("dormer", "minor"), ("dormer", "major")),
            "b": answer(("ramp", "medium"), ("dormer", "medium")),
            "c": answer(("ramp", "major"), visible="poor"),
        })
        self.assertEqual(count, 2)
        self.assertEqual(rows, [("dormer", {"major": 1, "medium": 1}, ["a", "b"]), ("ramp", {"medium": 1}, ["b"])])


if __name__ == "__main__":
    unittest.main()
