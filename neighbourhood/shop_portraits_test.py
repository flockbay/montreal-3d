import copy
import unittest

from neighbourhood.shop_portraits import compile_portraits, fitted, held, left_over, tidy
from neighbourhood.shop_reading import faults

BAY = {"rail": None, "recess": 0, "leaf": None, "base": None, "cover": "none", "share": 0, "cover_color": None, "panes": 1}
READING = {
    "slug": "s1", "photo": "A", "seen": "clear", "name": "Chez Test", "same": "yes", "ground": 0.4, "span": [0.5, 5.5],
    "cladding": {"material": "brick", "color": "#804030"}, "fascia": None, "frame": {"color": "#202020", "thick": False},
    "bays": [
        {**BAY, "kind": "window", "left": 0.8, "right": 3.8, "bottom": 1.0, "top": 3.2, "panes": 3, "rail": 2.7},
        {**BAY, "kind": "door", "left": 3.9, "right": 5.0, "bottom": 0.5, "top": 3.2, "recess": 1.1},
    ],
    "signs": [{"type": "board", "left": 1, "right": 5, "bottom": 3.4, "top": 4.1, "board": "#ffffff", "ink": "#aa0000", "font": "serif", "text": "Chez Test", "small": "Dépanneur", "edge": None}],
    "awning": None, "lamps": None, "outside": [], "steps": 0, "corner": False,
}
WALL = {"faceA": [12.0, 0.0], "faceB": [0.0, 0.0]}


def store(key, a, b, name="Chez Test"):
    return {"key": key, "name": name, "a": [a, 0.0], "b": [b, 0.0], **WALL}


def unit(slug, s, **more):
    return {"slug": slug, "id": s["key"], "name": s["name"], "a": s["a"], "b": s["b"], "bottom": 0, "top": 3.2, "drawn": False, **more}


def shots(*slugs, date="2023-11-02"):
    return {k: [{"date": date}] for k in slugs}


def changed(**more):
    return {**copy.deepcopy(READING), **more}


class PortraitsTest(unittest.TestCase):
    def test_a_good_reading_has_no_faults_and_claims_are_refused(self):
        self.assertEqual(faults(READING), [])
        bad = changed()
        bad["signs"][0]["small"] = "Tél. 514 555-1234"
        self.assertEqual(len(faults(bad)), 1)

    def test_bays_fill_the_span_with_wall(self):
        bays = tidy(READING)
        self.assertEqual([b["kind"] for b in bays], ["pier", "window", "door", "pier"])
        self.assertEqual((bays[0]["left"], bays[-1]["right"]), (0.5, 5.5))
        for one, other in zip(bays, bays[1:]):
            self.assertAlmostEqual(one["right"], other["left"])

    def test_a_front_moves_the_mapped_ends_of_its_shop(self):
        s = store("k", 6, 0)
        _, plain, [moved] = compile_portraits([unit("s1", s)], {"s1": READING}, shots("s1"), [s])
        self.assertEqual((moved["a"], moved["b"]), ([5.5, 0], [0.5, 0]))
        p = plain["k"]
        self.assertEqual(p["bays"][1]["at"], [0.3, 3.3, 0.6, 2.8])
        self.assertEqual(p["bays"][2]["back"], 1.1)
        self.assertEqual(p["signs"][0]["at"], [0.5, 4.5, 3.0, 3.7])

    def test_neighbours_never_overlap(self):
        left, right = store("k", 6, 0), store("m", 11, 5, "Autre")
        other = changed(slug="s2", name="Autre", span=[-0.4, 5.0])
        _, plain, stores = compile_portraits(
            [unit("s1", left), unit("s2", right)], {"s1": READING, "s2": other}, shots("s1", "s2"), [left, right]
        )
        self.assertEqual(len(plain), 2)
        self.assertLessEqual(stores[0]["a"][0], stores[1]["b"][0] + 1e-6)

    def test_an_unread_shop_gives_way_to_a_read_front(self):
        self.assertEqual(left_over((4, 9), [[0, 6]]), (6, 9))

    def test_what_hangs_on_the_next_wall_stays_there(self):
        near = {"at": [1, 3, 3, 3.5]}
        p = held({"signs": [near, {"at": [6, 8, 3, 3.5]}], "awning": {"at": [2, 8, 2.8, 3.4], "color": "#ffffff"}}, 5)
        self.assertEqual(p["signs"], [near])
        self.assertEqual(p["awning"]["at"], [2, 5.5, 2.8, 3.4])
        self.assertNotIn("awning", held({"awning": {"at": [6, 8, 2.8, 3.4]}}, 5))

    def test_signs_wider_than_their_front_close_up_together(self):
        signs = [{"type": "letters", "at": [0, 3, 3, 3.5]}, {"type": "letters", "at": [3, 6, 3, 3.5]}]
        p = fitted({"signs": signs}, 5)
        self.assertEqual([s["at"][:2] for s in p["signs"]], [[0, 2.5], [2.5, 5]])
        self.assertEqual(fitted({"signs": signs}, 7), {"signs": signs})

    def test_the_newest_evidence_names_the_shop(self):
        s = store("k", 6, 0, "Ancien")
        other = changed(same="no", name="Nouveau")
        other["signs"][0]["text"] = "Nouveau"
        for date, name, sign in (("2026-11-02", "Nouveau", "Nouveau"), ("2023-11-02", "Ancien", "Ancien")):
            _, plain, [row] = compile_portraits([unit("s1", s)], {"s1": other}, shots("s1", date=date), [s])
            self.assertEqual((row["name"], plain["k"]["signs"][0]["text"], row["photoDate"]), (name, sign, date[:7]))

    def test_a_drawn_opening_keeps_its_own_width(self):
        s = store("k", 6, 1.6)
        u = unit("s1", s, id="1 rue X#0", drawn=True, top=2.9)
        drawn, _, _ = compile_portraits([u], {"s1": READING}, shots("s1"), [s])
        p = drawn["1 rue X#0"]
        self.assertEqual((p["bays"][0]["at"][0], p["bays"][-1]["at"][1]), (0, 4.4))
        self.assertEqual(max(b["at"][3] for b in p["bays"]), 2.9)


if __name__ == "__main__":
    unittest.main()
