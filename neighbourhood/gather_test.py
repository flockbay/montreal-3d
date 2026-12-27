import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from neighbourhood.gather import link


class Links(unittest.TestCase):
    def test_a_link_to_a_file_that_is_still_to_come_stays(self):
        folder = Path(self.enterContext(TemporaryDirectory()))
        for _ in range(2):
            link(folder / "street/photo.tif", folder / "photo.tif")
        (folder / "photo.tif").write_text("seen")
        self.assertEqual((folder / "street/photo.tif").read_text(), "seen")


if __name__ == "__main__":
    unittest.main()
