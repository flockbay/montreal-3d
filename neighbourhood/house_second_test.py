import json
import tempfile
import unittest
from pathlib import Path

from neighbourhood import house_second
from neighbourhood.house_trim import merged

FIRST = {
    "edges": {"left": 1}, "openings": [{"id": "a"}], "detail": {"wall": 1}, "doors": [{"id": "a", "glass": "oval"}],
    "stairs": {"course": "along"}, "steps": {"a": {"door": "a", "risers": 3}},
}


class Second(unittest.TestCase):
    def test_colour_and_garden_are_not_read_again(self):
        note = {"differences": [{"part": p, "weight": 2} for p in ("wall_colour", "stairs", "garden")]}
        self.assertEqual([d["part"] for d in house_second.faults(note)], ["stairs"])

    def test_a_reading_survives_the_trip_through_the_request(self):
        self.assertEqual(house_second.opened(house_second.closed(FIRST)), FIRST)

    def test_a_home_without_an_upper_stair_or_steps_has_none_after_the_trip(self):
        plain = {k: v for k, v in FIRST.items() if k not in ("stairs", "steps")}
        self.assertEqual(house_second.opened(house_second.closed(plain)), {**plain, "steps": {}})

    def test_a_second_stair_and_a_lower_wing_survive_the_trip(self):
        both = {**FIRST, "other_stairs": [{"course": "curve"}], "wings": [{"left": 1, "right": 2, "top": 3}], "wells": ["b1"]}
        self.assertEqual(house_second.opened(house_second.closed(both)), both)

    def test_the_request_asks_for_every_field_the_drawing_uses(self):
        asked = house_second.SCHEMA["properties"]
        for name in ("openings", "trim", "insets", "site", "parts", "surfaces", "detail", "doors", "stairs", "steps"):
            self.assertIn(name, asked)

    def test_the_corrected_reading_replaces_every_part_of_the_first(self):
        with tempfile.TemporaryDirectory() as folder:
            out = Path(folder)
            (out / "readings.json").write_text(json.dumps({"f1": {"openings": []}, "f2": {"openings": []}}))
            for part, value in (("doors", [{"id": "old"}]), ("second", {"reading": FIRST})):
                (out / part).mkdir()
                (out / part / "f1.json").write_text(json.dumps(value))
            found = merged(out)
            self.assertEqual(found["f1"], FIRST)
            self.assertEqual(found["f2"], {"openings": []})


    def test_a_stair_seen_clearly_up_close_keeps_its_shape(self):
        near, far = {"course": "curve", "sure": True}, {"course": "corner", "sure": True}
        first, again = ({"upper_stairs": [1], "stairs": v} for v in (near, far))
        self.assertEqual(house_second.settled(first, again)["stairs"], near)
        self.assertEqual(house_second.settled({**first, "stairs": {**near, "sure": False}}, again)["stairs"], far)
        self.assertEqual(house_second.settled(first, {"upper_stairs": []}), {"upper_stairs": []})

    def test_a_stair_the_reviewer_found_plainly_wrong_is_read_again(self):
        near, far = {"course": "curve", "sure": True}, {"course": "corner", "sure": True}
        first, again = ({"upper_stairs": [1], "stairs": v} for v in (near, far))
        for weight, kept in ((3, far), (2, near)):
            note = {"differences": [{"part": "stairs", "weight": weight}]}
            self.assertEqual(house_second.settled(first, again, note)["stairs"], kept)


class Faults(unittest.TestCase):
    def test_only_a_close_likeness_without_a_large_fault_passes(self):
        note = lambda likeness, *weights: {"likeness": likeness, "differences": [{"weight": w} for w in weights]}
        self.assertTrue(house_second.passes(note(4, 2, 1)))
        self.assertTrue(house_second.passes(note(5)))
        self.assertFalse(house_second.passes(note(4, 3)))
        self.assertFalse(house_second.passes(note(3, 2)))


if __name__ == "__main__":
    unittest.main()
