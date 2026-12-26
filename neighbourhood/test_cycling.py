import json
import unittest

import geopandas as gp
import shapely as sh

from neighbourhood import cycling as cycle
from neighbourhood import seam
from neighbourhood.area import MAP


class CyclingTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.routes, cls.stats = cycle.build()
        cls.by_id = {row["id"]: row for row in cls.routes}

    def test_clipped_lengths_and_dual_directions(self):
        data = gp.read_file(cycle.OUT / "reseau_cyclable.geojson").to_crs(2950)
        boundary = seam.view()
        edges = gp.clip(data[data.AVANCEMENT_CODE == "E"], boundary)
        self.assertAlmostEqual(sum(self.stats["metres"].values()), edges.union_all().length, delta=0.1)
        self.assertEqual(len({i for r in self.routes for i in r["ids"]}), len(edges))
        self.assertTrue(
            any(set(r["ids"]) == {21307, 20366} and r["direction"] == "both" for r in self.routes)
        )
        self.assertTrue(
            all(
                boundary.buffer(0.02).covers(
                    sh.LineString([(x + 295300, 5045000 - z) for x, z in r["points"]])
                )
                for r in self.routes
            )
        )

    def test_drolet(self):
        r = self.by_id[22336]
        self.assertEqual(
            (r["name"], r["kind"], r["direction"], r["season"]),
            ("Rue Drolet", "painted", "forward", "year-round"),
        )
        self.assertEqual(r["source"], "street-axis")
        self.assertEqual(r["side"], "right")
        self.assertNotEqual(r["points"], r["displayPoints"])

    def test_separated_and_offroad(self):
        r = self.by_id[25615]
        self.assertEqual(
            (r["name"], r["kind"], r["separator"]), ("Rue Saint-Denis", "protected", "Délinéateur")
        )
        p = self.by_id[27777]
        self.assertEqual((p["kind"], p["direction"]), ("offroad", "both"))
        self.assertEqual(p["points"], p["displayPoints"])

    def test_export(self):
        json.dumps(self.routes, allow_nan=False)
        for row in self.routes:
            self.assertTrue(row["name"])
            self.assertIn(row["side"], ["left", "right", "both", "unknown"])
            self.assertGreaterEqual(len(row["displayPoints"]), 2)

    def test_fallback_across_resegmented_road(self):
        for id_ in (37829, 37843):
            r = self.by_id[id_]
            self.assertEqual((r["name"], r["nameSource"]), ("Avenue Christophe-Colomb", "nearby"))
            self.assertEqual(r["points"], r["displayPoints"])
            self.assertEqual(r["direction"], "unknown")
        self.assertEqual(self.by_id[27777]["name"], "Route verte")

    def test_display_avoids_roof_interiors(self):
        roofs = gp.read_file(MAP, layer="roofs")
        for row in self.routes:
            path = sh.LineString([(x + 295300, 5045000 - z) for x, z in row["displayPoints"]])
            selected = roofs.iloc[roofs.sindex.query(path, predicate="intersects")]
            self.assertLess(selected.intersection(path).length.sum(), 1.0)

    def test_seasons(self):
        self.assertEqual(
            {r["id"] for r in self.routes if r["season"] == "seasonal"},
            {20367, 35766, 20368, 20369, 22396},
        )
