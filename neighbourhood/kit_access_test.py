import unittest

from neighbourhood import kit, kit_trial
from neighbourhood import kit_access as access


class AccessTest(unittest.TestCase):
    def test_routes_start_at_open_rail_and_end_at_local_grade(self):
        rows, results, notes = access.inputs()
        self.assertEqual(
            {n["route"] for n in notes.values()}, {"left", "right", "front"}
        )
        for k, annotation in notes.items():
            source = results[k]["auto"]
            before = kit.signature(source)
            plan = access.place(source, rows[k], annotation)
            self.assertEqual(before, kit.signature(source))
            self.assertEqual(
                kit_trial.match(source["openings"], plan["openings"])["door"][
                    "correct"
                ],
                6,
            )
            self.assertEqual(
                plan["wall"][3] - plan["decks"][-1][2], annotation["rises"] * 17
            )
            model = kit.construct(plan, rows[k]["width"], {})
            self.assertTrue(model["flight"])
            top = plan["flight"][2][0]
            foot = plan["flight"][2][-1]
            self.assertEqual(foot[1], plan["wall"][-1])
            a, b, h, d, style = plan["decks"][1]
            self.assertEqual(style, "access")
            self.assertEqual(top[1], h)
            if annotation["route"] == "front":
                self.assertEqual(top[2], round(d * 100))
                self.assertTrue(plan["access"][0] < top[0] < plan["access"][1])
            else:
                self.assertEqual(top[0], a if annotation["route"] == "left" else b)
                self.assertEqual(plan["access"], annotation["route"])

    def test_invalid_observations_abstain(self):
        rows, results, notes = access.inputs()
        k = next(iter(notes))
        with self.assertRaises(ValueError):
            access.place(
                results[k]["auto"],
                rows[k],
                notes[k] | {"corners": [[250, 110, 500], [255, 700, 450]]},
            )
