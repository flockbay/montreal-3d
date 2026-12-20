import json
import tempfile
import unittest
from pathlib import Path

from neighbourhood import block_stage


class Publication(unittest.TestCase):
    def test_only_reviewed_city_views_and_current_surveys(self):
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp) / "study"
            block_stage.stage(out)
            self.assertTrue((out / "villeray.html").is_file())
            self.assertEqual(len(list((out / "district/views").glob("*.webp"))), 8)
            self.assertEqual(
                sorted(p.name for p in (out / "blocks").iterdir()),
                sorted(p.name for p in (block_stage.published / "blocks").iterdir()),
            )
            self.assertFalse(
                any(
                    f.suffix in {".log", ".jpg", ".npy", ".zip", ".mov"}
                    for f in out.rglob("*")
                )
            )
            with self.assertRaises(FileExistsError):
                block_stage.stage(out)

    def test_review_is_bound_to_address_and_photo(self):
        data = json.loads((block_stage.work / "trial.json").read_bytes())
        data["examples"].reverse()
        with self.assertRaises(ValueError):
            block_stage.reviewed(data)
