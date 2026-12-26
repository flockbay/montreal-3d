import unittest

import numpy as np
import shapely as sh

from neighbourhood.newer import missing, storeys, told


class Newer(unittest.TestCase):
    roofs = np.array([sh.box(0, 0, 10, 10), sh.box(20, 0, 30, 10)], object)

    def test_a_house_that_the_city_does_not_have_is_added(self):
        found = [sh.box(1, 1, 9, 9), sh.box(40, 0, 50, 12), sh.box(28, 0, 34, 10)]
        self.assertEqual(list(missing(found, self.roofs, [])), [False, True, False])

    def test_a_house_that_a_street_runs_through_is_not(self):
        self.assertEqual(list(missing([sh.box(40, 0, 60, 12)], self.roofs, [sh.box(45, -50, 55, 50)])), [False])

    def test_what_is_smaller_than_a_shed_is_not(self):
        self.assertEqual(list(missing([sh.box(40, 0, 43, 3)], self.roofs, [])), [False])

    def test_the_part_of_a_new_house_that_lies_over_an_old_roof_is_cut_away(self):
        found = np.array([sh.box(28, 0, 50, 10)], object)
        self.assertEqual(list(missing(found, self.roofs, [])), [True])


class Heights(unittest.TestCase):
    def test_a_height_or_storeys_on_the_map_are_taken(self):
        self.assertEqual(told({"height": "12.5 m"}), 12.5)
        self.assertAlmostEqual(told({"building:levels": "3"}), 10.1)
        self.assertTrue(np.isnan(told({"building": "yes", "height": "tall"})))

    def test_a_house_newer_than_the_survey_takes_its_storeys_from_the_roll(self):
        # A tower stands where the survey saw a shop.
        self.assertAlmostEqual(storeys(4.0, 2019, 8), 25.6)
        # What the survey saw is the house itself.
        self.assertEqual(storeys(9.4, 2019, 3), 9.4)
        self.assertEqual(storeys(4.0, 1950, 8), 4.0)
        self.assertEqual(storeys(4.0, 2019, 0), 4.0)


if __name__ == "__main__":
    unittest.main()
