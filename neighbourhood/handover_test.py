import tempfile
import unittest
import zipfile
from pathlib import Path

from neighbourhood import handover


def written(root, *names):
    for name in names:
        path = root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(name)


class HandoverTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)

    def test_what_is_packed_comes_out_at_the_same_place(self):
        here, there, pack = self.root / "here", self.root / "there", self.root / "pack.zip"
        written(here, "runs/areas/city/works/summer/permits.csv", "street/public/district/facades.bin")
        handover.pack(handover.files([here / "runs/areas/city", here / "street/public/district"]), pack, here)
        there.mkdir()
        self.assertEqual(handover.unpack(pack, there), 2)
        self.assertEqual((there / "street/public/district/facades.bin").read_text(), "street/public/district/facades.bin")

    def test_a_missing_input_stops_the_pack(self):
        with self.assertRaises(SystemExit):
            handover.files([self.root / "nowhere"])

    def test_nothing_is_written_outside_the_folders_that_stay_out_of_git(self):
        for name in ("../up.txt", "/tmp/x.txt", "neighbourhood/area.py", "runs/../neighbourhood/area.py", "street/public/areas/x/place/zone.json"):
            pack = self.root / "bad.zip"
            with zipfile.ZipFile(pack, "w") as z:
                z.writestr(name, "x")
            with self.assertRaises(SystemExit, msg=name):
                handover.unpack(pack, self.root)

    def test_results_hold_the_readings_and_no_picture(self):
        reader = self.root / "runs/areas/x/reader"
        written(
            reader, "b01/input.json", "b01/f000/house.json", "b01/f000/front.jpg", "b01/photos/1.jpg", "b01/photos/1.json",
            "b01-run/whole/f000.json", "b01-run/usage.jsonl", "b01-sharp/f000/front.jpg", "records.json", "refused.json", "b01/REPORT.md",
        )
        found = {str(p.relative_to(reader)) for p in handover.readings(reader)}
        self.assertEqual(found, {"b01/input.json", "b01/f000/house.json", "b01-run/whole/f000.json", "b01-run/usage.jsonl", "refused.json", "b01/REPORT.md"})


if __name__ == "__main__":
    unittest.main()
