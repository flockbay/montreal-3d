import os
import unittest

import numpy as np

from neighbourhood import kit_survey as survey


def points():
    def strip(l, r, z, d, h, kind):
        x, y = np.mgrid[l:r:0.2, z:d:0.2].reshape(2, -1)
        return np.column_stack([x, y, x * 0 + h + 60, x * 0 + kind])

    return np.vstack(
        [
            strip(0, 8, 5.2, 6.4, 0, 2),
            strip(0, 8, -5, -0.5, 11, 6),
            strip(0, 8, -0.5, 0.15, 12.2, 6),
            strip(2, 6, 0.4, 2.2, 10.3, 6),
            [4.3, -0.5, 83, 6],
            [4, 3, 76, 5],
        ]
    )


class Survey(unittest.TestCase):
    def test_separates_raised_front_flat_roof_and_lower_cover(self):
        fit = survey.measure(points(), 8, 5)
        self.assertAlmostEqual(fit["roof"], 11)
        self.assertAlmostEqual(fit["front"], 12.2)
        self.assertAlmostEqual(fit["cover"]["height"], 10.3)
        self.assertAlmostEqual(fit["cover"]["extent"], 2.1, delta=0.15)

    def test_no_extrapolation_when_returns_are_sparse(self):
        p = points()
        self.assertIsNone(survey.measure(p[p[:, 3] == 6], 8, 5))
        self.assertIsNone(survey.measure(p[p[:, 1] > -1], 8, 5))
        p = p[(p[:, 1] < 0.5) | (p[:, 1] > 4) | (abs(p[:, 0] - 4) < 0.4)]
        self.assertIsNone(survey.measure(p, 8, 5)["cover"])

    @unittest.skipUnless(os.environ.get("REPLAY_CROPS"), "requires survey tile")
    def test_two_sides_of_saint_denis_have_different_cover_returns(self):
        from neighbourhood import kit_access

        rows = kit_access.inputs()[0]
        profiles = survey.survey([rows[k]["face"] for k in ("front-178", "front-181")])
        self.assertIsNone(profiles[rows["front-178"]["name"]]["cover"])
        other = profiles[rows["front-181"]["name"]]
        self.assertGreater(other["front"], other["roof"] + 0.6)
        self.assertAlmostEqual(other["cover"]["extent"], 2.1, delta=0.15)
