import tempfile
import unittest
from pathlib import Path
from unittest import mock

from neighbourhood import street_photos as photos

ANSWER = {
    "id": "7", "captured_at": 1570202070000, "camera_type": "perspective", "creator": {"username": "someone", "id": "1"},
    "computed_compass_angle": 289.15, "computed_geometry": {"type": "Point", "coordinates": [-73.6201, 45.5392]},
}
HOUSE = (45.5392, -73.6200)


class Aim(unittest.TestCase):
    def test_measures_the_way_from_the_camera_to_the_house(self):
        metres, bearing = photos.way((45.5392, -73.6201), HOUSE)
        self.assertAlmostEqual(metres, 7.8, delta=0.1)
        self.assertAlmostEqual(bearing, 90, delta=0.1)

    def test_finds_the_house_across_a_panorama(self):
        self.assertAlmostEqual(photos.across(90, 90), 0.5)
        self.assertAlmostEqual(photos.across(180, 90), 0.75)
        self.assertAlmostEqual(photos.across(10, 350), 0.5 + 20 / 360)


class Choice(unittest.TestCase):
    def test_keeps_panoramas_and_leaves_out_flat_photos_that_look_away(self):
        flat = {**ANSWER, "id": "away", "computed_compass_angle": 270}
        facing = {**ANSWER, "id": "facing", "computed_compass_angle": 100}
        round_ = {**ANSWER, "id": "round", "computed_compass_angle": 270, "camera_type": "spherical"}
        self.assertEqual({p["id"] for p in photos.chosen([flat, facing, round_], HOUSE, 10)}, {"facing", "round"})

    def test_takes_the_nearest_first(self):
        far = {**ANSWER, "id": "far", "computed_compass_angle": 90, "computed_geometry": {"coordinates": [-73.6203, 45.5392]}}
        near = {**ANSWER, "id": "near", "computed_compass_angle": 90}
        self.assertEqual([p["id"] for p in photos.chosen([far, near], HOUSE, 1)], ["near"])


class Credit(unittest.TestCase):
    def test_names_the_photographer_the_photo_and_the_licence(self):
        (photo,) = photos.chosen([{**ANSWER, "computed_compass_angle": 90}], HOUSE, 1)
        self.assertEqual(
            photos.credit(photo),
            "Photo by [someone](https://www.mapillary.com/app/user/someone) on [Mapillary](https://www.mapillary.com/app/?pKey=7&focus=photo), "
            "[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)",
        )

    def test_the_list_beside_the_photos_says_where_to_look(self):
        (photo,) = photos.chosen([{**ANSWER, "computed_compass_angle": 90, "camera_type": "spherical"}], HOUSE, 1)
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(photos, "get", return_value=b"jpg"):
            photos.save([{**photo, "thumb_2048_url": "https://example.com/7"}], Path(folder))
            self.assertEqual((Path(folder) / "7.jpg").read_bytes(), b"jpg")
            told = (Path(folder) / "PHOTOS.md").read_text()
        self.assertIn("7.jpg, 2019-10-04, 8 m away, a panorama: the house is 50% across from the left", told)
        self.assertIn("Photo by [someone]", told)


if __name__ == "__main__":
    unittest.main()
