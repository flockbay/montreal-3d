import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
import rasterio
from rasterio.transform import from_origin

from neighbourhood import orthophoto
from neighbourhood.orthophoto import assembled


class Orthophoto(unittest.TestCase):
    def test_a_box_becomes_whole_pixels_of_the_sheet(self):
        self.assertEqual(orthophoto.pixels(orthophoto.DISTRICT), [39416, 35380, 61416, 54880])

    def test_a_shortened_sheet_ends_after_a_packet_header(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "sheet"
            path.write_bytes(b"a\xff\x92body\xff\x92more and more")
            head = orthophoto.beginning(path, 14)
        self.assertTrue(head.startswith(b"a\xff\x92body\xff\x92\x00\xff\x92\x00\xff\x92"))


class Assembled(unittest.TestCase):
    """A photo put together from cuts that other areas already have."""

    def setUp(self):
        self.folder = Path(self.enterContext(TemporaryDirectory()))

    def cut(self, name, left, top, colour, size=200):
        path = self.folder / name
        with rasterio.open(path, "w", driver="GTiff", crs="EPSG:2950", width=size, height=size, count=3, dtype="uint8", transform=from_origin(left, top, 0.2, 0.2)) as out:
            out.write(np.full((3, size, size), colour, "uint8"))
        return path

    def test_takes_each_place_from_a_fine_cut_first_and_says_how_much_was(self):
        wide = self.folder / "wide.npz"
        np.savez(wide, a=np.full((3, 50, 50), 90, "uint8"), b=[1000, 1920, 1080, 2000])
        out = self.folder / "photo.tif"
        share = assembled(out, (1000, 1920, 1080, 2000), [self.cut("a.tif", 1000, 2000, 200)], [wide])
        self.assertAlmostEqual(share, 0.25)
        with rasterio.open(out) as src:
            picture = src.read(1)
            self.assertEqual(src.res, (0.2, 0.2))
            self.assertAlmostEqual(float(src.tags()["FINE"]), 0.25)
        self.assertLess(abs(int(picture[100, 100]) - 200), 3)
        self.assertLess(abs(int(picture[300, 300]) - 90), 3)

    def test_a_cut_filled_in_with_coarse_pixels_does_not_count_as_fine(self):
        wide = self.folder / "wide.npz"
        np.savez(wide, a=np.full((3, 50, 50), 90, "uint8"), b=[1000, 1920, 1080, 2000])
        first = self.folder / "first.tif"
        assembled(first, (1000, 1920, 1080, 2000), [self.cut("a.tif", 1000, 2000, 200)], [wide])
        self.assertEqual(assembled(self.folder / "second.tif", (1000, 1920, 1080, 2000), [first], [wide]), 0)


if __name__ == "__main__":
    unittest.main()
