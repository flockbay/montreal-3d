import unittest

from neighbourhood.blind_review import compile_mesh
from neighbourhood.vision_study import anonymous, drawing


class Study(unittest.TestCase):
    def test_no_reserved_camera_across_targets(self):
        a = {
            "id": "a",
            "width": 8,
            "height": 7,
            "name": "private",
            "views": [{"id": "1"}],
            "reserved": {"id": "3"},
        }
        with self.assertRaises(ValueError):
            anonymous([a, dict(a, id="b", views=[{"id": "3"}])])
        self.assertNotIn("private", str(anonymous([a])))

    def test_separate_entrances_and_upper_balcony_without_flight(self):
        p = drawing("r2 d15w45d75/d16w48p80:5-60", 8, 7)
        self.assertEqual(len(p["approaches"]), 2)
        self.assertNotIn("flight", p)
        self.assertEqual(len(p["decks"]), 3)
        compile_mesh({"id": "a", "width": 8, "a": [8, 0], "b": [0, 0], "roof": 1}, p)

    def test_garage_and_street_entry_do_not_imply_pedestrian_ramp(self):
        p = drawing("y0 g25d65p85/w18d38p85:3-46", 9, 7)
        self.assertFalse(p.get("ramp"))
        self.assertFalse(p.get("approaches"))
        self.assertEqual(p["openings"][0][0], "garage")

    def test_observed_stair_and_unknown_wall(self):
        p = drawing("b3 p18d49p81/w14d40p83:10-90:24>68", 7, 7)
        self.assertIn("flight", p)
        self.assertFalse(drawing("b? -", 5, 7)["openings"])

    def test_responses_are_locked_and_complete(self):
        from neighbourhood.vision_study import interpret

        rows = [
            {
                "id": "a",
                "width": 7,
                "height": 7,
                "views": [{"id": "work"}],
                "reserved": {"id": "held"},
            }
        ]
        manifest = {"000": {"key": "a", "views": [{"id": "work"}]}}
        self.assertEqual(
            interpret(rows, manifest, ["000 b2 d60w89/w55"])["a"]["evidence"], ["work"]
        )
        for lines in ([], ["000 b? -", "000 b? -"], ["001 b2 d10"]):
            with self.assertRaises(ValueError):
                interpret(rows, manifest, lines)
        manifest["000"]["views"][0]["id"] = "held"
        with self.assertRaises(ValueError):
            interpret(rows, manifest, ["000 b? -"])

    def test_entrance_at_margin_keeps_a_usable_width(self):
        p = drawing("r2 l3w70/l5w70", 7, 7)
        self.assertGreaterEqual(p["openings"][0][3] - p["openings"][0][1], 80)

    def test_one_stairwell_glazing_stack_over_garage_level(self):
        p = drawing("y0 g24a55/d22h55p84:6-40/d22h55p84:6-40", 8, 7)
        self.assertEqual(sum(o[0] == "stair" for o in p["openings"]), 1)
        self.assertLess(p["openings"][3][2], p["openings"][2][2])
