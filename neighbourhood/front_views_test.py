import json
import unittest

from neighbourhood import area
from neighbourhood import front_views as views

NAMES = {"7407–7413 avenue De Chateaubriand", "7414 avenue De Chateaubriand", "7411 rue Saint-Denis", "7411 rue Saint-Dominique"}


def photo(key, lon, **more):
    return {
        "id": key, "lat": 45.5392, "lon": lon, "captured_at": "1738000000123", "camera_type": "spherical", "sequence": "s",
        "creator": json.dumps({"username": "someone"}), "computed_compass_angle": "90", "computed_rotation": "[1.2, 1.2, 1.2]",
        "geometry": json.dumps({"coordinates": [lon, 45.5392]}), **more,
    }


class Address(unittest.TestCase):
    def test_finds_a_number_inside_a_range_on_its_side_of_the_street(self):
        self.assertEqual(views.named("7409 avenue de chateaubriand", NAMES), ["7407–7413 avenue De Chateaubriand"])
        self.assertEqual(views.named("7410 de Chateaubriand", NAMES), [])

    def test_reads_a_street_without_its_kind_or_accents(self):
        self.assertEqual(views.named("7411 saint-denis", NAMES), ["7411 rue Saint-Denis"])

    def test_gives_every_street_that_fits(self):
        self.assertEqual(len(views.named("7411 saint", NAMES)), 2)


class Wall(unittest.TestCase):
    def setUp(self):
        # A wall of ten metres along a street that runs north, seen from the west: its left end lies north.
        x, y = -73.6200, 45.5392
        self.wall = views.between((y + 5 / 111_200, x), (y - 5 / 111_200, x), 8)

    def test_runs_from_the_right_end_to_the_left_one(self):
        self.assertAlmostEqual(self.wall["width"], 10, delta=0.1)
        self.assertGreater(self.wall["a"][1], self.wall["b"][1])

    def test_sees_the_cameras_on_the_street_side_only(self):
        records = {"west": photo("west", -73.62013), "east": photo("east", -73.61987)}
        self.assertEqual([c["id"] for c in views.facing(self.wall, records)], ["west"])

    def test_looks_from_further_away_at_a_large_front(self):
        records = {"far": photo("far", -73.6206)}
        self.assertEqual(views.facing(self.wall, records), [])
        self.assertEqual(len(views.facing({**self.wall, "height": 40}, records)), 1)

    def test_leaves_out_cameras_behind_another_building(self):
        x, y = (self.wall["a"][0] + self.wall["b"][0]) / 2, (self.wall["a"][1] + self.wall["b"][1]) / 2
        shed = {"rings": [[[x - 8, y - 9], [x - 5, y - 9], [x - 5, y + 9], [x - 8, y + 9]]]}
        records = {"west": photo("west", -73.62013)}
        self.assertEqual(views.facing(self.wall, records, [shed]), [])

    def test_does_not_hide_a_wall_behind_its_own_building(self):
        x, y = (self.wall["a"][0] + self.wall["b"][0]) / 2, (self.wall["a"][1] + self.wall["b"][1]) / 2
        church = {"rings": [[[x - 2, y - 6], [x + 20, y - 6], [x + 20, y + 6], [x - 2, y + 6]]]}
        self.assertEqual(len(views.facing(self.wall, {"west": photo("west", -73.62013)}, [church])), 1)

    def test_does_not_see_a_front_through_its_own_building(self):
        x, y = (self.wall["a"][0] + self.wall["b"][0]) / 2, (self.wall["a"][1] + self.wall["b"][1]) / 2
        house = {"rings": [[[x - 9, y - 6], [x, y - 6], [x, y + 6], [x - 9, y + 6]]]}
        self.assertEqual(views.facing(self.wall, {"west": photo("west", -73.62013)}, [house]), [])

    def test_goes_back_to_the_same_place_on_the_globe(self):
        lat, lon = views.globe(self.wall)
        self.assertAlmostEqual(lat, 45.5392, places=5)
        self.assertAlmostEqual(lon, -73.6200, places=5)


class Neighbourhoods(unittest.TestCase):
    def test_brings_the_walls_of_every_neighbourhood_to_one_origin(self):
        other = next(a for a in area.AREAS.values() if a["slug"] == "petite-patrie")
        building = {"rings": [[[0, 0], [1, 0], [1, 1]]], "faces": [{"a": [0, 0], "b": [1, 0]}]}
        views.moved(building, other)
        east, south = other["origin"][0] - area.E, area.N - other["origin"][1]
        self.assertEqual(building["faces"][0]["b"], [1 + east, south])
        self.assertEqual(building["rings"][0][0], [east, south])


if __name__ == "__main__":
    unittest.main()
