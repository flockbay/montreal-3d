import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
import rasterio
from rasterio.transform import from_origin

from neighbourhood.orthophoto import photo, view


class Cuts(unittest.TestCase):
    """Cuts out of a sheet of 200 by 160 m whose red counts metres from the west and green metres from the north."""

    def setUp(self):
        self.folder = Path(self.enterContext(TemporaryDirectory()))
        self.sheet = self.folder / "sheet.tif"
        across, down = np.meshgrid((np.arange(1000) + 0.5) / 5, (np.arange(800) + 0.5) / 5)
        with rasterio.open(self.sheet, "w", driver="GTiff", crs="EPSG:2950", width=1000, height=800, count=3, dtype="uint8", transform=from_origin(1000, 2000, 0.2, 0.2)) as out:
            out.write(np.stack([across, down, np.full_like(down, 200)]).astype("uint8"))

    def test_a_photo_shows_its_box_at_twenty_centimetres(self):
        share = photo(self.sheet, self.folder / "photo.tif", (1040, 1900, 1140, 1980))
        self.assertEqual(share, 1)
        with rasterio.open(self.folder / "photo.tif") as out:
            self.assertEqual((out.bounds.left, out.bounds.top, out.width, out.height), (1040, 1980, 500, 400))
            red, green, blue = (int(out.read(band)[50, 250]) for band in (1, 2, 3))
        self.assertLess(max(abs(red - 90), abs(green - 30), abs(blue - 200)), 4)

    def test_what_lies_beyond_the_sheet_is_black_and_told(self):
        share = photo(self.sheet, self.folder / "photo.tif", (1100, 1900, 1300, 1980))
        self.assertAlmostEqual(share, 0.5)
        with rasterio.open(self.folder / "photo.tif") as out:
            self.assertEqual(int(out.read(3)[200, 900]), 0)
            self.assertAlmostEqual(float(out.tags()["SHOWN"]), 0.5)

    def test_a_wider_view_is_coarser_and_says_where_it_lies(self):
        view(self.sheet, self.folder / "view.npz", (1000, 1840, 1160, 2000))
        found = np.load(self.folder / "view.npz")
        self.assertEqual(found["a"].shape, (3, 100, 100))
        self.assertEqual(list(found["b"]), [1000, 1840, 1160, 2000])
        self.assertLess(abs(int(found["a"][0, 10, 50]) - 80), 3)

    def test_a_wider_view_ends_where_the_sheet_ends(self):
        view(self.sheet, self.folder / "view.npz", (904, 1840, 1160, 2096))
        found = np.load(self.folder / "view.npz")
        self.assertEqual(list(found["b"]), [1000, 1840, 1160, 2000])
        self.assertGreater(found["a"][2].min(), 190)

    def test_a_wider_view_keeps_whole_cells_where_it_does_not_line_up_with_the_sheet(self):
        view(self.sheet, self.folder / "view.npz", (900, 1800, 1156, 2056))
        found = np.load(self.folder / "view.npz")
        np.testing.assert_allclose(found["b"], [1000.8, 1840, 1156, 2000])
        self.assertEqual(found["a"].shape[1:], (100, 97))
        self.assertGreater(found["a"][2].min(), 190)


if __name__ == "__main__":
    unittest.main()
