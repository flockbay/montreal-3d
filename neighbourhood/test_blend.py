import unittest
from neighbourhood import blend as b


class DistrictMeshTest(unittest.TestCase):
    def test_north_and_east_correspond_to_image_and_terrain(self):
        data = [0] * (513 * 449)
        data[:2] = [200, 400]
        data[513:515] = [400, 600]
        data[-1] = 750
        self.assertEqual(b.height(data, -2044, -1788), 4.0)
        self.assertEqual(b.height(data, 2048, 1792), 7.5)
        self.assertEqual(b.world((-2048, -1792), 5), (-2048, 1792, 5))
        self.assertEqual(b.uv(-2048, 1792), (0.0, 1.0))
        self.assertEqual(b.uv(2048, -1792), (1.0, 0.0))

    def test_roof_faces_split_along_ridge_and_both_eaves(self):
        profile = dict(center=[1, 0], axis=[1, 0], eave=3, ridge=7, slope=1)
        polygon = [(-8, 0), (8, 0), (8, 8), (-8, 8)]
        pieces = b.split_roof(polygon, profile)
        self.assertEqual(len(pieces), 4)
        self.assertAlmostEqual(sum(b.area(p) for p in pieces), 128.0)
        for poly in pieces:
            xs = [p[0] for p in poly]
            self.assertFalse(any(min(xs) < x < max(xs) for x in (-3, 1, 5)))
        self.assertEqual(b.roof_height({"pitch": profile}, (1, 1)), 7.0)
        self.assertEqual(b.roof_height({"pitch": profile}, (8, 1)), 3.0)
        self.assertEqual(b.roof_height({"h": 8.8}, (1, 1)), 8.8)
        self.assertEqual(b.split_roof(polygon, None), [polygon])
        self.assertEqual(
            b.edge((-8, 0), (8, 0), profile), [(-8, 0), (-3, 0), (1, 0), (5, 0)]
        )

    def test_edge_on_ridge_has_no_duplicate_vertices(self):
        pitch = dict(center=[0, 0], axis=[1, 0], eave=3, ridge=7, slope=1)
        face = [(0, 0), (0, 5), (3, 0)]
        self.assertEqual(b.split_roof(face, pitch), [face])
        self.assertEqual(b.edge((0, 0), (0, 5), pitch), [(0, 0)])

    def test_openings_are_inside_their_storey_and_on_the_street_side(self):
        building = dict(h=6.0, stories=2, faces=[dict(a=[0, 0], b=[8, 0], floors=2)])
        openings = list(b.openings(building))
        self.assertEqual(len(openings), 6)
        for x, y, z in (p for window in openings for p in window):
            self.assertTrue(0 < x < 8 and y > 0 and 0 <= z < 6.0)
