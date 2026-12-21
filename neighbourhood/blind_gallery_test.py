import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from neighbourhood.blind_benchmark import WORK
from neighbourhood.blind_gallery import cohort, picture
from neighbourhood.blind_review import load


class Gallery(unittest.TestCase):
    def test_images_must_match_render_receipts(self):
        with TemporaryDirectory() as d:
            path = Path(d) / "x.jpg"
            path.write_bytes(b"unrelated image")
            with self.assertRaises(ValueError):
                picture(path, "a" * 64)

    def test_private_development_gallery_matches_all_reserved_views(self):
        folder = WORK / "train"
        data = cohort(folder)
        rows = load(folder / "input.json")
        self.assertEqual([x["name"] for x in data], [r["name"] for r in rows])
        for item, r in zip(data, rows, strict=True):
            self.assertEqual(
                item["photo"], picture(WORK.parents[1] / r["reserved"]["tall"])
            )
            self.assertIn("reviewed", item["renders"])
            self.assertEqual(len(item["views"]), len(r["views"]))

    def test_a_wall_without_openings_is_visible_in_coverage(self):
        folder = WORK / "test"
        selected = load(folder / "selected.json")
        data = cohort(folder, WORK / "test-planes")
        for r, x in zip(load(folder / "input.json"), data, strict=True):
            self.assertEqual(x["empty"], not selected[r["id"]]["plan"]["openings"])
            self.assertIn("planes", x["renders"])
            self.assertNotIn("reviewed", x["renders"])
