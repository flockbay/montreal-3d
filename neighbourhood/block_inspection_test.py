import unittest

from neighbourhood.block_inspection import build, compare, count, plans
from neighbourhood.block_visual import PILOT


class Inspection(unittest.TestCase):
    def test_counts_openings_only_on_first_balcony(self):
        panels = [
            {"kind": k, "u": u, "y": y}
            for k, u, y in [
                ("door", 1, 5),
                ("door", -1, 5),
                ("window", 2, 5),
                ("window", 0, 5),
                ("window", 2, 8.5),
                ("door", 1, 2),
                ("door", 2, 8),
            ]
        ]
        self.assertEqual(count(panels), ("1", "2"))
        self.assertEqual(count(panels[2:]), ("?", "0"))

    def test_review_does_not_credit_matching_mistakes(self):
        self.assertEqual(compare("2", "2", "1", "2"), "miss")
        self.assertEqual(compare("1", "2", "1", "2"), "hit")
        self.assertEqual(compare("1", "2", "?", "2"), "skip")
        self.assertEqual(compare("1", "2", "1", "1"), "false alarm")

    def test_layouts(self):
        self.assertEqual(list(plans), PILOT)
        for i, (name, plan) in enumerate(plans.items()):
            width = [7.19, 6.95, 7.11, 7.84, 6.98, 9.57, 10.16, 7.62, 4.91, 6.14][i]
            with self.subTest(name=name):
                m = build(width, plan)
                openings = [p for p in m["panels"] if p["kind"] != "balcony"]
                for p in openings:
                    self.assertLessEqual(abs(p["u"]) + p["w"] / 2, width / 2)
                    for other in openings:
                        if (
                            other is not p
                            and abs(other["y"] - p["y"]) < (other["h"] + p["h"]) / 2
                        ):
                            self.assertGreater(
                                abs(other["u"] - p["u"]), (other["w"] + p["w"]) / 2
                            )
                self.assertEqual(bool(m["flight"]), i != 4)
                if m["flight"]:
                    self.assertTrue(
                        all(
                            0 <= point[0] <= width
                            for step in m["flight"]
                            for point in step
                        )
                    )
                    self.assertEqual(m["flight"][0][0][1], plan["floors"][1])
                    self.assertEqual(m["flight"][-1][0][1], 0)
                if i == 0:
                    self.assertEqual(count(openings), ("1", "2"))
                    self.assertEqual(
                        len(
                            {
                                p["h"]
                                for p in openings
                                if p["kind"] == "door" and p["y"] > 4
                            }
                        ),
                        1,
                    )

    def test_scores_have_the_same_denominators(self):
        from neighbourhood.block_inspection import score

        review = {"upperLeftWindows": "1", "upperDoors": "3+"}
        votes = score(review, review, ("1", "3"), ("2", "3"))
        self.assertEqual(
            votes, {"photo": [2, 2], "render": [1, 2], "changes": ["miss", "match"]}
        )
        votes = score(review, review, ("?", "?"), ("2", "3"))
        self.assertEqual(votes["photo"], [0, 0])
        self.assertEqual(votes["render"], [1, 2])

    def test_glass_is_outside_the_leaf(self):
        m = build(7.19, plans[PILOT[0]])
        glass = [
            z - d / 2 for u, y, z, w, h, d, color, _ in m["boxes"] if color == "#60666b"
        ]
        self.assertTrue(glass and min(glass) > 0.163)

    def test_orbit_view_holds_different_wall_materials(self):
        from neighbourhood.block_inspection_report import orbit

        h = {
            "width": 7,
            "height": 8,
            "before": {"boxes": []},
            "color": "#fecabb",
            "name": PILOT[0],
        }
        row = orbit(
            h,
            {"color": "#cc9933", "model": {"panels": []}},
            {"model": build(7, plans[PILOT[0]]), "color": "#902134"},
            [],
        )
        self.assertEqual(
            [m["brick"] for m in row["models"]], ["#fecabb", "#cc9933", "#902134"]
        )
        self.assertFalse(
            any(p["kind"] != "balcony" for p in row["models"][2]["panels"])
        )
        self.assertNotIn("brick", h["before"])
