import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import cv2 as cv
import numpy as np

from neighbourhood import house_reader as hr

GOOD = {
    "type": "result", "structured_output": {"doors": []}, "total_cost_usd": 0.1,
    "usage": {"input_tokens": 2, "cache_read_input_tokens": 5, "output_tokens": 3},
}


def said(*lines):
    return subprocess.CompletedProcess([], 0, "\n".join(json.dumps(v) for v in lines), "")


class Asking(unittest.TestCase):
    def setUp(self):
        hr.stopped.clear()
        self.addCleanup(hr.stopped.clear)
        pause = mock.patch.object(hr.time, "sleep")
        pause.start()
        self.addCleanup(pause.stop)

    def ask(self, *answers):
        with mock.patch.object(hr.subprocess, "run", side_effect=answers) as run:
            try:
                return hr.ask("", [], {}), run.call_count
            except (hr.UsageLimit, RuntimeError) as err:
                return err, run.call_count

    def test_a_usage_limit_stops_this_request_and_every_later_one(self):
        for refusal in (
            [{"type": "rate_limit_event", "rate_limit_info": {"status": "rejected"}}, {"type": "result", "result": "no"}],
            [{"type": "result", "result": "You've hit your weekly limit · resets Dec 31"}],
        ):
            hr.stopped.clear()
            err, calls = self.ask(said(*refusal))
            self.assertIsInstance(err, hr.UsageLimit)
            self.assertEqual(calls, 1)
            err, calls = self.ask(said(GOOD))
            self.assertIsInstance(err, hr.UsageLimit)
            self.assertEqual(calls, 0)

    def test_a_slow_or_failed_request_is_asked_again(self):
        slow, busy = subprocess.TimeoutExpired("claude", 600), said({"type": "result", "result": "API Error: 529 overloaded"})
        (answer, usage), calls = self.ask(slow, busy, said(GOOD))
        self.assertEqual((answer, usage["cached"], calls), ({"doors": []}, 5, 3))
        err, calls = self.ask(slow, slow, slow)
        self.assertIsInstance(err, RuntimeError)
        self.assertEqual(calls, 3)


class Examples(unittest.TestCase):
    def test_the_worked_examples_end_in_one_mark_so_that_the_next_home_reuses_them(self):
        with tempfile.TemporaryDirectory() as place:
            for name in "ab":
                folder = Path(place) / name
                folder.mkdir()
                cv.imwrite(str(folder / "front.jpg"), np.zeros((20, 20, 3), "uint8"))
                (folder / "answer.json").write_text(json.dumps({
                    "edges": {}, "openings": [], "balconies": [], "entrance_steps": [], "upper_stairs": [],
                    "finish": {"foundation_top": None, "lower_wall_top": None, "roof_edge_bottom": None},
                }))
            parts = hr.examples(Path(place))
        self.assertEqual([i for i, p in enumerate(parts) if "cache_control" in p], [len(parts) - 1])


if __name__ == "__main__":
    unittest.main()
