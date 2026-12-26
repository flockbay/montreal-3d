import unittest

from neighbourhood.city import named, words

TITLES = [
    ("Modèle numérique de terrain (MNT) 2015 - arrondissement Rosemont–La-Petite-Patrie", "XML"),
    ("Modèle numérique de terrain (MNT) 2015 - arrondissement Rosemont-La-Petite-Patrie - CityGML ", "GML"),
    ("Modèle numérique de terrain (MNT) 2015 - arrondissement Villeray-St-Michel-Parc-Extension - CityGML ", "GML"),
    ("Modèle numérique de terrain (MNT) 2009 - arrondissement Rosemont–La-Petite-Patrie", "DXF"),
]
FILES = [{"name": n, "format": f} for n, f in TITLES]


class Boroughs(unittest.TestCase):
    def test_spellings_of_a_borough_are_the_same_place(self):
        self.assertEqual(words("Rosemont–La Petite-Patrie"), words("Rosemont–Petite-Patrie"))
        self.assertEqual(words("Villeray–Saint-Michel–Parc-Extension"), words("Villeray-St-Michel-Parc-Extension"))
        self.assertEqual(words("Montréal-Nord"), {"montreal", "nord"})

    def test_year_and_format_pick_one_file(self):
        self.assertEqual(named(FILES, "Rosemont–La Petite-Patrie", "2015", "XML"), FILES[:1])
        self.assertEqual(named(FILES, "Villeray–Saint-Michel–Parc-Extension", "2015", "GML"), FILES[2:3])


if __name__ == "__main__":
    unittest.main()
