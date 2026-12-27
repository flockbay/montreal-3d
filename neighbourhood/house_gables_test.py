import unittest

import numpy as np

from neighbourhood import house_gables as hg


class HouseGablesTest(unittest.TestCase):
    def test_marks_on_the_crop_return_to_the_photo(self):
        edges = dict(left=300, right=700, roof=200, ground=900)
        shown, back = hg.crop(np.zeros((1000, 1200, 3), np.uint8), edges)
        scale = shown.shape[1] / (400 * 1.36)
        for x, y in ((300, 0), (512, 333)):
            found = back([(x - 228) * scale, y * scale])
            self.assertAlmostEqual(found[0], x, delta=0.6)
            self.assertAlmostEqual(found[1], y, delta=0.6)

    def test_crop_reaches_a_low_porch(self):
        edges = dict(left=300, right=700, roof=200, ground=900)
        porch = dict(left=400, right=600, top=700)
        shown, back = hg.crop(np.zeros((1000, 1200, 3), np.uint8), edges, [porch])
        self.assertGreater(back([0, shown.shape[0]])[1], 850)

    def test_only_homes_with_something_pointed_are_measured(self):
        trim = dict(roofline=dict(raised=[dict(shape="step")]), covers=[dict(kind="flat")])
        self.assertFalse(hg.pointed(dict(trim=trim)))
        self.assertTrue(hg.pointed(dict(trim={**trim, "covers": [dict(kind="gable")]})))
        self.assertTrue(hg.pointed(dict(trim=trim, site=dict(roof=dict(kind="gable_to_street")))))
        attic = dict(trim=trim, edges=dict(roof=300), openings=[dict(box=[100, 180, 160, 260])])
        self.assertTrue(hg.pointed(attic))
        self.assertFalse(hg.pointed({**attic, "openings": [dict(box=[100, 280, 160, 400])]}))


if __name__ == "__main__":
    unittest.main()
