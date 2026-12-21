import copy
import gzip
import json
import math
import unittest

from neighbourhood.avenue_seams import end_returns


class Masonry(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with gzip.open("street/public/district/district.bin") as stream:
            cls.roof = next(r for r in json.load(stream)["buildings"] if r["id"] == 35)
        with gzip.open("runs/chateau/audit/before.bin") as stream:
            cls.rows = [d for d in json.load(stream) if d["roof"] == cls.roof["id"]]

    def test_three_stone_strips_meet_the_neighbour_without_moving_the_front(self):
        from neighbourhood.avenue_masonry import join

        rows = copy.deepcopy(self.rows)
        join(rows, self.roof)
        ends = {"7477": "7481", "7481": "7485", "7485": "7489"}
        for row, original in zip(rows, self.rows):
            key = row["name"][:4]
            if key in ends:
                left = next(d for d in rows if d["name"].startswith(ends[key]))
                l, r, floor, top = row["wall"].pop()
                span = math.dist(row["a"], row["b"])
                tip = end_returns(row, self.roof, rows)["b"]
                self.assertAlmostEqual(-r, span / 2 + math.dist(row["b"], tip))
                self.assertAlmostEqual(r - l, math.dist(tip, left["a"]), delta=0.03)
                self.assertEqual([floor, top], [0, row["height"]])
            self.assertEqual(row, original)

    def test_different_material_height_setback_or_roof_prevents_a_join(self):
        from neighbourhood.avenue_masonry import join

        for variant in (
            {"brick": "#123456"},
            {"height": 8},
            {"roof": 15},
            {"survey": []},
        ):
            rows = copy.deepcopy(self.rows)
            target = next(d for d in rows if d["name"].startswith("7481"))
            target.update(variant)
            join(rows, self.roof)
            first = next(d for d in rows if d["name"].startswith("7477"))
            self.assertIn(first, self.rows)
            self.assertIn(target, [dict(d, **variant) for d in self.rows])

    def test_wall_turning_away_never_extends_and_duplicate_calls_are_safe(self):
        from neighbourhood.avenue_masonry import join

        rows = copy.deepcopy(self.rows)
        join(rows, self.roof)
        once = copy.deepcopy(rows)
        join(rows, self.roof)
        self.assertEqual(once, rows)
        rows = copy.deepcopy(self.rows)
        neighbour = next(d for d in rows if d["name"].startswith("7481"))
        neighbour["b"][1] += 3
        join(rows, self.roof)
        first = next(d for d in rows if d["name"].startswith("7477"))
        self.assertIn(first, self.rows)
