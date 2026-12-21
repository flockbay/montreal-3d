import unittest
from neighbourhood.avenue_comparison import comparisons


class Comparison(unittest.TestCase):
    def test_private_pairs_have_valid_earlier_vote_and_final_cameras(self):
        rows = comparisons()
        self.assertEqual(len(rows), 53)
        shop = next(row for row in rows if row["stop"] == 98)
        self.assertEqual(len(shop["images"]), 2)
        self.assertEqual([row["stop"] for row in rows], list(range(47, 100)))
        self.assertEqual(sum(r["verdict"] == "Municipal model" for r in rows), 50)
        self.assertEqual(sum(r["verdict"] == "Unclear" for r in rows), 3)
        self.assertEqual(sum(bool(r["overlap"]) for r in rows), 5)
        for r in rows:
            self.assertNotEqual(r["old"], r["city"])
            for path in [r["old"], r["city"], *r["images"]]:
                self.assertTrue(path.startswith("file:///"))

    def test_full_review_links_all_working_angles(self):
        row = next(r for r in comparisons() if r["name"].startswith("7469"))
        self.assertGreater(len(row["angles"]), 10)
        self.assertTrue(all("2951994478288243" not in uri for uri in row["angles"]))
