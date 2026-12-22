import unittest

from neighbourhood import house_drawing as hd
from neighbourhood.house_check import doubts, usual_stretch
from neighbourhood.house_drawing_test import HOUSE, opening, reading


def whole(**changes):
    r = reading(**changes)
    return {"trim": {"shops": []}, "insets": [], **r}


def check(r, **facts):
    plans, notes = hd.draw(HOUSE, {k: v for k, v in r.items() if k not in ("trim", "insets")})
    return doubts(r, plans, notes, **facts)


ROW = [
    opening("d", "solid_door", "entrance", 1, 2, 0, 2.1),
    opening("w", "window", "window", 3, 4.5, 1, 2.2),
    opening("v", "window", "window", 5.5, 7, 1, 2.2),
]


class CheckTest(unittest.TestCase):
    def test_a_plain_home_passes(self):
        self.assertEqual(check(whole(openings=ROW), floors=1), [])

    def test_hidden_openings_hold_a_home_back(self):
        hidden = [{**o, "seen": "inferred"} for o in ROW]
        self.assertEqual(check(whole(openings=hidden)), ["mostly hidden"])

    def test_openings_seen_through_leaves_still_count(self):
        partly = [{**o, "seen": "partly"} for o in ROW]
        self.assertEqual(check(whole(openings=partly)), [])

    def test_a_home_needs_a_way_in_unless_it_stands_on_a_corner(self):
        r = whole(openings=ROW[1:])
        self.assertIn("no entrance", check(r))
        self.assertNotIn("no entrance", check(r, corner=True))

    def test_an_upper_front_door_needs_a_stair(self):
        up = opening("u", "solid_door", "entrance", 3, 4, 3.4, 5.4, floor=2)
        self.assertIn("upper door without a stair", check(whole(openings=[*ROW, up])))

    def test_a_storey_with_a_lone_window_was_not_fully_seen(self):
        up = opening("u", "window", "window", 3, 4, 3.4, 5.4, floor=2)
        self.assertIn("too few openings", check(whole(openings=[*ROW[:2], up])))
        self.assertEqual(check(whole(openings=[*ROW, up])), [])

    def test_the_side_of_a_corner_home_may_be_mostly_brick(self):
        up = opening("u", "window", "window", 3, 4, 3.4, 5.4, floor=2)
        self.assertEqual(check(whole(openings=[up]), corner=True, side=True), [])

    def test_storeys_two_away_from_the_records(self):
        self.assertIn("storeys differ from the city's records", check(whole(openings=ROW), floors=3))

    def test_a_front_with_neither_end_in_sight(self):
        r = whole(openings=ROW)
        self.assertEqual(check({**r, "edges": {**r["edges"], "right": None}}), [])
        self.assertIn("no end in sight", check({**r, "edges": {**r["edges"], "left": None, "right": None}}))

    def test_a_door_far_higher_than_its_steps_reach(self):
        high = opening("d", "solid_door", "entrance", 1, 2, 2.6, 4.7)
        step = {"door": "d", "risers": 5, "steps_x": None, "landing_left": None, "landing_right": None}
        self.assertIn("steps do not reach the door", check(whole(openings=[high, *ROW[1:]], entrance_steps=[step])))
        fits = {**step, "risers": 12}
        self.assertNotIn("steps do not reach the door", check(whole(openings=[high, *ROW[1:]], entrance_steps=[fits])))

    def test_a_home_as_wide_as_its_neighbours_read_is_let_through(self):
        plans, notes = hd.draw(HOUSE, reading(openings=ROW))
        notes = {**notes, "stretch": 0.82}
        self.assertIn("width differs from the map", doubts(whole(openings=ROW), plans, notes))
        self.assertEqual(doubts(whole(openings=ROW), plans, notes, usual=0.88), [])
        self.assertIn("width differs from the map", doubts(whole(openings=ROW), plans, notes, usual=1.02))

    def test_the_usual_stretch_comes_from_the_same_side_of_the_street(self):
        names = {str(n): f"{n} Rue Boyer" for n in range(100, 114)}
        notes = {k: {"stretch": 0.88 if int(k) % 2 else 1.07} for k in names}
        notes["101"] = {"stretch": 0.6}
        usual = usual_stretch(names, notes)
        self.assertEqual((usual["101"], usual["103"], usual["100"]), (0.88, 0.88, 1.07))
        self.assertEqual(usual_stretch({"100": names["100"]}, notes), {})


if __name__ == "__main__":
    unittest.main()
