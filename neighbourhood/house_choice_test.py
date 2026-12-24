import unittest

from neighbourhood.house_choice import settle


def verdict(closer, first=True, second=True):
    return {"closer": closer, "first": {"sound": first}, "second": {"sound": second}}


class ChoiceTest(unittest.TestCase):
    def test_the_drawing_with_more_votes_is_kept(self):
        self.assertEqual(settle([verdict("second"), verdict("same")]), ("second", True))
        self.assertEqual(settle([verdict("first"), verdict("first")]), ("first", True))

    def test_an_even_vote_goes_to_the_sounder_drawing_then_to_the_first(self):
        self.assertEqual(settle([verdict("first", first=False), verdict("second")])[0], "second")
        self.assertEqual(settle([verdict("first"), verdict("second")])[0], "first")

    def test_one_doubt_about_the_kept_drawing_is_enough_to_refuse_it(self):
        self.assertEqual(settle([verdict("second", second=False), verdict("second")]), ("second", False))


if __name__ == "__main__":
    unittest.main()
