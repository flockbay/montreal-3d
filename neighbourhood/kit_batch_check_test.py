import unittest

from neighbourhood import kit_batch_check as check


class AdditionalViews(unittest.TestCase):
    def test_no_leakage_across_addresses(self):
        rows = {"a": {"reserved": "x"}, "b": {"reserved": "y"}}
        drawings = {"a": {"used": ["c", "d", "e"]}, "b": {"used": ["h", "i"]}}
        with self.assertRaises(ValueError):
            check.validate(rows, drawings, {"b": ["e"]})
        with self.assertRaises(ValueError):
            check.validate(rows, drawings, {"b": ["x"]})
        check.validate(rows, drawings, {"a": ["z"], "b": ["z"]})

    def test_do_not_average_repeated_cameras_into_different_buildings(self):
        records = [
            {"key": "a", "id": "x", "scores": [[0, 1, 0], [1, 0, 1]]},
            {"key": "b", "id": "x", "scores": [[1, 0, 2], [0, 1, 1]]},
            {"key": "b", "id": "y", "scores": None},
            {"key": "c", "id": "z", "scores": None},
        ]
        self.assertEqual(
            check.total(records),
            {
                "buildings": 2,
                "cameras": 1,
                "unscored": 2,
                "first": [1, 1, 2],
                "batch": [1, 1, 2],
            },
        )
