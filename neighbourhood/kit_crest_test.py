import unittest

from neighbourhood import kit_crest


class CrestTests(unittest.TestCase):
    def test_shared_camera_is_not_corroboration(self):
        p = {
            "base": -400,
            "center": 570,
            "span": 242,
            "rise": 109,
            "shape": "ogee",
            "spring": 29,
        }
        pairs = {(0, 1): p, (0, 2): p, (0, 3): p}
        self.assertIsNone(kit_crest.vote(pairs))
        pairs[(2, 3)] = p | {"shape": "gable", "rise": 118}
        self.assertEqual(kit_crest.vote(pairs), p)
        pairs[(1, 2)] = p | {"center": 740}
        self.assertIsNone(kit_crest.vote(pairs))
