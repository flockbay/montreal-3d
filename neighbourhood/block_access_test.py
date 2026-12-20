import unittest

import numpy as np

from neighbourhood import block_access as access
from neighbourhood.block_grade import cases


class Entrances(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = {c["house"]["name"]: c for c in cases()}

    def build(self, key):
        name = next(k for k in self.rows if k.startswith(key))
        c = self.rows[name]
        width = c["house"]["width"]
        spec = access.reviews[name]
        m = {"boxes": []}
        access.assemble(
            m,
            width,
            spec,
            {
                "toe": spec["depth"],
                "walk": spec["depth"] + 3,
                "slope": 0.1,
                "drop": 0.8,
            },
        )
        return m

    def test_side_treads_parallel_to_facade_and_foot_beyond_deck(self):
        m = self.build("7358")
        edges = m["edges"]
        self.assertEqual(len(edges), 8)
        self.assertTrue(all(a[0] == b[0] and a[2] != b[2] for a, b in edges))
        self.assertLess(edges[-1][0][0], edges[0][0][0])
        self.assertAlmostEqual(edges[-1][0][1], m["porch"]["grade"])
        self.assertLess(m["porch"]["entry"], edges[0][0][0])

    def test_ramp_meets_sidewalk_and_has_no_flight(self):
        m = self.build("7481")
        self.assertEqual(m["porch"]["steps"], 0)
        for a, b in m["edges"][:2]:
            self.assertLess(b[1], a[1])
            self.assertAlmostEqual(b[1], m["terrain"]["street"])
            self.assertAlmostEqual(b[2], m["terrain"]["walk"])
        self.assertTrue(m["rods"])

    def test_recess_includes_a_real_wall_cutout(self):
        m = self.build("7462")
        self.assertEqual(len(m["recesses"]), 2)
        self.assertLess(m["recesses"][0]["back"], -0.2)
        self.assertTrue(any(b[2] < -0.2 for b in m["boxes"]))

    def test_one_rise_has_no_intermediate_treads(self):
        m = self.build("7472–7474")
        self.assertEqual(m["porch"]["steps"], 1)
        self.assertEqual(len(m["edges"]), 2)
        self.assertAlmostEqual(m["edges"][0][0][2], m["edges"][1][0][2])

    def test_screening_uses_no_audit_views(self):
        c = next(c for k, c in self.rows.items() if k.startswith("7358"))
        self.assertFalse(
            {v["id"] for v in access.views(c)} & {v["id"] for v in c["views"]["audit"]}
        )
        self.assertTrue(np.isfinite(access.descriptor(c)).all())

    def test_opposite_driveways_have_separate_ground_samples(self):
        from neighbourhood.block_grade import ROOT, face_points, ground_cloud, read

        faces = [
            f
            for f in read(ROOT / "runs/blocks-dense/targets.json")
            if f["address"] in self.rows
        ]
        cloud = ground_cloud(faces)
        for number, side in [("7481", 1), ("7477", -1), ("7358", None)]:
            f = next(
                f
                for f in faces
                if f["address"].startswith(number)
                and f["address"].endswith("Chateaubriand")
            )
            width = self.rows[f["address"]]["house"]["width"]
            drive = access.driveway(face_points(cloud, f), width, f["setback"])
            self.assertEqual(drive and drive["side"], side)
            if drive:
                self.assertGreater(drive["drop"], 0.45)

    def test_upper_side_flight_descends_right_and_lands_on_ground(self):
        m = self.build("7410")
        a, b = m["edges"][2], m["edges"][-1]
        self.assertGreater(b[0][0], a[0][0])
        self.assertGreater(a[0][1] - b[0][1], 2.9)
        self.assertAlmostEqual(m["porch"]["grade"], b[0][1])

    def test_screen_does_not_treat_flat_sidewalk_as_stairs(self):
        points = np.array([[x, z, 50, 2] for x in range(7) for z in range(9)])
        self.assertIsNone(access.driveway(points, 6, 6))

    def test_lateral_orientation_is_shared_across_cameras(self):
        for name, sign in [("7410", 1), ("7415", -1)]:
            c = next(c for k, c in self.rows.items() if k.startswith(name))
            self.assertEqual(access.diagonal(c), sign)

    def test_corner_landing_connects_to_forward_run(self):
        m = self.build("7415")
        a, b = m["edges"][-1]
        self.assertEqual(a[2], b[2])
        self.assertGreater(a[2], 2.1)
        self.assertAlmostEqual(a[1], m["porch"]["grade"])

    def test_upper_view_includes_both_landings(self):
        camera = {"pose": [2, 2.4, 15]}
        points = [[3, 4.5, 1], [3, 0.6, 1]]
        a, b = access.project(points, camera, 7, top=7)
        self.assertTrue(0 < a[1] < b[1] < 660)
