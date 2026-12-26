import gzip
import json
import os
import subprocess
import sys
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


class Publish(unittest.TestCase):
    """The step that carries drawn homes to the viewer, in an area and a folder of their own."""

    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        (self.root / "work/public").mkdir(parents=True)
        for name in ("district", "streets", "shops"):
            (self.root / f"work/public/{name}.bin").write_bytes(b"map")

    def published(self):
        code = "from neighbourhood.build_area import *; keep_drawn(); publish(); print(next(s.reads[-1].name for s in steps() if s.name == 'publish'))"
        env = os.environ | {"AREA": "petite-patrie", "BUILD_FOLDER": str(self.root)}
        last = subprocess.run([sys.executable, "-c", code], env=env, check=True, capture_output=True, text=True).stdout.strip()
        return json.loads(gzip.decompress((self.root / "public/district/facades.bin").read_bytes())), last

    def test_an_area_without_drawn_homes_gets_an_empty_list_and_a_place_for_credits(self):
        self.assertEqual(self.published(), ([], "shops.bin"))
        self.assertIn("La Petite-Patrie", (self.root / "public/district-sources.txt").read_text())

    def test_drawn_homes_and_their_credits_outlast_another_build(self):
        self.published()
        (self.root / "work/drawn.bin").write_bytes(gzip.compress(b'[{"name": "1 rue A"}]'))
        (self.root / "public/district-sources.txt").write_text("someone")
        self.assertEqual(self.published(), ([{"name": "1 rue A"}], "drawn.bin"))
        self.assertEqual((self.root / "public/district-sources.txt").read_text(), "someone")

    def test_homes_that_only_the_viewer_has_outlast_a_build_in_a_fresh_work_folder(self):
        self.published()
        (self.root / "public/district/facades.bin").write_bytes(gzip.compress(b'[{"name": "1 rue A"}]'))
        self.assertEqual(self.published(), ([{"name": "1 rue A"}], "drawn.bin"))


if __name__ == "__main__":
    unittest.main()
