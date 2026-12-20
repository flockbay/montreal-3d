import unittest

from neighbourhood.block_assembly_review import assess


class Review(unittest.TestCase):
    def test_does_not_double_count_or_penalize_occluded_regions(self):
        marks = [("door", 3.0, 4.0), ("window", 6.0, 4.0)]
        prediction = [("door", 3.0, 4.1), ("door", 6.1, 4.0), ("door", 1.0, 1.0)]
        result = assess(marks, prediction)
        self.assertEqual(result["found"], 1)
        self.assertEqual(result["wrong"], 1)
        self.assertEqual(result["unverified"], 1)
        self.assertAlmostEqual(result["distances"][0], 0.1)
