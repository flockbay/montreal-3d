import unittest

from neighbourhood.lots import (
    MAP,
    WORK,
    address_points,
    compatible,
    coverage,
    frontage,
    roof_units,
    sources,
    street_name,
    use,
)


class LotTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source, cls.parcels = sources(MAP, WORK)
        cls.rows = address_points(cls.source, MAP)
        cls.roofs = roof_units(cls.rows, MAP, cls.parcels)
        cls.fronts = frontage(cls.roofs, MAP, cls.parcels)

    def test_french_street_forms(self):
        self.assertEqual(
            street_name(
                {"GENERIQUE": "rue", "LIEN": "de l'", "SPECIFIQUE": "Église", "ORIENTATION": "X"}
            ),
            "rue de l'Église",
        )
        self.assertEqual(
            street_name({"GENERIQUE": "rue", "LIEN": None, "SPECIFIQUE": "Jarry", "ORIENTATION": "E"}),
            "rue Jarry Est",
        )

    def test_municipal_points(self):
        rows = self.rows
        row = next(r for r in rows if r["address"] == "7473–7477 rue Drolet")
        self.assertAlmostEqual(row["x"], 295402.15, delta=0.1)
        self.assertAlmostEqual(row["y"], 5044390.02, delta=0.1)
        self.assertTrue(4000 < len(rows) < 16000)

    def test_number_ranges(self):
        self.assertTrue(
            compatible("7473–7477 rue Drolet", "rue Drolet", "rue Drolet  (MTL)", "7475", "7475")
        )
        self.assertTrue(
            compatible(
                "120 rue Jarry Est", "rue Jarry Est", "rue Jarry Est  (ANJ+MTL+SLN)", "120", "124"
            )
        )
        self.assertFalse(
            compatible("7473–7477 rue Drolet", "rue Drolet", "rue Berri  (MTL)", "7475", "7475")
        )
        self.assertFalse(
            compatible("7473–7477 rue Drolet", "rue Drolet", "rue Drolet  (MTL)", "7474", "7474")
        )
        self.assertFalse(
            compatible("7473–7477 rue Drolet", "rue Drolet", "rue Drolet  (MTL)", "7479", "7479")
        )

    def test_land_use(self):
        self.assertEqual(
            [use(i) for i in (1000, 1921, 3019, 5010, 6812, 9100)],
            ["residential", "other", "industrial", "commercial", "public", "other"],
        )

    def test_municipal_roofs(self):
        roofs = self.roofs
        points = {r["address"]: r for samples in roofs.values() for r in samples}
        outside = {"address": "1 rue Example", "street": "rue Example", "x": 0, "y": 0}
        self.assertEqual(roof_units([outside], MAP, self.parcels), {})
        self.assertGreater(len(roofs), 2200)
        self.assertGreater(sum(r["year"] is not None for r in points.values()), 8000)
        house = points["7473–7477 rue Drolet"]
        self.assertEqual(
            (house["year"], house["floors"], house["units"], house["use"]), (1921, 3, 3, "residential")
        )
        condo = points["7479–7483 rue Drolet"]
        self.assertIsNone(condo["floors"])
        self.assertEqual(condo["units"], 3)
        for address in ("8638–8640 rue Foucher", "8632–8636 rue Foucher"):
            self.assertTrue(points[address]["matched"])
            self.assertIsNone(points[address]["units"])

    def test_coverage(self):
        totals = coverage(self.rows, self.roofs, self.fronts, MAP)
        self.assertEqual(totals["civic_points"], len(self.rows))
        self.assertGreater(totals["addressed_roof_area_fraction"], 0.95)
        self.assertLessEqual(totals["addressed_roof_area_fraction"], 1)
        self.assertLess(totals["points_with_front"], totals["addressed_points"])
        self.assertGreater(totals["segments"], totals["points_with_front"])
        self.assertEqual(
            sum(totals["missing_front_by_street"].values()),
            len(self.rows) - totals["points_with_front"],
        )

    def test_drolet_fronts(self):
        fronts = self.fronts
        self.assertGreater(sum(len(v) for v in fronts.values()), 7500)
        segments = set()
        for group in fronts.values():
            for f in group:
                key = (*f["a"], *f["b"])
                self.assertNotIn(key, segments)
                segments.add(key)
                x, y = f["a"]
                x1, y1 = f["b"]
                self.assertLess((x1 - x) * (f["y"] - y) - (y1 - y) * (f["x"] - x), 0)
        house = [f for f in fronts["50"] if f["address"] == "7473–7477 rue Drolet"]
        self.assertEqual(len(house), 1)
        f = house[0]
        self.assertGreater(f["a"][0], f["b"][0])
        self.assertLess(f["a"][1], f["b"][1])
        self.assertAlmostEqual(f["a"][0] - f["b"][0], 7.03, delta=0.15)
        self.assertTrue(1 < f["setback"] < 8)
        self.assertEqual(f["year"], 1921)


if __name__ == "__main__":
    unittest.main()
