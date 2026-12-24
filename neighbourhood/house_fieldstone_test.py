import unittest

from neighbourhood.house_fieldstone import renamed


class FieldstoneTest(unittest.TestCase):
    def test_only_rough_stone_becomes_fieldstone(self):
        first = {"wall": "rough_brick", "lower_wall": "rough_stone", "foundation": "stucco"}
        again = {"main_wall": "fieldstone", "lower_wall": "fieldstone", "foundation": "none", "sure": True}
        self.assertEqual(renamed(first, again), {"main_wall": "rough_brick", "lower_wall": "fieldstone", "foundation": "stucco"})
        self.assertEqual(renamed(first, {**again, "lower_wall": "cut_stone"})["lower_wall"], "rough_stone")


if __name__ == "__main__":
    unittest.main()
