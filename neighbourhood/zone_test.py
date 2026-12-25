import unittest

import shapely as sh

from neighbourhood.zone import outline


def street(ax, az, bx, bz, half=6):
    return sh.LineString([(ax, az), (bx, bz)]).buffer(half, cap_style="flat")


class Zone(unittest.TestCase):
    # A square of 400 m whose boundary runs along the middle of four streets.
    boundary = sh.box(0, 0, 400, 400)
    corners = [(0, 0), (400, 0), (400, 400), (0, 400), (0, 0)]
    edges = [street(*a, *b) for a, b in zip(corners, corners[1:])]

    def test_follows_the_far_kerb_of_the_streets_at_the_edge(self):
        zone = outline(self.boundary, self.edges, [], [])
        self.assertTrue(zone.exterior.is_simple)
        for x, z in [(200, -5), (405, 200), (200, 405), (-5, 200)]:
            self.assertTrue(zone.contains(sh.Point(x, z)))
        for x, z in [(200, -9), (409, 200), (200, 409), (-9, 200)]:
            self.assertFalse(zone.contains(sh.Point(x, z)))

    def test_crosses_the_median_of_a_street_in_two_halves(self):
        far = street(0, -14, 400, -14, 4)
        zone = outline(self.boundary, [*self.edges, far], [], [])
        self.assertTrue(zone.contains(sh.Point(200, -17)))

    def test_leaves_out_the_stumps_of_side_streets(self):
        plain = outline(self.boundary, self.edges, [], [])
        stump = outline(self.boundary, [*self.edges, street(200, 0, 200, -25)], [], [])
        self.assertLess(plain.symmetric_difference(stump).area, 1)

    def test_goes_around_a_building_that_stands_in_its_way(self):
        shop, own = sh.box(180, -20, 220, -5), sh.box(300, 390, 330, 410)
        line = outline(self.boundary, self.edges, [own], [shop])
        self.assertGreater(line.exterior.distance(shop), 0.5)
        self.assertGreater(line.exterior.distance(own), 0.5)
        self.assertFalse(line.intersects(shop))
        self.assertTrue(line.contains(own))

    def test_a_raised_road_along_the_edge_stays_whole(self):
        deck = street(-50, -14, 450, -14, 7)
        line = outline(self.boundary, self.edges, [], [], [deck]).exterior
        self.assertLess(line.intersection(deck).length, 70)

    def test_a_boundary_without_a_street_is_the_outline_itself(self):
        zone = outline(self.boundary, [], [], [])
        self.assertLess(zone.exterior.hausdorff_distance(self.boundary.exterior), 1.5)


if __name__ == "__main__":
    unittest.main()
