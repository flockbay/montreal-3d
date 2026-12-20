import unittest

from neighbourhood import transfer


class CatalogueTransfer(unittest.TestCase):
    def test_targets_have_independent_municipal_labels_and_both_opening_types(self):
        rows = transfer.drolet()
        self.assertEqual(len(rows), len({r.address for r in rows}))
        self.assertGreaterEqual(len(rows), 40)
        for row in rows:
            self.assertGreater(row.floors, 0)
            self.assertGreater(min(row.counts), 0)
            self.assertEqual(int(row.address[:4]) % 2, int(row.side == "odd"))

    def test_no_donor_comes_from_target_side(self):
        rows = transfer.drolet()
        for row in rows:
            for fields in transfer.GROUPS.values():
                donor = transfer.choose(row, rows, fields)
                self.assertNotEqual(row.side, donor.side)
                self.assertNotEqual(row.address, donor.address)

    def test_unknown_type_uses_opposite_side_default(self):
        rows = transfer.drolet()
        target = next(r for r in rows if r.floors == 4)
        self.assertEqual(
            transfer.choose(target, rows, ("floors",)),
            transfer.choose(target, rows, ()),
        )

    def test_scores_cover_both_directions(self):
        rows = transfer.drolet()
        for fields in transfer.GROUPS.values():
            result = transfer.score(rows, fields)
            self.assertEqual(result["n"], len(rows))
            self.assertEqual(result["exact"], sum(result["exact_by_side"].values()))
            self.assertEqual(set(result["exact_by_side"]), {"odd", "even"})
