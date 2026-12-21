import unittest

import numpy as np

from neighbourhood import stairwell as s


class StairwellTest(unittest.TestCase):
    def test_shared_wings(self):
        m = s.build()
        self.assertEqual(len(m["wingBounds"]), 4)
        self.assertEqual(len(m["stairwellFlights"]), 3)
        self.assertEqual(len(m["parts"]), 3)
        self.assertGreater(len(m["boxes"]), 120)
        self.assertGreater(max(b[1] for b in m["boxes"]), 12)
        for i, f in enumerate(m["stairwellFlights"]):
            run = np.array(f["flight"])
            self.assertTrue(np.all(np.diff(run[:, 0, 1]) < 0))
            self.assertAlmostEqual(run[0, 0, 1], s.BAYS[i]["upper"])
            self.assertAlmostEqual(run[-1, 0, 1], s.BAYS[i]["lower"])
            self.assertTrue(np.allclose(run[[0, -1], :, 2], s.BAYS[i]["front"]))
            self.assertGreater(run[:, :, 2].max(), 1.3)
            self.assertEqual(run[0, :, 0].mean() < run[-1, :, 0].mean(), i != 2)

    def test_bay_fit(self):
        with self.assertRaises(ValueError):
            s.turn(dict(s.BAYS[0], width=3))
        self.assertTrue(1.1 < s.depth() < 2.6)
        self.assertLess(max(s.residuals(s.depth())), max(s.residuals(0)))

    def test_test_cameras(self):
        self.assertEqual(len(set(s.TEST.values())), 3)
        self.assertTrue(
            set(s.TEST.values()).isdisjoint(
                {i for p in s.SOURCES.values() for i in p["working"] + [p["reserved"]]}
            )
        )


class ComparisonTest(unittest.TestCase):
    def test_pairing(self):
        from neighbourhood.stairwell_report import markup, previous

        for k in s.TEST:
            m = previous(k)
            self.assertTrue(m["wallCells"])
            self.assertTrue(m["flight"])
        self.assertIn("m.volumes", markup())

    def test_overview(self):
        from neighbourhood.stairwell_report import overview

        page = overview("<style></style><header></header><script>load(0);</script>")
        self.assertIn('id="frontage"', page)
        self.assertIn("scenes[1]", page)

    def test_joins(self):
        model = s.build()
        for b, f in zip(s.BAYS, model["stairwellFlights"], strict=True):
            for station in (0, -1):
                anchor = min(
                    f["flight"][station],
                    key=lambda pt: abs(pt[0] - (b["left"] + b["right"]) / 2),
                )
                top = np.add(anchor, [0, 1.01, 0])
                self.assertTrue(
                    any(
                        np.linalg.norm(top - pt) < 1e-5
                        for rod in model["rods"]
                        for pt in rod[:2]
                    )
                )

    def test_survey_inputs(self):
        m = s.build()
        for wing in s.SURVEY["wings"]:
            self.assertTrue(
                any(
                    z == 0
                    and kind == "brick"
                    and abs(top + 0.08 - wing["height"]) < 0.01
                    for a, b, low, top, z, kind in m["volumes"]
                )
            )
        self.assertEqual(len(m["landmarks"]), 3)

    def test_check_photo_landmarks(self):
        from neighbourhood.stairwell_report import compare

        x = compare("7416", [4, 2.4, 12])
        self.assertEqual(len(x["beam"]), 1)
        self.assertEqual(len(x["doors"]), 1)
        self.assertEqual(len(x["doors"][0]), 2)
