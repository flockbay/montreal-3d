import unittest

import shapely as sh

from neighbourhood.street_names import label, lines, rank


class StreetNames(unittest.TestCase):
    def test_labels_shorten_the_type_and_keep_the_name(self):
        self.assertEqual(label("avenue", "Avenue De Gaspé"), "Av. De Gaspé")
        self.assertEqual(label("boulevard", "Boulevard Crémazie Est"), "Boul. Crémazie Est")
        self.assertEqual(label("croissant", "Croissant Robert"), "Croissant Robert")
        self.assertEqual(label("chemin", "Chemin de la Côte-Sainte-Catherine"), "Ch. de la Côte-Sainte-Catherine")
        self.assertEqual(label("avenue", "1re Avenue"), "1re Av.")
        self.assertEqual(label("avenue", "10e Avenue Longue-Pointe"), "10e Av. Longue-Pointe")
        with self.assertRaises(ValueError):
            label("rue", "Avenue De Gaspé")

    def test_rank_follows_the_longest_class(self):
        self.assertEqual(rank([(0, 900), (7, 60)]), 0)
        self.assertEqual(rank([(0, 90), (6, 300), (7, 300)]), 2)

    def test_blocks_join_into_one_line(self):
        x, y = 295300, 5045000
        blocks = [
            sh.LineString([(x, y), (x + 50, y)]),
            sh.LineString([(x + 50, y), (x + 120, y)]),
        ]
        self.assertEqual(lines(blocks), [[[0, 0], [120, 0]]])


if __name__ == "__main__":
    unittest.main()
