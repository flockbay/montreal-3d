import copy
import unittest
from collections import defaultdict

from neighbourhood import block_architect, house_blocks, house_parts as hp, kit_public
from neighbourhood.wall_textures import SURFACES

PLAN = {
    "wall": [200, 160, 1000, 860], "trim": "#eeeeee", "stone": "#c8bba6", "iron": "#202020", "brick": "#884433",
    "openings": [["sash", 300, 300, 420, 480], ["glazed", 600, 640, 700, 860]], "decks": [], "lintel": False,
    "railFree": True,
}


def built(**parts):
    return block_architect.construct(copy.deepcopy(PLAN) | parts, 8)


def added(**parts):
    """The boxes that a part adds to the plain house."""
    plain = [str(b) for b in built()["boxes"]]
    return [b for b in built(**parts)["boxes"] if str(b) not in plain]


def span(boxes, i):
    """Smallest and largest extent along one axis."""
    return min(b[i] - b[i + 3] / 2 for b in boxes), max(b[i] + b[i + 3] / 2 for b in boxes)


class Parts(unittest.TestCase):
    def test_arch_fills_the_corners_of_the_opening_with_wall(self):
        boxes = added(arches=[dict(box=[300, 300, 420, 480], shape="round", rise=60)])
        self.assertTrue(all(b[6] == PLAN["brick"] and b[9] == SURFACES.index("smooth_brick") for b in boxes))
        # The corner piece reaches down to the springing and the middle stays open.
        self.assertGreater(max(b[4] for b in boxes), 0.4)
        self.assertLess(min(b[4] for b in boxes), 0.05)
        for shape in hp.ARCHES:
            self.assertAlmostEqual(hp.curve(shape, 0), 1)
            self.assertAlmostEqual(hp.curve(shape, 1), 0)

    def test_supports_seen_from_far_aside_stay_before_their_own_front(self):
        plan = copy.deepcopy(PLAN)
        parts = dict(arches=[], pilasters=[], fins=[], porches=[], corner_stones=dict(left=False, right=False, color="#fff"))
        column = dict(width=30, top=500, bottom=860, out_m=1.5, round=False, color="#eeeeee")
        parts = defaultdict(list, parts, columns=[{**column, "x": 230}, {**column, "x": 630}])
        eye = {"x": -17, "z": 11, "h": 1.2}
        hp.fit(plan, parts, lambda px: px, lambda py: py, eye, {}, lambda px: True)
        first, second = plan["columns"]
        self.assertGreaterEqual(first["x"] - 15, 199)
        self.assertAlmostEqual(second["x"] - first["x"], 400 * (11 - 1.5) / 11, delta=2)

    def test_supports_follow_the_balcony_they_carry(self):
        rows = [dict(x=x, width=20, top=600, bottom=860) for x in (300, 500)]
        hp.line_up(rows, {"wall": [200, 160, 1000, 860], "decks": [[400, 900, 590, 1.2, "deck"]]})
        self.assertEqual([c["x"] for c in rows], [410, 610])

    def test_supports_belong_to_the_balcony_they_stand_under(self):
        # Found on 5968-5976 Christophe-Colomb, with two porches side by side.
        plan = {"wall": [200, 160, 1200, 860], "decks": [[200, 600, 590, 1.2, "plain"], [700, 1200, 590, 1.2, "plain"]]}
        rows = [dict(x=x, width=20, top=600, bottom=860) for x in (300, 500, 760, 1100)]
        hp.line_up(rows, plan)
        self.assertEqual([c["x"] for c in rows], [300, 500, 760, 1100])

    def carried(self, columns, decks, covers=()):
        plan = {"wall": [200, 160, 1000, 860], "decks": decks, "covers": [dict(c) for c in covers]}
        plan["columns"] = [dict(x=x, width=30, out=out, top=top, bottom=foot) for x, out, top, foot in columns]
        hp.carry(plan)
        return plan

    def test_supports_reach_the_balcony_above_them_and_the_porch_below(self):
        plan = self.carried([(420, 130, 545, 770), (680, 130, 545, 860)], [[400, 700, 487, 1.55, "access"], [380, 600, 800, 1.0, "low"]])
        self.assertEqual([(c["top"], c["bottom"], c["out"]) for c in plan["columns"]], [(487, 800, 140), (487, 860, 140)])
        self.assertEqual(plan["borne"], [487])

    def test_supports_between_two_balconies_stand_on_the_lower_one(self):
        plan = self.carried([(420, 180, 234, 467), (680, 180, 234, 467)], [[400, 700, 433, 1.6, "access"]], [dict(left=400, right=700, y=213, floor=433)])
        self.assertEqual([(c["top"], c["bottom"], c["out"]) for c in plan["columns"]], [(213, 433, 145)] * 2)
        self.assertNotIn("floor", plan["covers"][0])
        self.assertNotIn("borne", plan)

    def test_balconies_and_the_supports_through_them_share_one_front(self):
        # Found on 6679-6687 Christophe-Colomb, whose upper balcony was read 20 cm deep and its supports 2 m out.
        plan = self.carried([(420, 200, 60, 420), (680, 200, 440, 740)], [[400, 700, 399, 0.9, "access"], [400, 700, 39, 0.2, "plain"], [400, 700, 741, 1.0, "low"]])
        self.assertEqual([d[3] for d in plan["decks"]], [0.9, 0.9, 1.0])
        self.assertEqual({c["out"] for c in plan["columns"]}, {75})

    def test_supports_far_from_any_balcony_keep_their_measured_ends(self):
        plan = self.carried([(420, 130, 640, 740), (680, 130, 640, 740)], [[400, 700, 487, 1.55, "access"]])
        self.assertEqual([(c["top"], c["bottom"], c["out"]) for c in plan["columns"]], [(640, 740, 130)] * 2)
        self.assertNotIn("borne", plan)

    def test_a_balcony_on_a_single_support_keeps_its_own_posts(self):
        self.assertNotIn("borne", self.carried([(420, 130, 545, 860)], [[400, 700, 487, 1.55, "access"]]))

    def test_a_balcony_on_wide_supports_has_no_thin_posts(self):
        decks = [[400, 700, 487, 1.55, "plain"]]
        self.assertTrue(built(posts=True, decks=decks)["rods"])
        thin = [p for p in built(posts=True, decks=decks, borne=[487])["parts"] if p[0] == "post"]
        self.assertEqual(thin, [])

    def test_wide_supports_in_the_colour_of_the_wall_are_of_its_brick(self):
        parts = dict(arches=[], pilasters=[], fins=[], porches=[], corner_stones=dict(left=False, right=False, color="#fff"))
        column = dict(x=400, top=500, bottom=860, out_m=1.5, round=False)
        looks = ((40, "#8a4634", True), (40, "#eeeeee", False), (12, "#884433", False))
        for width, color, brick in looks:
            plan = copy.deepcopy(PLAN)
            hp.fit(plan, defaultdict(list, parts, columns=[{**column, "width": width, "color": color}]), lambda v: v, lambda v: v, None, {}, lambda v: True)
            boxes = [b for b in block_architect.construct(plan, 8)["boxes"] if b[6] == color and b[2] > 1]
            self.assertTrue(boxes)
            self.assertEqual({len(b) > 9 for b in boxes}, {brick}, color)

    def test_dormers_stand_out_from_a_sloping_band_before_a_flat_roof(self):
        # Found on 7010 and 7025-7027 De Chateaubriand.
        band = dict(eaves=[[200, 1000, 160, 35, 150, "#333333"]])
        dormer = dict(x=600, width=120, top=200, bottom=330, color="#ddeedd")
        faces = house_blocks.sheets(copy.deepcopy(PLAN) | band | {"dormers": [dormer]})
        self.assertEqual(len(faces), 3)
        self.assertEqual({color for color, _ in faces}, {"#ddeedd", house_blocks.shade("#ddeedd", 0.9)})
        points = [p for _, ring in faces for p in ring]
        # It ends at the foot of the band and stands before it.
        self.assertEqual((min(p[1] for p in points), max(p[1] for p in points)), ((860 - 310) / 100, (860 - 200) / 100))
        self.assertGreater(max(p[2] for p in points), 0.55)
        self.assertEqual(house_blocks.sheets(copy.deepcopy(PLAN) | {"dormers": [dormer]}), [])

    def test_only_dormers_on_a_pitched_roof_or_a_sloping_band_are_drawn(self):
        parts = defaultdict(list, dormers=[dict(x=600, width=120, top=200, bottom=330, color="#ddeedd")], corner_stones=dict(left=False, right=False, color="#fff"))
        for eaves, count in (([[200, 1000, 160, 35, 150, "#333333"]], 1), ([], 0)):
            plan = copy.deepcopy(PLAN) | {"eaves": eaves}
            hp.fit(plan, parts, lambda v: v, lambda v: v, None, {}, lambda v: True)
            self.assertEqual(len(plan.get("dormers", [])), count)

    def test_porch_stands_before_the_door_on_the_ground(self):
        porch = dict(left=570, right=730, top=600, bottom=860, depth=130, color="#eeeeee", door="#aa2222", roofColor="#333333", rise=50)
        for kind in hp.PORCHES:
            for roof in hp.PORCH_ROOFS:
                boxes = added(porches=[{**porch, "kind": kind, "roof": roof}])
                self.assertAlmostEqual(span(boxes, 1)[0], 0, places=2)
                low, high = span(boxes, 2)
                self.assertGreaterEqual(low, -0.08)
                self.assertGreater(high, 1.25)
                self.assertTrue(any(b[6] == "#aa2222" for b in boxes))

    def test_many_paned_windows_keep_their_outline(self):
        for kind in ("grid", "curtain", "louvre"):
            plan = built(openings=[[kind, 300, 300, 700, 600]])
            glass = [b for b in plan["boxes"] if b[4] > 2.9 and b[3] > 3.9]
            self.assertTrue(glass, kind)

    def test_columns_and_piers_and_corner_stones(self):
        columns = added(columns=[dict(x=500, width=40, out=120, top=500, bottom=860, round=True, color="#cccccc")])
        self.assertEqual(sorted({round(b[8], 3) for b in columns if len(b) > 8}), [0.785])
        piers = added(pilasters=[dict(x=360, width=50, top=160, bottom=860, depth=10, color="#994433")])
        # A pier never covers the window it meets.
        self.assertEqual(len(piers), 2)
        stones = added(cornerStones=dict(sides=["left"], color="#cccccc"))
        self.assertTrue(all(b[0] > 3 for b in stones))

    def test_sign_gives_its_words_to_the_viewer(self):
        plan = built(signs=[dict(box=[300, 520, 600, 580], board="#ffffff", letters="#aa0000", text="CAFÉ")])
        left, right, bottom, top, out, color, text = plan["signs"][0]
        self.assertEqual((left, right, bottom, top, color, text), (1, 4, 2.8, 3.4, "#aa0000", "CAFÉ"))
        self.assertGreater(out, 0.1)
        row = {"face": {"a": [8, 0], "b": [0, 0]}, "name": "x"}
        sent = kit_public.drawing(row["face"], "x", 8, plan)["signs"][0]
        self.assertEqual(sent[:4], [-3, 0, 2.8, 3.4])

    def test_surfaces_follow_the_material_of_each_zone(self):
        zones = [
            dict(box=[200, 600, 600, 860], material="stone", color="#cccccc"),
            dict(box=[600, 160, 1000, 400], material="painted_brick", color="#ffffff"),
        ]
        plan = built(zones=zones, surface="rough_brick")
        self.assertEqual(plan["surface"], SURFACES.index("rough_brick"))
        self.assertIn(SURFACES.index("cut_stone"), {b[9] for b in plan["boxes"] if len(b) > 9})
        painted = [w for w in plan["wallCells"] if len(w) > 8]
        self.assertTrue(painted and all(w[8] == SURFACES.index("painted_brick") for w in painted))

    def test_dormer_stands_on_the_slope(self):
        roof = dict(kind="gable_to_sides", rise=250, overhang=30, color="#555555", trim="#ffffff")
        boxes = added(roof=roof, dormers=[dict(x=600, width=140, top=0, bottom=110, color="#ffffff")])
        self.assertLess(span(boxes, 2)[1], -0.7)
        self.assertGreater(span(boxes, 1)[0], 7)


if __name__ == "__main__":
    unittest.main()
