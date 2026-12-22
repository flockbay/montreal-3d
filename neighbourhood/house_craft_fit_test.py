import unittest

from neighbourhood import house_craft
from neighbourhood.house_detail import listed, rescaled


def opening(key, **extra):
    return {
        "id": key, "division": "none", "panes": [1, 1], "transom": False, "frame": "#FFFFFF", "leaf": "#112233",
        "behind": "dark", "head": "flat", "head_color": "#C8BBA6", "sill": True, "curved": False, "seen": "clear", **extra,
    }


def detail(**extra):
    return {
        "openings": [opening("w1")],
        "wall": {"brick": "#884433", "second": "", "mix": "strong", "mortar": "light", "ivy": []},
        "roof_edge": {"flashing": "", "courses": 9, "pattern": "none"},
        "ironwork": {"style": "nonsense", "posts": "none", "floor_edge": "", "underside": "none", "underside_color": ""},
        "fixtures": [], "garden": [], **extra,
    }


def fitted(d):
    plan = {
        "wall": [100, 100, 700, 800], "trim": "#eeeeee", "door": "#334455", "brick": "#884433",
        "surface": "smooth_brick", "heads": {"style": "arch"}, "lintel": True,
    }
    house_craft.fit(plan, d, lambda v: v, lambda v: v, {"w1": ["sash", 200, 200, 300, 400]}, lambda _: True)
    return plan


class Fit(unittest.TestCase):
    def test_a_look_belongs_to_its_opening_and_bad_values_fall_back(self):
        plan = fitted(detail(openings=[opening("w1", division="unknown", panes=[], frame="white")]))
        shown = plan["looks"][("sash", 200, 200, 300, 400)]
        self.assertEqual(shown["frame"], "#eeeeee")
        self.assertEqual(shown["rest"][0], "")
        self.assertEqual(shown["rest"][2:4], [1, 1])
        self.assertEqual(plan["surface"], "mixed_brick")
        self.assertEqual((plan["craft"]["rail"], plan["craft"]["courses"]), ("plain", 4))
        self.assertNotIn("heads", plan)

    def test_a_close_crop_corrects_a_door_unless_it_was_a_guess(self):
        shown = {"leaf": "#111111", "rest": ["half", "dark", 1, 1, 0, "none"]}
        door = {"id": "d", "sidelights": "both", "glass": "oval", "face": "flat", "transom": True, "leaf": "#EEEEEE", "sure": True}
        fixed = house_craft.closer(shown, door)
        self.assertEqual((fixed["leaf"], fixed["rest"][4:]), ("#eeeeee", [1, "none", "both", "oval", "flat"]))
        self.assertIs(house_craft.closer(shown, {**door, "sure": False}), shown)
        self.assertIs(house_craft.closer(shown, None), shown)

    def test_fixtures_stay_on_the_wall_and_short_downspouts_go(self):
        def pipe(x, y, bottom):
            return {"kind": "downspout", "x": x, "y": y, "bottom": bottom, "color": "#4A4A48"}

        plan = fitted(detail(fixtures=[pipe(712, 110, 790), pipe(900, 110, 790), pipe(300, 200, 230)]))
        self.assertEqual(plan["fixtures"], [["downspout", 694, 110, 790, "#4a4a48"]])

    def test_ivy_and_gardens_are_cut_at_the_ends_of_the_wall(self):
        d = detail(garden=[{"kind": "shrub", "left": 50, "right": 200, "height_m": 9, "color": "", "depth": "wall"}])
        d["wall"]["ivy"] = [[0, 300, 250, 900], [690, 300, 900, 500]]
        plan = fitted(d)
        self.assertEqual(plan["garden"], [["shrub", 100, 200, 500, "#5b7040", "wall"]])
        self.assertEqual(plan["ivy"], [[100, 300, 250, 800]])


class Scale(unittest.TestCase):
    def test_pixels_return_to_the_first_frame(self):
        d = detail(fixtures=[{"kind": "lamp", "x": 400, "y": 200, "bottom": 220, "color": ""}])
        d["wall"]["ivy"] = [[20, 40, 60, 80], [1, 2]]
        back = rescaled(d, 2)
        self.assertEqual([back["fixtures"][0][k] for k in ("x", "y", "bottom")], [200, 100, 110])
        self.assertEqual(back["wall"]["ivy"], [[10, 20, 30, 40]])
        self.assertEqual(d["fixtures"][0]["x"], 400)

    def test_known_openings_are_listed_in_sharp_pixels(self):
        reading = {"openings": [{"id": "w1", "kind": "sash", "box": [1, 2, 3, 4]}], "edges": {"left": 5, "right": None}}
        self.assertIn('"box": [2, 4, 6, 8]', listed(reading, 2))
        self.assertIn('"right": null', listed(reading, 2))


if __name__ == "__main__":
    unittest.main()
