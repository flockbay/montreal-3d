import unittest
from copy import deepcopy

from neighbourhood.blind_review import compile_mesh
from neighbourhood.vision_geometry import assemble


def wall(top, openings):
    return {
        "wall": [200, top, 500, 860],
        "openings": openings,
        "decks": [],
        "iron": "#202020",
        "stone": "#ececec",
        "trim": "#999999",
        "brick": "#884433",
    }


def pair(depth, gap=0):
    return [
        {"id": "first", "width": 3, "a": [3, 0], "b": [0, 0]},
        {
            "id": "other",
            "parent": "first",
            "width": 3,
            "a": [6 + gap, depth],
            "b": [3 + gap, depth],
        },
    ]


class Assembly(unittest.TestCase):
    def test_heads_and_roofs_share_vertical_lines_without_moving_thresholds(self):
        rows = pair(1.8)
        plans = {
            "first": wall(
                105, [["sash", 260, 182, 390, 314], ["solid", 250, 525, 340, 823]]
            ),
            "other": wall(
                125, [["pair", 270, 198, 404, 330], ["wood", 250, 544, 340, 839]]
            ),
        }
        plans["first"].update(entry=[295, 84, 2], decks=[[215, 390, 823, 1.1, "low"]])
        original = deepcopy((rows, plans))
        result = assemble(rows, plans)
        self.assertEqual(original, (rows, plans))
        self.assertEqual(result["first"]["wall"][1], result["other"]["wall"][1])
        self.assertEqual(
            result["first"]["openings"][0][2], result["other"]["openings"][0][2]
        )
        self.assertEqual(
            result["first"]["openings"][1][2], result["other"]["openings"][1][2]
        )
        for row in rows:
            plan = result[row["id"]]
            self.assertEqual(plan["openings"][1][4], plans[row["id"]]["openings"][1][4])
            compile_mesh(row, plan)
        self.assertEqual(result["first"]["decks"], plans["first"]["decks"])
        self.assertNotIn("entry", result["other"])

    def test_recesses_close_in_both_directions_and_respect_blank_wall(self):
        plans = {"first": wall(105, []), "other": wall(105, [])}
        for depth, recessed, edge in [(1.6, "first", 500), (-1.6, "other", 200)]:
            result = assemble(pair(depth), plans)
            self.assertEqual(sum(len(p.get("details", [])) for p in result.values()), 1)
            (panel,) = result[recessed]["details"]
            x, _, _, _, z, length, color = panel
            self.assertAlmostEqual(x, edge, delta=10)
            self.assertAlmostEqual(z + length / 2, abs(depth) * 100, delta=1)
            row = next(r for r in pair(depth) if r["id"] == recessed)
            mesh = compile_mesh(row, result[recessed])
            boxes = [b for b in mesh["boxes"] if b[4] > 7]
            self.assertEqual(len(boxes), 1)
            self.assertAlmostEqual(boxes[0][2] - boxes[0][5] / 2, 0)
            self.assertAlmostEqual(boxes[0][2] + boxes[0][5] / 2, abs(depth))
            self.assertEqual(color, plans["first"]["brick"])
            for p in result.values():
                self.assertFalse(p["openings"])
                self.assertNotIn("entry", p)
                self.assertNotIn("flight", p)
            self.assertEqual(result, assemble(pair(depth), result))

    def test_unrelated_or_separated_segments_do_not_join(self):
        plans = {"first": wall(105, []), "other": wall(125, [])}
        detached = pair(1)
        del detached[1]["parent"]
        for rows in [detached, pair(0, 2.8)]:
            self.assertEqual(assemble(rows, plans), plans)

    def test_split_levels_and_garages_keep_independent_datum(self):
        plans = {
            "first": wall(115, [["garage", 230, 614, 462, 860]]),
            "other": wall(
                -190, [["solid", 235, 614, 321, 820], ["sash", 350, 235, 435, 409]]
            ),
        }
        result = assemble(pair(0), plans)
        self.assertEqual(result, plans)

    def test_upper_guards_follow_thresholds_and_do_not_become_access(self):
        plans = {
            "first": wall(
                115,
                [
                    ["solid", 230, 175, 319, 388],
                    ["wood", 230, 550, 319, 813],
                    ["solid", 378, 550, 465, 830],
                ],
            ),
            "other": wall(105, [["glazed", 251, 180, 339, 398]]),
        }
        plans["first"].update(
            decks=[
                [212, 478, 388, 1.2, "plain"],
                [211, 331, 813, 1.1, "low"],
                [350, 491, 830, 1.3, "low"],
            ],
            approaches=[[275, 98, 3], [421, 101, 2]],
        )
        plans["other"]["decks"] = [[227, 401, 398, 1.1, "plain"]]
        rows = pair(1)
        result = assemble(rows, plans)
        self.assertEqual(result["first"]["decks"][0][2], result["other"]["decks"][0][2])
        self.assertEqual(result["first"]["approaches"], plans["first"]["approaches"])
        self.assertEqual(result["first"]["decks"][1:], plans["first"]["decks"][1:])
        for row in rows:
            p = result[row["id"]]
            self.assertEqual(p["decks"][0][2], p["openings"][0][4])
            self.assertNotIn("flight", p)
            compile_mesh(row, p)

    def test_nonparallel_or_reversed_orientation_is_skipped(self):
        plans = {"first": wall(105, []), "other": wall(125, [])}
        rows = pair(1)
        rows[1].update(a=[3, 4], b=[3, 1])
        self.assertEqual(assemble(rows, plans), plans)

    def test_inventory_must_match(self):
        with self.assertRaises(ValueError):
            assemble(pair(0), {"first": wall(110, [])})

    def test_rotated_chain_closes_on_each_side_and_preserves_stair_route(self):
        rows = pair(-1.45)
        rows.append(
            {"id": "bay", "parent": "first", "width": 3, "a": [9, 0], "b": [6, 0]}
        )
        for r in rows:
            for edge in ("a", "b"):
                x, y = r[edge]
                r[edge] = [23 - y, 18 + x]
        plans = {
            "first": wall(105, []),
            "other": wall(120, [["glazed", 230, 180, 344, 399]]),
            "bay": wall(130, [["glazed", 230, 170, 344, 388]]),
        }
        plans["other"].update(
            decks=[[214, 456, 399, 1.2, "access"]],
            access=[236, 326],
            flight=[25, 90, [[281, 399, 120], [365, 860, 420]]],
        )
        plans["bay"]["decks"] = [[215, 435, 388, 1.2, "plain"]]
        result = assemble(list(reversed(rows)), plans)
        self.assertEqual({p["wall"][1] for p in result.values()}, {120})
        self.assertEqual(len(result["other"]["details"]), 2)
        self.assertEqual(result["other"]["flight"], plans["other"]["flight"])
        self.assertEqual(
            result["other"]["openings"][0][4], result["other"]["flight"][2][0][1]
        )
        self.assertEqual(result["bay"]["decks"], plans["bay"]["decks"])
        compile_mesh(rows[1], result["other"])

    def test_wall_clipping_would_collide_so_keep_the_observed_openings(self):
        plans = {
            "first": wall(100, [["sash", 240, 113, 368, 230]]),
            "other": wall(148, [["sash", 240, 210, 368, 321]]),
        }
        self.assertEqual(assemble(pair(0), plans), plans)
