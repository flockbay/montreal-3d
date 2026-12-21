import math
import unittest

from neighbourhood import kit_frontage as front


class FrontageTest(unittest.TestCase):
    def setUp(self):
        self.left = {
            "a": [1, 4],
            "b": [4, 4],
            "address": "123 rue A",
            "setback": 3.3,
            "projected": False,
        }
        self.right = self.left | {"a": [8, 4], "b": [11, 4]}
        self.ring = [[1, 4], [4, 4], [4, 2], [8, 2], [8, 4], [11, 4], [11, 14], [1, 14]]

    def test_street_facing_return_and_reversed_ring(self):
        for ring in (self.ring, self.ring[::-1], self.ring[2:] + self.ring[:2]):
            joined = front.resolve([self.right, self.left], ring)
            self.assertEqual(joined["a"], [1, 4])
            self.assertEqual(joined["b"], [11, 4])
            self.assertEqual(joined["projection"], [3, 7, 2])
            self.assertEqual(self.left["b"], [4, 4])

    def test_reject_untied_fragments(self):
        for change in (
            {"address": "125 rue A"},
            {"a": [8, 5]},
            {"projected": True},
            {"a": [8, 4], "b": [8, 9]},
        ):
            self.assertIsNone(
                front.resolve([self.left, self.right | change], self.ring)
            )
        for ring in (self.ring[:2] + self.ring[4:], [[x, 8 - y] for x, y in self.ring]):
            self.assertIsNone(front.resolve([self.left, self.right], ring))

    def test_municipal_address_joins_only_its_own_wings(self):
        districts = front.inventory()
        k = (391, "7478–7484 rue Saint-Denis")
        a = districts[k]
        self.assertAlmostEqual(math.dist(a["a"], a["b"]), 11.13, delta=0.02)
        self.assertAlmostEqual(a["projection"][2], 2.01, delta=0.02)
        b = districts[391, "7486–7492 rue Saint-Denis"]
        self.assertEqual(a["a"], b["b"])

    def test_stack_requires_distinct_door_counts(self):
        import numpy as np

        field = np.zeros((340, 378))
        decks = [[536, 936, 144, 1.7, "plain"], [536, 936, 436, 1.7, "plain"]]
        self.assertIsNone(front.stack(field, decks))
        for base, centers in [
            (144, [676, 796]),
            (436, [616, 736, 856]),
            (728, [676, 796]),
        ]:
            y = (base + 400) // 4
            for x in centers:
                field[y - 50 : y, x // 4 - 11] = 1
                field[y - 50 : y, x // 4 + 11] = 1
        doors = front.stack(field, decks)
        self.assertEqual(len(doors), 7)
        self.assertEqual([o[4] for o in doors], [144, 144, 436, 436, 436, 728, 728])
        field[165:209, 169:200] = 0
        self.assertIsNone(front.stack(field, decks))

    def test_freeze_complete_facades(self):
        import os

        if not os.environ.get("REPLAY_CROPS"):
            self.skipTest("Private municipal photos required")
        from neighbourhood import kit_frontage_trial as trial

        rows, results = trial.predict()
        self.assertEqual(len(rows), 2)
        for r in results.values():
            self.assertEqual(len(r["automatic"]["openings"]), 13)
            self.assertEqual(r["automatic"]["openings"], r["assembled"]["openings"])
            self.assertEqual(len(r["assembled"]["flight"][2]), 4)
            self.assertEqual(len(r["automatic"]["decks"]), 2)

    def test_check_registration_excludes_hidden_corner(self):
        from neighbourhood import kit_frontage_check as check
        from neighbourhood import kit_frontage_trial as trial

        rows, results = trial.replay()
        key = "wing7486"
        view = {"id": rows[key]["reserved"], "shift": [0, 0], "registered": False}
        self.assertIsNone(check.score(key, results[key], view))
        view.update(registered=True, pose=[1, 2, 8])
        report = check.score(key, results[key], view)
        self.assertEqual(len(report["corners"]), 3)
        self.assertEqual(report["visible"], 3)
        self.assertEqual(report["total"], 13)
