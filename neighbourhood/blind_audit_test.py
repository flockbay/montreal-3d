import unittest

from neighbourhood import blind_audit as audit


class Audit(unittest.TestCase):
    def test_counts_use_benchmark_roles_and_unknowns_do_not_score(self):
        drawing = {
            "plan": {
                "wall": [0, 0, 100, 100],
                "openings": [
                    ["twin", 1, 50, 30, 90],
                    ["pair", 31, 50, 60, 75],
                    ["garage", 61, 50, 99, 99],
                ],
                "decks": [[0, 100, 45, 1, "access"], [0, 100, 90, 1, "low"]],
            }
        }
        observations = {
            "a": {
                "window": None,
                "door": 0,
                "garage": 1,
                "balcony": 3,
                "flight": 0,
                "storeys": 3,
            }
        }
        summary, rows = audit.score(observations, {"a": drawing})
        self.assertEqual(rows["a"]["window"], 1)
        self.assertNotIn("storeys", rows["a"])
        self.assertEqual(summary["window"]["unscorable"], 1)
        self.assertEqual(summary["window"]["over"], 0)
        self.assertEqual(summary["door"]["over"], 1)
        self.assertEqual(summary["garage"]["exact"], 1)
        self.assertEqual(summary["flight"]["exact"], 1)
        self.assertEqual(summary["balcony"]["under"], 1)
        self.assertEqual(summary["balcony"]["missing"], 2)

    def test_unmatched_audit_ids_fail(self):
        with self.assertRaises(ValueError):
            audit.score({"a": {}}, {})

    def test_fragments_join_by_address_and_roof_and_count_all_lengths(self):
        def wall(n):
            return {"address": "5 Test", "a": [0, 0], "b": [n, 0]}

        roofs = [
            {
                "id": 1,
                "faces": [wall(1), wall(4), wall(2), dict(wall(10), address="7 Test")],
            },
            {"id": 2, "faces": [wall(5)]},
        ]
        faces = [
            {"id": "a", "name": "5 Test", "roof": 1, "width": 4},
            {"id": "b", "name": "5 Test", "roof": 2, "width": 5},
        ]
        result = audit.segments(roofs, faces)
        self.assertEqual(result["multiple"], 1)
        self.assertEqual(result["fronts"], 2)
        self.assertEqual(result["totalMetres"], 12)
        self.assertEqual(result["droppedMetres"], 3)
        self.assertEqual(result["rows"]["a"]["segments"], 3)
