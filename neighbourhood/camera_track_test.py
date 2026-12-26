import unittest

import numpy as np

from neighbourhood import camera_track as track


class CameraTrackTest(unittest.TestCase):
    def setUp(self):
        # Two rows of houses of different heights along an east-west street.
        self.roofs = np.zeros((400, 400), "f")
        rng = np.random.default_rng(3)
        for x in range(40, 360, 8):
            self.roofs[180:192, x : x + 8] = rng.uniform(5, 13)
            self.roofs[208:220, x : x + 8] = rng.uniform(5, 13)

    def place(self, x, y):
        return np.array([x, y]) + track.corner()

    def mask(self, line):
        return (track.ELEVATIONS[:, None] > line).astype("f")

    def test_the_true_position_fits_the_skyline_best(self):
        mask = self.mask(track.skyline(self.roofs, self.place(207.5, 200)))
        fits = [
            track.agreement(track.summed(mask), track.skyline(self.roofs, self.place(200 + a, 200)))
            for a in track.ALONG
        ]
        self.assertAlmostEqual(track.ALONG[int(np.argmax(fits))], 7.5, delta=0.5)

    def test_leaves_over_the_roofs_do_not_vote(self):
        line = track.skyline(self.roofs, self.place(200, 200))
        mask = self.mask(line)
        mask[:, 100:140] = 0
        self.assertEqual(track.agreement(mask[:, 100:140], line[100:140]), 0)

    def fit(self, along, gain=0.03, gap=0.05):
        return {"along": along, "gain": gain, "from_recorded": gap, "travel": [1.0, 0.0]}

    def test_an_unsolved_flat_photo_borrows_from_its_own_drive_only(self):
        def photo(time, rotation, who="a"):
            return {
                "camera_type": "perspective", "creator": who, "width": "4", "height": "3", "captured_at": str(time),
                "computed_rotation": rotation, "computed_compass_angle": time, "camera_parameters": "[0.5, 0, 0]",
            }

        level, turned = "[1.5707963, 0, 0]", "[1.349, 0.9597, -0.9594]"
        found = track.lent({
            "near": photo(1000, turned), "far": photo(9000, turned), "lost": photo(2000, level),
            "late": photo(90000, level), "other": photo(2000, level, "b"),
        })
        self.assertEqual((found["lost"]["computed_rotation"], found["lost"]["computed_compass_angle"]), (turned, 1000))
        self.assertEqual([found[k]["computed_rotation"] for k in ("late", "other")], [level, level])

    def test_a_weak_frame_borrows_its_neighbours_offset(self):
        found = {str(i): self.fit(7.5) for i in range(6)}
        found["3"] = self.fit(-11, gain=0.001)
        self.assertEqual(track.settled(found, list(found))["3"], [7.5, 0.0])

    def test_a_fit_at_the_end_of_the_search_measures_nothing(self):
        found = {str(i): self.fit(-12.0) for i in range(6)}
        self.assertEqual(track.settled(found, list(found)), {})
        found = {str(i): self.fit(7.5 if i % 2 else 12.0) for i in range(8)}
        self.assertEqual({v[0] for v in track.settled(found, list(found)).values()}, {7.5})

    def test_good_positions_are_left_alone(self):
        found = {str(i): self.fit(-0.5, gap=0.004) for i in range(6)}
        self.assertEqual(track.settled(found, list(found)), {})


if __name__ == "__main__":
    unittest.main()
