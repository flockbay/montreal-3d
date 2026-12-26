import csv
import json
import unittest

import numpy as np
import shapely as sh

from neighbourhood import quarters
from neighbourhood.quarters import FIT, STRIP, among_homes, cut, entry, fits, merged, outlines


def grid(west, south, east, north, turn, wide=100, deep=250):
    """The centre lines of a town whose streets are turned by so many degrees."""
    lines = [sh.LineString([(x, -9000), (x, 9000)]) for x in range(-9000, 9001, wide)]
    lines += [sh.LineString([(-9000, y), (9000, y)]) for y in range(-9000, 9001, deep)]
    middle = ((west + east) / 2, (south + north) / 2)
    return [sh.affinity.translate(sh.affinity.rotate(line, turn, (0, 0)), *middle) for line in lines]


class Cut(unittest.TestCase):
    def test_a_quarter_that_fits_on_a_map_stays_whole(self):
        quarter = sh.box(0, 0, 3000, 3000)
        self.assertEqual(cut(quarter, grid(0, 0, 3000, 3000, 30)), [quarter])

    def test_a_larger_one_falls_into_the_fewest_parts_that_fit(self):
        for size, parts in (((5000, 3000), 2), ((3000, 6000), 2), ((9000, 3000), 3)):
            quarter = sh.box(0, 0, *size)
            found = cut(quarter, grid(0, 0, *size, 0))
            self.assertEqual(len(found), parts)
            self.assertTrue(all(map(fits, found)))

    def test_the_parts_cover_the_quarter_once(self):
        quarter = sh.affinity.rotate(sh.box(0, 0, 5200, 2200), 33)
        found = cut(quarter, grid(0, 0, 5200, 2200, 33))
        self.assertAlmostEqual(sum(p.area for p in found) / quarter.area, 1, 6)
        self.assertLess(found[0].intersection(found[1]).area, 1)
        self.assertLess(sh.symmetric_difference(sh.union_all(found), quarter).area, 20)
        self.assertTrue(all(p.geom_type == "Polygon" for p in found))

    def test_the_edge_between_two_parts_runs_along_streets(self):
        quarter = sh.affinity.rotate(sh.box(0, 0, 5200, 2200), 33)
        streets = grid(0, 0, 5200, 2200, 33)
        first, second = cut(quarter, streets)
        edge = first.boundary.intersection(second.boundary)
        self.assertGreater(edge.length, 1800)
        self.assertLess(edge.difference(sh.union_all(streets).buffer(0.01)).length, 1)
        # One street, not a stair of corners.
        self.assertLess(edge.length, 2600)

    def test_a_field_without_streets_is_cut_too(self):
        found = cut(sh.box(0, 0, 5000, 2000), [])
        self.assertEqual(len(found), 2)
        self.assertTrue(all(map(fits, found)))


    def test_a_quarter_of_islands_is_cut_and_loses_none(self):
        quarter = sh.union_all([sh.box(0, 0, 9000, 2500), sh.box(9500, 0, 9900, 300), sh.box(-900, 1000, -500, 1300)])
        found = cut(quarter, grid(0, 0, 9000, 2500, 0))
        self.assertTrue(all(map(fits, found)))
        self.assertLess(sh.symmetric_difference(sh.union_all(found), quarter).area, 20)


    def test_small_parts_join_a_neighbour_where_both_fit_on_one_map(self):
        rows = [sh.box(0, 0, 100, 1000), sh.box(100, 0, 3000, 1000), sh.box(3000, 0, 6000, 1000)]
        self.assertEqual(sorted(round(p.area) for p in merged(rows)), [3_000_000, 3_000_000])


class City(unittest.TestCase):
    def test_every_part_of_the_city_fits_on_a_map_with_a_strip_of_its_neighbours(self):
        for name, shape in outlines().items():
            self.assertTrue(fits(shape), name)
        self.assertEqual((FIT[0] + 2 * STRIP, FIT[1] + 2 * STRIP), (4096, 3584))

    def test_the_parts_together_are_the_quarters_of_the_city(self):
        whole = quarters.whole()
        for name, shape in whole.items():
            parts = [p for n, p in outlines().items() if n == name or n.rpartition(" ")[0] == name]
            self.assertLess(sh.symmetric_difference(sh.union_all(parts), shape).area, 20, name)
            self.assertAlmostEqual(sum(p.area for p in parts), shape.area, delta=20)

    def test_an_entry_of_the_list_is_worked_out_from_the_outline(self):
        found = entry("Parc-Extension", [outlines()["Parc-Extension"].representative_point().buffer(5).boundary])
        x0, y0, x1, y1 = outlines()["Parc-Extension"].bounds
        east, north = found["origin"]
        # Every map shares one lattice of 8 m.
        self.assertEqual(((east - 295300) % 8, (north - 5045000) % 8), (0, 0))
        self.assertTrue(east - 2048 + STRIP - 8 <= x0 and x1 <= east + 2048 - STRIP + 8)
        self.assertTrue(north - 1792 + STRIP - 8 <= y0 and y1 <= north + 1792 - STRIP + 8)
        self.assertEqual((found["slug"], found["base"]), ("parc-extension", "/areas/parc-extension"))
        self.assertIn("Villeray-Saint-Michel-Parc-Extension", found["boroughs"])
        self.assertNotIn("Verdun", found["boroughs"])
        json.dumps(found)

    def test_a_visit_begins_among_homes_and_not_in_a_quarry(self):
        town = [line for x in range(0, 3000, 100) for y in range(0, 3000, 100) for line in [sh.LineString([(x, y), (x + 80, y)])] if not (700 < x < 2300 and 700 < y < 2300)]
        begins = among_homes(sh.box(0, 0, 3000, 3000), town)
        self.assertGreater(begins.distance(sh.Point(1500, 1500)), 750)
        self.assertLess(begins.distance(sh.Point(1500, 1500)), 1300)

    def test_boroughs_are_written_as_the_list_of_street_works_writes_them(self):
        with open(quarters.CITY / "works/summer/permits.csv", encoding="utf-8-sig") as rows:
            written = {row["boroughid"] for row in csv.DictReader(rows)}
        for name in ("Rosemont 2", "Le Plateau-Mont-Royal 1", "Ahuntsic 3", "Côte-des-Neiges 1"):
            self.assertLessEqual(set(entry(name, [outlines()[name].representative_point().buffer(5).boundary])["boroughs"]), written)


if __name__ == "__main__":
    unittest.main()
