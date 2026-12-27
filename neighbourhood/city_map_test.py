import csv
import io
import json
import tempfile
import unittest
import zipfile
from pathlib import Path

import numpy as np
import shapely as sh
from pyproj import Transformer

from neighbourhood import city_map

TO_METRES = Transformer.from_crs(4326, 2950, always_xy=True)
TO_DEGREES = Transformer.from_crs(2950, 4326, always_xy=True)


def table(rows):
    out = io.StringIO()
    writer = csv.DictWriter(out, rows[0].keys())
    writer.writeheader()
    writer.writerows(rows)
    return out.getvalue()


class CityMapTest(unittest.TestCase):
    def test_a_line_is_told_by_its_first_place_and_the_steps_from_there(self):
        self.assertEqual(city_map.flat(sh.LineString([(10, 20), (10, 21), (110, 20), (110, 80)]), 2), [10, 20, 100, 0, 0, 60])
        self.assertIsNone(city_map.flat(sh.LineString([(0, 0), (0.1, 0)]), 2))

    def test_small_ponds_are_left_out_and_islands_stay(self):
        lake = sh.Polygon(sh.box(0, 0, 400, 400).exterior, [sh.box(100, 100, 300, 300).exterior, sh.box(10, 10, 12, 12).exterior])
        found = city_map.areas([lake, sh.box(600, 0, 610, 10)], 6000, sh.box(-9e3, -9e3, 9e3, 9e3))
        self.assertEqual([len(rings) for rings in found], [2])

    def test_stations_get_their_accents_back(self):
        for told, name in [("STATION  DU PARC", "Du Parc"), ("STATION BERRI-UQAM", "Berri-UQAM"), ("STATION CÔTE-VERTU", "Côte-Vertu"), ("STATION IBERVILLE", "D’Iberville"), ("STATION JARRY", "Jarry")]:
            self.assertEqual(city_map.station(told), name)

    def test_a_rare_detour_is_no_way_of_a_line(self):
        lon, lat = TO_DEGREES.transform(np.array([295300, 295800, 295800]), np.array([5045000, 5045000, 5044600]))
        point = lambda shape, k: {"shape_id": shape, "shape_pt_lat": lat[k], "shape_pt_lon": lon[k], "shape_pt_sequence": k + 1}
        trip = lambda k, shape: {"route_id": "30", "direction_id": "0", "trip_headsign": "Nord", "shape_id": shape, "trip_id": k}
        with tempfile.TemporaryDirectory() as folder:
            archive = Path(folder) / "gtfs.zip"
            with zipfile.ZipFile(archive, "w") as z:
                z.writestr("routes.txt", table([{"route_id": "30", "route_type": "3", "route_color": "009EE0"}]))
                z.writestr("trips.txt", table([trip(k, "usual") for k in range(60)] + [trip(99, "detour")]))
                z.writestr("shapes.txt", table([point("usual", k) for k in (0, 2, 1)] + [point("detour", k) for k in (0, 1)]))
            ways = list(city_map.Timetable(archive, TO_METRES).ways("3"))
        self.assertEqual(ways, [("30", "#009ee0", "Nord", [0, 0, 500, 0, 0, 400])])


if __name__ == "__main__":
    unittest.main()
