import unittest

import numpy as np

from neighbourhood import block_grade as grade


class Measurements(unittest.TestCase):
    def test_normal_points_towards_road(self):
        face = {"a": [3, 4], "b": [0, 0]}
        samples = np.array([[-1, 7, 58, 2], [7, 1, 62, 6]])
        np.testing.assert_allclose(
            grade.local(samples, face), [[5, 5, 58, 2], [5, -5, 62, 6]]
        )

    def test_ground_ignores_roof_and_requires_path_support(self):
        points = np.array(
            [
                [2, 3, 60.15, 2],
                [2.1, 3, 60.13, 2],
                [1.95, 3.2, 60.14, 2],
                [2, 3, 65, 6],
                [2.1, 3, 70, 1],
                [2, 3, 66, 2],
            ]
        )
        height, n = grade.sample(points, 2, 3)
        self.assertAlmostEqual(height, 60.145)
        self.assertEqual(n, 4)
        self.assertIsNone(grade.sample(points[:2], 2, 3)[0])

    def test_projection_inverts_front_edge_perspective(self):
        self.assertAlmostEqual(grade.elevation(0.6, 2, 2.4, 12), 0.90)

    def test_unreadable_steps_cannot_pass(self):
        self.assertIsNone(
            grade.step_fit(
                [np.zeros((260, 520, 3), np.uint8)] * 2,
                [[3, 2.4, 13], [5, 2.4, 12]],
                7,
                3.5,
                1.25,
                1.4,
            )
        )

    def test_measured_path_meets_the_last_rise(self):
        import copy

        from neighbourhood.block_inspection import build, plans
        from neighbourhood.block_visual import PILOT

        p = copy.deepcopy(plans[PILOT[6]])
        p["porch"].update(steps=2, grade=0.78, tread=0.285)
        m = build(10.16, p)
        self.assertEqual(m["porch"]["steps"], 2)
        self.assertAlmostEqual(m["porch"]["riser"], 0.19)
        self.assertAlmostEqual(m["porch"]["toe"], 1.965)
        self.assertEqual(plans[PILOT[6]]["floors"][0], 1.16)

    def test_triangulation_counts_a_run_in_two_views(self):
        import cv2

        cameras = [[1, 2.4, 12], [6, 2.4, 16]]
        shots = []
        for x, y, d in cameras:
            im = np.full((445, 700, 3), 90, np.uint8)
            for j in range(4):
                z = 1.4 + j * 0.278
                v = round(
                    (grade.TOP - ((0.33 + (4 - j) * 0.17) * d - y * z) / (d - z)) * 100
                )
                u = round((3.5 * d - x * z) / (d - z) * 100)
                cv2.line(im, (u - 62, v), (u + 62, v), (200, 200, 200), 2)
            shots.append(im)
        m = grade.step_fit(shots, cameras, 7, 3.5, 1.25, 1.4)
        self.assertEqual(m["steps"], 4)
        self.assertAlmostEqual(m["riser"], 0.17, delta=0.03)

    def test_pilot_uses_actual_rise_count_and_keeps_the_check_separate(self):
        from neighbourhood.block_inspection import plans

        c = grade.cases()[6]
        p = plans[c["house"]["name"]]
        marks = [2, 0, 78, 101, 1, 81, 106, ""]
        m = grade.measure(c, p, marks)
        self.assertEqual(m["steps"], 2)
        self.assertLess(m["error"], m["before"])
        marks[6] = 123
        other = grade.measure(c, p, marks)
        self.assertEqual(m["top"], other["top"])
        self.assertEqual(m["riser"], other["riser"])

    def test_slope_hits_path_and_sidewalk_without_changing_upper_joint(self):
        from neighbourhood.block_inspection import build, plans

        c = grade.cases()[0]
        h = c["house"]
        prior = build(h["width"], plans[h["name"]])
        geometry = {
            "path": 60.1,
            "sidewalk": 59.9,
            "toe": 2.026,
            "walk": 4.25,
            "slope": 0.2,
        }
        new = grade.entrance(
            h, plans[h["name"]], {"steps": 3, "top": 1.0, "riser": 0.18}, geometry
        )
        self.assertEqual(new["flight"][0], prior["flight"][0])
        self.assertAlmostEqual(new["porch"]["grade"], 0.46)
        self.assertAlmostEqual(new["terrain"]["street"], 0.26)
        self.assertAlmostEqual(new["flight"][-1][0][1], 0.26)
        self.assertEqual(new["porch"]["steps"], 3)
        self.assertAlmostEqual(new["porch"]["toe"], geometry["toe"])

    def test_review_requires_ground_and_second_view(self):
        from neighbourhood.block_terrain import decision

        self.assertEqual(decision(None, {}), "review")
        self.assertEqual(decision({"error": 2, "before": 10}, None), "ground")
        self.assertEqual(decision({"error": 8, "before": 5}, {}), "disagreement")
        self.assertEqual(decision({"error": 2, "before": 10}, {}), "fit")

    def test_projected_trace_travels_from_landing_to_path(self):
        deck = {
            "entry": 3.5,
            "opening": 1.2,
            "height": 1.1,
            "depth": 1.3,
            "toe": 1.856,
            "steps": 3,
            "riser": 0.17,
        }
        lines = grade.trace(deck, [3.5, 2.4, 12], 7)
        self.assertEqual(len(lines), 4)
        self.assertGreater(lines[-1][0][1], lines[-2][0][1])
        self.assertAlmostEqual(
            grade.elevation(2.45 - lines[-1][0][1] * 7 / 660, 1.856, 2.4, 12),
            0.59,
            delta=0.01,
        )
