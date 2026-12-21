import json
import unittest

from neighbourhood.avenue_export import thresholds
from neighbourhood.avenue_review import read, WORK


class StreetLevels(unittest.TestCase):
    def test_interior_and_balcony_access_never_generate_steps(self):
        from neighbourhood.avenue_grade import access

        p = dict(
            wall=[0, 0, 700, 900],
            openings=[
                ["side", 10, 520, 100, 800],
                ["light", 240, 0, 350, 200],
                ["wood", 505, 200, 605, 430],
            ],
            decks=[[210, 400, 200, 1.2, "plain"]],
        )
        self.assertEqual(
            [d["role"] for d in access(p)], ["unknown", "balcony", "unknown"]
        )
        self.assertFalse(thresholds(p)[1])
        p["streetDoors"] = [55]
        self.assertEqual(len(thresholds(p)[1]), 1)
        p["decks"].append([0, 150, 800, 1.0, "plain"])
        self.assertFalse(thresholds(p)[1])

    def test_grade_uses_evidence_and_keeps_distinct_openings(self):
        from neighbourhood.avenue_grade import fit

        records = read(WORK / "grade/provenance.json")["records"]
        for d in read(WORK / "grade/avenue.json"):
            if not d.get("rampRails"):
                continue
            plan = records[d["name"][:4]]["plan"]
            plan.pop("garageGrade", None)
            before = json.dumps(d)
            self.assertFalse(fit(d, plan))
            self.assertEqual(before, json.dumps(d))
            fit(d, plan | dict(garageGrade="below"))
            x, y, z, w, h, *_ = d["boxes"][d["path"]]
            self.assertLess(abs(y + h / 2), 0.06)
            self.assertLess(d["drive"][2], -0.2)
            self.assertGreater(abs(d["drive"][0] - x), (d["drive"][1] + w) / 2)
            center, width, floor = d["drive"]
            self.assertFalse(
                any(
                    t - h / 2 <= floor + 0.05
                    and t + h / 2 > floor + 0.10
                    and abs(u - center) < w / 2
                    and z > 0
                    for u, t, z, w, h, *_ in d["boxes"]
                )
            )
            a, b = d["rampRails"]
            rails = d["rods"][a:b]
            self.assertTrue(
                all(
                    abs(p[1] - q[1]) < 0.06
                    for p, q, *_ in rails
                    if abs(p[2] - q[2]) > 1
                )
            )
