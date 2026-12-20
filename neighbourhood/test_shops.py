import unittest

from neighbourhood import shops


class ShopTests(unittest.TestCase):
    def test_civic_number_street_side_and_orientation(self):
        self.assertTrue(
            shops.contains("7493–7495 rue Saint-Denis", "7495 rue Saint-Denis")
        )
        self.assertTrue(shops.contains("302–310 rue Faillon Est", "304 rue Faillon E"))
        self.assertFalse(shops.contains("302–310 rue Faillon Est", "305 rue Faillon E"))
        self.assertFalse(shops.contains("302–310 rue Faillon Est", "304 rue Faillon O"))
        self.assertFalse(
            shops.contains("302–310 rue Faillon Est", "1304 rue Faillon E")
        )

    def test_registry_and_photo(self):
        report = shops.compile_shops()
        records = report["stores"]
        self.assertGreater(len(records), 500)
        self.assertFalse(any(s["name"] == "VACANT" for s in records))
        self.assertFalse(any(s["address"] == "319 rue De Castelnau E" for s in records))
        self.assertEqual(len(records), len({s["key"] for s in records}))
        post = next(r for r in records if r["address"] == "7468 rue Drolet")
        self.assertEqual(post["roof"], 44)
        self.assertEqual(post["style"], "plaque")
        self.assertEqual(post["name"], "Postes Canada")
        self.assertTrue(5 < shops.distance(post["a"], post["b"]) < 9)
        self.assertTrue(shops.distance(post["a"], [81.95, 629.37]) < 0.5)
        self.assertEqual(report["total"], 1054)
        self.assertEqual(report["vacant"], 128)

    def test_filtered_slots_unique(self):
        result = shops.compile_shops()
        used = set()
        for s in result["stores"]:
            self.assertGreaterEqual(shops.distance(s["a"], s["b"]), 2)
            segment = (s["roof"], *s["a"], *s["b"])
            self.assertNotIn(segment, used)
            used.add(segment)

    def test_contradictory_operators_and_corroborated_spelling(self):
        shops_by_address = {s["address"]: s for s in shops.compile_shops()["stores"]}
        self.assertEqual(
            shops_by_address["220 rue Villeray"]["name"], "La Courtepointe"
        )
        self.assertFalse(shops_by_address["220 rue Villeray"]["previous"])
        self.assertEqual(shops_by_address["7331 avenue Henri-Julien"]["name"], "Berto")
        self.assertTrue(shops_by_address["7331 avenue Henri-Julien"]["food"])
        self.assertEqual(shops_by_address["7659 rue Saint-Denis"]["name"], "Huis Clos")

    def test_two_bays_one_fascia(self):
        rows = [
            r for r in shops.compile_shops()["stores"] if "daou" in r["name"].lower()
        ]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["address"], "519 rue Faillon E")
        self.assertEqual(rows[0]["style"], "raised")
        self.assertTrue(12 < shops.distance(rows[0]["a"], rows[0]["b"]) < 14)
