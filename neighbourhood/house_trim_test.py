import unittest

from neighbourhood import house_drawing as hd
from neighbourhood.blind_review import compile_mesh
from neighbourhood.house_drawing_test import HOUSE, opening, px, py, reading
from neighbourhood.house_trim import forward

ROW = {"id": "f1", "roof": 1, "a": [8.0, 0.0], "b": [0.0, 0.0], "width": 8.0}
EMPTY = dict(
    roofline=dict(raised=[], piers=[], cap="#dddddd"), projecting=[], covers=[], shops=[], zones=[], bands=[],
    ornaments=[], heads=dict(style="none", color="#ffffff"), guard="pickets", portals=[], glazing=[],
)


def drawn(trim, **parts):
    plans, notes = hd.draw(HOUSE, reading(trim={**EMPTY, **trim}, **parts))
    compile_mesh(ROW, plans["f1"])
    return plans["f1"], notes


def seen(x, y, depth):
    """Pixel where a point in front of the wall appears from the front camera."""
    share = 15 / (15 - depth)
    return px(4 + (x - 4) * share), py(2.4 + (y - 2.4) * share)


class HouseTrimTest(unittest.TestCase):
    def test_perspective_is_undone_for_what_stands_forward(self):
        eye = {"x": 4, "z": 15, "h": 2.4}
        u, v = seen(6, 7, 1.5)
        x, y = forward(eye, u / 50 - hd.MARGIN, (515 - v) / 50, 1.5)
        self.assertAlmostEqual(x, 6)
        self.assertAlmostEqual(y, 7)

    def test_canopy_lands_over_its_balcony(self):
        left, front = seen(2, 6.9, 1.2)
        right, _ = seen(5, 6.9, 1.2)
        balcony = dict(left=px(2), right=px(5), level=py(4), raised_patio=False, front_corners={})
        cover = dict(over="balcony", kind="sloped", left=left, right=right, wall_y=py(7.4), front_y=front,
                     depth_m=1.2, posts=True, color="#eeeeee", post_color="#ffffff")
        plan, _ = drawn(dict(covers=[cover]), balconies=[balcony])
        (c,) = plan["covers"]
        self.assertAlmostEqual(c["left"], 400, delta=2)
        self.assertAlmostEqual(c["y"], 170, delta=2)
        self.assertAlmostEqual(c["rise"], 50, delta=3)
        self.assertEqual(c["floor"], plan["decks"][0][2])

    def test_shop_front_replaces_the_windows_inside_it(self):
        shop = dict(box=[px(1), py(3), px(6), py(0)], pane_width=75, sill=py(0.6), door_left=px(3), door_right=px(4),
                    door_recessed=True, frame="#222222", base="#444444", sign_top=py(3.9), sign_bottom=py(3.1), sign_color="#2244aa")
        parts = [opening("a", "large_window", "window", 1.2, 2.8, 0.6, 2.8), opening("b", "glass_door", "entrance", 6.8, 7.7, 0, 2.2)]
        plan, _ = drawn(dict(shops=[shop]), openings=parts)
        self.assertEqual(sorted(o[0] for o in plan["openings"]), ["glazed", "shop"])
        self.assertEqual(plan["shops"][0]["door"], [500, 600])

    def test_windows_above_a_low_bay_stay(self):
        parts = [opening("g", "window", "window", 1, 2, 1, 2.4), opening("u", "window", "window", 1, 2, 5, 6.5, floor=2)]
        section = dict(left=px(0.6), right=px(2.6), top=py(3.4), projection_m=0.7, color="#884433")
        plan, notes = drawn(dict(projecting=[section]), openings=parts)
        self.assertEqual(notes["dropped"], [])
        high = min(plan["openings"], key=lambda o: o[2])
        self.assertLess(high[4], plan["bays"][0]["top"])

    def test_projecting_section_never_cuts_a_window(self):
        parts = [opening("a", "window", "window", 2.8, 3.8, 1, 2.5)]
        section = dict(left=px(3), right=px(6), top=py(8), projection_m=0.5, color="#774433")
        plan, notes = drawn(dict(projecting=[section]), openings=parts)
        self.assertEqual(notes["dropped"], [])
        (bay,) = plan["bays"]
        (window,) = plan["openings"]
        self.assertTrue(window[3] <= bay["left"] or bay["left"] <= window[1])

    def test_one_canopy_is_drawn_once_on_a_stepped_front(self):
        house = {**HOUSE, "walls": [["f1", 0.0, 4.0, 0.0], ["f1p1", 4.0, 8.0, -1.0]]}
        cover = dict(over="door", kind="flat", left=px(2.5), right=px(4.9), wall_y=py(3), front_y=py(2.9),
                     depth_m=0.8, posts=False, color="#eeeeee", post_color="#ffffff")
        plans, _ = hd.draw(house, reading(trim={**EMPTY, "covers": [cover]}))
        self.assertEqual(sum(len(p.get("covers", [])) for p in plans.values()), 1)

    def test_pointed_section_takes_its_peak_from_the_roof_line_or_a_cover(self):
        section = dict(left=px(3), right=px(5), top=py(4), projection_m=0.5, color="#804030")
        raised = dict(left=px(3), right=px(5), top=py(8.5), shape="peak")
        cover = dict(over="door", kind="gable", left=px(3), right=px(5), wall_y=py(6), front_y=py(4), depth_m=0.5,
                     posts=False, color="#eeeeee", post_color="#ffffff")
        line = dict(raised=[raised], piers=[], cap="#dddddd")
        for trim, peak in ((dict(roofline=line), 8.5), (dict(covers=[cover]), 6)):
            plan, _ = drawn(dict(projecting=[section], **trim))
            (bay,) = plan["bays"]
            self.assertAlmostEqual((860 - bay["gable"]["top"]) / 100, peak, delta=0.3)
            self.assertAlmostEqual((860 - bay["gable"]["eave"]) / 100, 4, delta=0.2)
            self.assertFalse(plan.get("roofline", {}).get("steps") or plan.get("covers"))

    def test_nothing_is_added_when_nothing_is_reported(self):
        plan, _ = drawn({})
        self.assertFalse({"covers", "bays", "roofline", "zones", "bands", "motifs", "shops", "heads"} & plan.keys())


if __name__ == "__main__":
    unittest.main()
