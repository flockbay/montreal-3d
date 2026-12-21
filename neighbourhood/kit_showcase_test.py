import unittest

from neighbourhood import kit_showcase as study


class CheckMarks(unittest.TestCase):
    def setUp(self):
        self.photo = {"id": "check", "registered": True, "shift": [15, -24]}
        self.marks = {
            "id": "check",
            "openings": [["wide", 125, 80, 241, 160]],
            "corners": [None, [244.5, 178]],
            "foot": [143, 560],
        }

    def test_half_scale_annotations_follow_crop_without_second_camera_offset(self):
        marks = study.project(self.photo, [-180, -530, 1530, 1610], self.marks)
        self.assertEqual(marks["boxes"], [[430, 290, 232, 160, False]])
        self.assertEqual(marks["points"], [[669, 486], [466, 1250]])

    def test_split_windows_and_occlusion_are_explicit(self):
        labels = self.marks | {
            "individual": [["sash", 10, 30, 40, 80], ["sash", 50, 30, 80, 80]],
            "obscured": [0],
        }
        self.assertEqual(
            study.project(self.photo, [0, -400, 1600, 1360], labels)["boxes"],
            [[20, 60, 60, 100, True], [100, 60, 60, 100, False]],
        )

    def test_no_marks_on_wrong_or_unaligned_camera(self):
        for photo in (self.photo | {"id": "fit"}, self.photo | {"registered": False}):
            with self.assertRaises(ValueError):
                study.project(photo, [0, -400, 1600, 1360], self.marks)

    def test_no_repeated_check_photo_among_working_angles(self):
        card = {"views": [self.photo, self.photo], "crop": [0, -400, 1600, 1360]}
        with self.assertRaises(ValueError):
            study.annotate(card, self.marks)
