import gzip
import json
import unittest

from neighbourhood import shops


class SignSurvey(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.report = shops.compile_shops()

    def test_conflicting_names_remain_separate_from_published_shops(self):
        disputed = self.report["conflicts"]
        self.assertEqual(len(disputed), 68)
        self.assertTrue(all(r["operators"] and r["name"] for r in disputed))
        before = json.loads(gzip.decompress((shops.OUT / "shops.bin").read_bytes()))
        self.assertEqual(self.report["stores"], before)
        self.assertFalse({r["key"] for r in disputed} & {r["key"] for r in before})

    def test_shared_words_lower_priority_without_authorizing_publication(self):
        from neighbourhood.field_route import shared_words

        self.assertEqual(
            shared_words("Café Ferlucci", ["FERLUCCI COFFEE SHOP"]), ["ferlucci"]
        )
        self.assertFalse(shared_words("Café Platinum", ["CAFE BATHA INC."]))
        self.assertFalse(shared_words("Dépanneur Provisoir", ["DEPANNEUR XUAN"]))

    def test_walk_stays_on_one_street_and_covers_distinct_addresses(self):
        from neighbourhood.field_route import routes

        choices = routes(self.report["conflicts"], limit=250)
        self.assertTrue(choices)
        for route in choices:
            stops = route["stops"]
            self.assertGreaterEqual(len(stops), 2)
            self.assertEqual(len({shops.civic(s["address"])[2] for s in stops}), 1)
            numbers = [shops.civic(s["address"])[0] for s in stops]
            self.assertEqual(numbers, sorted(set(numbers)))
            self.assertEqual(len({n % 2 for n in numbers}), 1)
            self.assertLessEqual(route["span"], 250)
            self.assertGreater(route["span"], 0)
        self.assertGreaterEqual(len(choices[0]["stops"]), 3)
        self.assertGreaterEqual(choices[0]["priority"], 3)
        self.assertEqual(choices[0]["priority"], max(r["priority"] for r in choices))
