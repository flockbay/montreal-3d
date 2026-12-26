import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import numpy as np
import shapely as sh

from neighbourhood import batch, house_reader


def look(sound, worst=""):
    return {"sound": sound, "worst": worst}


class Batch(unittest.TestCase):
    def test_a_home_is_refused_when_one_of_four_looks_finds_it_wrong(self):
        fine = {"first": look(True), "second": look(True)}
        self.assertIsNone(batch.refusal([fine, fine]))
        self.assertEqual(batch.refusal([fine, {"first": look(True), "second": look(False, "no stair")}]), "no stair")

    def test_the_viewer_stands_before_the_front_and_turns_to_it(self):
        front = [{"a": [10, 0], "b": [0, 0], "height": 6}]
        x, z, heading = batch.standing(front, [], sh.STRtree([]))
        self.assertAlmostEqual(x, 5)
        self.assertEqual(abs(z), 12)
        self.assertAlmostEqual(np.cos(heading), np.sign(z))

    def test_the_viewer_stops_short_of_a_building_across_the_street(self):
        front = [{"a": [10, 0], "b": [0, 0], "height": 6}]
        side = np.sign(batch.standing(front, [], sh.STRtree([]))[1])
        across = [sh.box(-5, min(8 * side, 20 * side), 15, max(8 * side, 20 * side))]
        self.assertEqual(batch.standing(front, across, sh.STRtree(across))[1], 7 * side)

    def test_only_the_refused_homes_of_the_batch_get_another_chance(self):
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(batch, "REFUSED", Path(folder) / "refused.json"):
            batch.REFUSED.write_text(json.dumps({"1 rue A": {"key": "b01/f000"}, "2 rue A": {"key": "b02/f000"}}))
            batch.retry(Path("b01"))
            self.assertEqual(list(json.loads(batch.REFUSED.read_text())), ["2 rue A"])

    def test_a_drawing_that_changed_is_judged_anew(self):
        self.assertEqual(batch.fingerprint([{"a": 1, "b": 2}]), batch.fingerprint([{"b": 2, "a": 1}]))
        self.assertNotEqual(batch.fingerprint([{"a": 1}]), batch.fingerprint([{"a": 2}]))

    def test_every_request_is_noted_under_its_step(self):
        class house_doors:
            __name__ = "neighbourhood.house_doors"

        usage = {"input": 5, "output": 1}
        ask, house_reader.ask = house_reader.ask, lambda *a: ("answer", usage)
        try:
            with tempfile.TemporaryDirectory() as folder:
                log, doors = Path(folder) / "usage.jsonl", house_doors()
                batch.noting(log, doors)
                self.assertEqual(doors.ask("", [], {}), ("answer", usage))
                self.assertEqual(json.loads(log.read_text()), {"stage": "doors", **usage})
        finally:
            house_reader.ask = ask

    def test_the_report_counts_homes_and_tokens(self):
        found = {"f000": {"name": "1 rue A", "drawn": True, "held": []}, "f001": {"name": "3 rue A", "drawn": False, "held": ["no door"]}}
        usage = [{"stage": "whole", "input": 2_000_000, "cached": 1_000_000, "output": 500_000, "list_price": 3.0, "week": 0.1}] * 2
        said = "\n".join(batch.told(Path("b01"), found, usage, 2, 4))
        self.assertIn("Homes: 4. With pictures: 2. Read: 2. Through the checks: 1. Held back: 1.", said)
        self.assertIn("4.00 M in (2.00 M from the cache), 1.00 M out. List price: $6.00, $3.000 a home.", said)
        self.assertIn("- f001 3 rue A: no door", said)

    def test_sheets_hold_every_tile(self):
        with tempfile.TemporaryDirectory() as folder:
            tiles = [batch.labelled(np.zeros((50, 40, 3), "uint8"), "é") for _ in range(9)]
            self.assertEqual(len(batch.sheets(tiles, Path(folder) / "sheets")), 2)


if __name__ == "__main__":
    unittest.main()
