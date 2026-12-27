import unittest

import mapbox_vector_tile

from neighbourhood import photo_list as pl


class PhotoListTest(unittest.TestCase):
    def test_a_photo_of_a_tile_lies_where_the_tile_says(self):
        x, y = pl.tile(-73.6, 45.52)
        west, north = pl.corner(x, y)
        east, south = pl.corner(x + 1, y + 1)
        self.assertTrue(west <= -73.6 < east and south < 45.52 <= north)
        page = mapbox_vector_tile.encode(
            [{"name": "image", "features": [
                {"geometry": "POINT(1024 3072)", "properties": {"id": 7}},
                {"geometry": "POINT(-30 10)", "properties": {"id": 8}},
            ]}],
            default_options={"extents": 4096, "y_coord_down": True},
        )
        # The tile beside this one lists a photo in the margin as its own.
        found = pl.photos(page, x, y)
        self.assertEqual([k for k, *_ in found], ["7"])
        self.assertAlmostEqual(found[0][1], west + (east - west) / 4)
        self.assertAlmostEqual(found[0][2], north + (south - north) * 0.75, 5)

    def test_an_empty_tile_has_no_photos(self):
        self.assertEqual(pl.photos(b"", 1, 1), [])

    def test_only_photos_near_a_home_are_kept(self):
        homes = [{"faces": [
            {"use": "residential", "a": [0, 0], "b": [10, 0]},
            {"use": "commercial", "a": [500, 0], "b": [510, 0]},
        ]}]
        self.assertEqual(pl.near(homes, ["a", "b", "c"], [[5, 30], [5, 60], [505, 5]]), ["a"])


if __name__ == "__main__":
    unittest.main()
