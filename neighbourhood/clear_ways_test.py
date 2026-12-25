import unittest

import shapely as sh

from neighbourhood import clear_ways as c

# A street that runs from the south-west to the north-east, as De Castelnau does.
U, V = (0.53, -0.85), (-0.85, -0.53)


def at(along, north):
    return [along * U[0] + north * V[0], along * U[1] + north * V[1]]


def band(a, b, near, far):
    return [[at(a, near), at(b, near), at(b, far), at(a, far)]]


def town(**extra):
    district = dict(
        road=[band(-60, 60, -6, 6)], junction=[], walk=[band(-60, 60, 6, 9), band(-60, 60, -9, -6)],
        buildings=[dict(rings=band(-60, 60, 11, 25))], trees=[], benches=[], stats={},
    )
    life = {k: [] for k in ("islands", "gaps", "paint", "drains", "holes", "cars", "bollards", "racks", "poles")}
    life |= {k: [] for k in c.FURNITURE}
    life["axes"] = [[[at(-60, 0), at(60, 0)], 6, 6, 1, 119, 0, 0]]
    return district, life | extra


def record(side="N", away="2", spot="TRottoir"):
    return dict(Rue_cote=side, Distance_pave=away, Emplacement=spot)


class ClearWaysTests(unittest.TestCase):
    def north(self, p):
        return p.x * V[0] + p.y * V[1]

    def test_a_tree_on_the_road_goes_where_its_record_says(self):
        ways = c.Ways(*town())
        for side, sign in (("N", 1), ("S", -1)):
            p = sh.Point(at(10, 1.1))
            self.assertEqual(ways.bad(p), "lane")
            q = c.place_tree(p, record(side), ways)
            self.assertAlmostEqual(self.north(q) * sign, 8, delta=0.15)
            self.assertAlmostEqual(q.x * U[0] + q.y * U[1], 10, delta=0.3)
            self.assertIsNone(ways.bad(q))

    def test_what_stands_well_stays(self):
        ways = c.Ways(*town())
        self.assertIsNone(ways.bad(sh.Point(at(0, 7))))

    def test_a_tree_on_an_island_stays(self):
        district, life = town(islands=[band(-10, 10, 3.6, 5.6) + band(-9, 9, 4, 5.2)])
        ways = c.Ways(district, life)
        self.assertIsNone(ways.bad(sh.Point(at(0, 4.6))))
        q = c.place_tree(sh.Point(at(0, 5.8)), record(spot="Terre-plein"), ways)
        self.assertTrue(ways.islands.contains(q))

    def test_a_planted_hole_in_the_road_is_an_island(self):
        life = town(gaps=[band(0, 6, 3.6, 5.6), band(20, 26, 3.6, 5.6)], cars=[[*at(3, 4.6), 0, 0, 0, 0]])[1]
        tree = [round(v, 1) for v in at(7, 4.6)]
        raised = c.raise_islands(life, [tree], {c.key(*tree): record(spot="Terre-plein Aménagé")}, sh.LineString())
        self.assertEqual((len(raised), len(life["gaps"]), len(life["islands"]), life["cars"]), (1, 1, 1, []))
        self.assertGreater(len(life["islands"][0]), 1)

    def test_a_platform_joins_the_island_that_it_reaches_into(self):
        life = town(gaps=[band(0, 8, 3.6, 5.6)], islands=[band(6, 14, 3.6, 5.6)])[1]
        tree = [round(v, 1) for v in at(2, 4.6)]
        c.raise_islands(life, [tree], {c.key(*tree): record(spot="Terre-plein Aménagé")}, sh.LineString())
        self.assertEqual((len(life["gaps"]), len(life["islands"])), (0, 1))
        self.assertGreater(c.whole(life["islands"]).area, 25)

    def test_a_tree_goes_to_a_drawn_island_before_a_hole(self):
        life = town(gaps=[band(0, 6, 3.6, 5.6)], islands=[band(8, 14, 3.6, 5.6)])[1]
        tree = [round(v, 1) for v in at(7.5, 4.6)]
        found = c.raise_islands(life, [tree], {c.key(*tree): record(spot="Terre-plein Aménagé")}, sh.LineString())
        self.assertEqual((found, len(life["gaps"])), ([], 1))

    def test_a_tree_deep_in_a_building_is_left_out(self):
        district, life = town()
        district["buildings"] = [dict(rings=band(-60, 60, 11, 60))]
        ways = c.Ways(district, life)
        self.assertIsNone(c.place_tree(sh.Point(at(0, 40)), None, ways))

    def test_furniture_moves_to_the_sidewalk(self):
        ways = c.Ways(*town())
        kept, moved, out = c.clear_furniture([[*at(0, 5), 1.2, 1], [*at(0, 6.5), 0, 0]], 0.45, ways)
        self.assertEqual((len(kept), len(moved), len(out)), (2, 1, 0))
        self.assertAlmostEqual(self.north(sh.Point(kept[0][:2])), 6.45, delta=0.03)
        self.assertEqual(kept[0][2:], [1.2, 1])

    def test_lanes_lie_to_the_right_of_the_axis(self):
        line = c.lane([[[0, 0], [100, 0]], 6, 6, 0, 100, 0, 0], 2)
        self.assertAlmostEqual(line.centroid.y, 2)

    def test_opposite_streets_do_not_share_a_lane(self):
        one = [[[0, 0], [100, 0]], 6, 6, 0, 100, 1, 1, [-4, -0.6], [0, 0]]
        other = [[[100, -9], [0, -9]], 6, 6, 0, 100, 1, 1, [-4, -0.6], [0, 0]]
        alone = [[[0, 50], [100, 50]], 6, 6, 0, 100, 1, 1, [-1.7, 1.7], [0, 0]]
        self.assertEqual(c.single_lanes([one, other, alone], sh.Polygon()), 2)
        self.assertEqual((one[7], other[7], alone[7]), ([-0.6], [-0.6], [-1.7, 1.7]))


if __name__ == "__main__":
    unittest.main()
