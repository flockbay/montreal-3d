import json
import tempfile
import unittest
from pathlib import Path

from neighbourhood.build_area import Build, Step, code_files


class Chain(unittest.TestCase):
    """Three steps: one makes a list, one adds to it in place, one copies it."""

    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.source, self.list, self.copy = (self.root / n for n in ("source.json", "list.json", "copy.json"))
        self.source.write_text("[1]")
        self.ran = []

        def step(name, act, reads, writes):
            return Step(name, lambda: (self.ran.append(name), act()), name, reads=reads, writes=writes)

        def add():
            self.list.write_text(json.dumps(json.loads(self.list.read_text()) + [self.extra]))

        self.extra = 2
        self.steps = [
            step("make", lambda: self.list.write_text(self.source.read_text()), [self.source], [self.list]),
            step("add", add, [self.list], [self.list]),
            step("copy", lambda: self.copy.write_text(self.list.read_text()), [self.list], [self.copy]),
        ]

    def build(self, **more):
        self.ran.clear()
        Build(self.root / "kept", self.steps, **more).run()
        return self.ran

    def test_runs_in_order_and_then_has_nothing_to_do(self):
        self.assertEqual(self.build(), ["make", "add", "copy"])
        self.assertEqual(self.copy.read_text(), "[1, 2]")
        self.assertEqual(self.build(), [])

    def test_a_changed_source_runs_what_depends_on_it(self):
        self.build()
        self.source.write_text("[5]")
        self.assertEqual(self.build(), ["make", "add", "copy"])
        self.assertEqual(self.copy.read_text(), "[5, 2]")

    def test_an_edit_in_place_starts_again_from_the_file_before_it(self):
        self.build()
        self.steps[1].version = "changed"
        self.extra = 3
        self.assertEqual(self.build(), ["add", "copy"])
        self.assertEqual(self.list.read_text(), "[1, 3]")

    def test_an_unchanged_result_spares_the_steps_after_it(self):
        self.build()
        self.steps[1].version = "same result"
        self.assertEqual(self.build(), ["add"])
        self.assertEqual(self.list.read_text(), "[1, 2]")

    def test_a_lost_file_comes_back(self):
        self.build()
        self.list.unlink()
        self.assertEqual(self.build(), [])
        self.assertEqual(self.list.read_text(), "[1, 2]")

    def test_says_which_source_is_missing(self):
        self.source.unlink()
        with self.assertRaisesRegex(SystemExit, "make needs .*source.json"):
            self.build()

    def test_says_when_a_step_left_no_file(self):
        self.steps[0].act = lambda: None
        with self.assertRaisesRegex(SystemExit, "make did not write .*list.json"):
            self.build()


class Code(unittest.TestCase):
    def test_follows_the_imports_of_a_script(self):
        names = {p.name for p in code_files("neighbourhood/crown_sizes.py")}
        self.assertLessEqual({"crown_sizes.py", "yard_trees.py", "area.py"}, names)
        self.assertNotIn("roofs.py", names)
        self.assertIn("facades.ts", {p.name for p in code_files("street/homes.mjs")})


if __name__ == "__main__":
    unittest.main()
