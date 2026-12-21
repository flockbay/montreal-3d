import copy
import itertools
import unittest

from neighbourhood import block_architect as arch


class ArchitectTest(unittest.TestCase):
    def test_duplex(self):
        m = arch.construct(arch.plans()["7469"], 7.2)
        self.assertEqual(
            [p["kind"] for p in m["panels"]],
            ["door", "window", "window", "door", "window", "door", "window"],
        )
        self.assertAlmostEqual(arch.rectangle(m["panels"][0], 7.2)[0], 205)
        self.assertEqual(len(m["treads"]), 2)
        self.assertAlmostEqual(m["terrain"]["street"], 0.58)
        self.assertGreater(len(m["rods"]), 120)

    def test_wall_area_and_solid_parts(self):
        for address, plan in arch.plans().items():
            with self.subTest(address=address):
                m = arch.construct(plan, 7.2)
                a, b, c, d = plan["wall"]
                self.assertAlmostEqual(
                    sum((r - l) * (t - s) for l, r, s, t in m["wallCells"])
                    + sum(p["w"] * p["h"] for p in m["panels"]),
                    (c - a) * (d - b) / 10000,
                )
                self.assertTrue(all(min(v[3:6]) > 0 for v in m["boxes"]))
                for p, o in zip(m["panels"], plan["openings"], strict=True):
                    for x, y in zip(arch.rectangle(p, 7.2), o[1:], strict=True):
                        self.assertAlmostEqual(x, y)

    def test_contradiction(self):
        plan = copy.deepcopy(arch.plans()["7469"])
        plan["openings"].append(plan["openings"][0])
        with self.assertRaises(ValueError):
            arch.construct(plan, 7.2)

    def test_offset(self):
        self.assertEqual(arch.project(205, 178, 0, [7, 2, 15], [10, -2]), (215, 176))
        self.assertEqual(arch.project(300, 660, 1, [3, 2, 11], [0, 0]), (280, 660))


class StairTest(unittest.TestCase):
    def test_turning_flight(self):
        from neighbourhood.block_architect import flight

        route = flight([16, 100, [[200, 200, 130], [50, 340, 130], [50, 490, 300]]])
        self.assertEqual(len(route), 17)
        self.assertAlmostEqual(route[0][0][0], 0)
        self.assertAlmostEqual(route[-1][0][1], 3.7)
        for a, b in route:
            self.assertAlmostEqual(sum((x - y) ** 2 for x, y in zip(a, b)), 1)
        for a, b in itertools.pairwise(route):
            self.assertGreater(a[0][1], b[0][1])

    def test_parts(self):
        plan = copy.deepcopy(arch.plans()["7469"])
        plan["openings"][0][0] = "unknown"
        with self.assertRaises(ValueError):
            arch.construct(plan, 7.2)


class ComparisonTest(unittest.TestCase):
    def test_previous_viewer_default(self):
        import json
        from pathlib import Path

        from neighbourhood.block_architect_report import previous

        path = Path.home() / "Downloads/Montreal3D-Shape.html"
        if not path.exists():
            self.skipTest("private comparison unavailable")
        baseline = json.JSONDecoder().raw_decode(
            path.read_text().split("const data = ", 1)[1]
        )[0]
        for row in baseline:
            index = 1 if row["planes"]["checked"] and not row["planes"]["pilot"] else 2
            self.assertIs(previous(row), row["models"][index])
            self.assertTrue(previous(row)["panels"])

    def test_photographic_check(self):
        from pathlib import Path

        from neighbourhood.block_architect_report import audit

        if not (Path.home() / "Downloads/Montreal3D-Shape.html").exists():
            self.skipTest("private comparison unavailable")
        scores = audit()
        self.assertEqual(len(scores), 10)
        self.assertTrue(all(0 <= v <= 1 for pair in scores.values() for v in pair))
        self.assertNotIn("7425", scores)


class AlignmentTest(unittest.TestCase):
    def test_balcony_fit_from_three_views(self):
        plan = arch.plans()["7469"]
        l, r, y, z = arch.fit_deck(plan["corners"])
        self.assertTrue(1.96 < z < 2.08)
        self.assertAlmostEqual(y, 448, delta=2)
        self.assertAlmostEqual(l, 185, delta=2)
        self.assertAlmostEqual(r, 743, delta=2)
        self.assertEqual(
            plan["decks"][0][:4], [round(l), round(r), round(y), round(z, 2)]
        )

    def test_approach_to_7481(self):
        plan = arch.plans()["7481"]
        model = arch.construct(plan, 7.6)
        self.assertEqual(model["treads"], [])
        self.assertTrue(any(len(b) == 8 for b in model["boxes"]))


class AccessTest(unittest.TestCase):
    def test_return_stair_has_an_open_landing(self):
        plan = arch.plans()["7465"]
        flight = plan["flight"]
        x, y, z = flight[2][-1]
        geometry = arch.construct(plan, 7.2)
        for a, b, _, _ in geometry["rods"]:
            if abs(a[2] - z / 100) > 0.01 or abs(b[2] - z / 100) > 0.01:
                continue
            if not 0.1 < a[1] - (860 - y) / 100 < 0.97:
                continue
            self.assertFalse(min(a[0], b[0]) < (x - 200) / 100 < max(a[0], b[0]))


class PorchTest(unittest.TestCase):
    def test_side_steps_leave_the_front_rail_intact(self):
        p = arch.plans()["7415"]
        p.update(entrySide="right", entry=[65, 110, 3])
        m = arch.construct(p, 7.2)
        t1, t2 = [m["boxes"][i] for i in m["treads"]]
        self.assertAlmostEqual(t1[0] - t2[0], 0.32)
        self.assertAlmostEqual(t1[2], 0.65)
        self.assertAlmostEqual(t1[5], 1.1)
        rails = [(a, b) for a, b, *_ in m["rods"] if a[2] == b[2] == 1.34]
        self.assertTrue(any(b[0] - a[0] > 2.9 for a, b in rails))
        self.assertFalse(
            any(
                a[0] == b[0] == 6.68 and a[2] != b[2] and a[1] < 2
                for a, b, *_ in m["rods"]
            )
        )

    def test_broad_centre_light(self):
        p = arch.plans()["7407"]
        p.update(panes={"triple": [1, 2, 1]}, glass="#335577")
        m = arch.construct(p, 7.2)
        glass = [b[3] for b in m["boxes"] if b[6] == p["glass"]][:3]
        self.assertAlmostEqual(glass[0], glass[2])
        self.assertGreater(glass[1], glass[0] * 1.9)

    def test_fence_gap_and_sloping_canopy(self):
        p = arch.plans()["7400"]
        p.update(
            fence=[360, 80, 320, 480, "#335577"],
            eaves=[[230, 900, -108, 100, 40, "#222222"]],
        )
        m = arch.construct(p, 7.2)
        spans = [
            (a[0], b[0]) for a, b, _, c in m["rods"] if c == "#335577" and a[0] != b[0]
        ]
        self.assertEqual(set(spans), {(-0.05, 1.2), (2.8, 7.25)})
        self.assertTrue(any(len(b) == 8 and b[-1] < -0.35 for b in m["boxes"]))

    def test_stair_run_and_path_share_a_foot(self):
        p = arch.plans()["7465"]
        p["going"] = 26
        m = arch.construct(p, 7.2)
        t = m["boxes"][m["treads"][-1]]
        path = m["boxes"][-1]
        self.assertAlmostEqual(t[2] + t[5] / 2, 1.35 + 8 * 0.26)
        self.assertAlmostEqual(t[2] + t[5] / 2, path[2] - path[5] / 2)
