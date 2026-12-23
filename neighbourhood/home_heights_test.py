import unittest

from neighbourhood.home_heights import best, measure, settle, usual, volumes
from neighbourhood.house_facts import carry, known
from neighbourhood.house_release import leveled

import shapely as sh

WIDE = {"rings": [[[0, 0], [20, 0], [20, 10], [0, 10]]], "h": 7}
FACTS = {"wall": "#80534A", "material": "mixed_brick", "floors": 3, "stair": "left", "balcony": False, "iron": "none"}


def area(rings):
    return sh.Polygon(rings[0], rings[1:]).area


class Heights(unittest.TestCase):
    def test_the_survey_wins_when_it_agrees_with_the_floors(self):
        self.assertEqual(best(10.3, 0.2, 3, 1921), 10.3)

    def test_the_floors_replace_a_missing_or_uneven_survey(self):
        self.assertEqual(best(None, 9, 2, 1921), usual(2))
        self.assertEqual(best(1.0, 0.1, 2, 1921), usual(2))
        self.assertEqual(best(12.0, 3.0, 2, 1921), usual(2))
        self.assertIsNone(best(None, 9, 0, 1921))

    def test_a_home_can_have_gained_one_floor_since_the_survey(self):
        self.assertEqual(best(4.5, 0.1, 2, 1921), usual(2))
        self.assertLess(best(4.5, 0.1, 4, 1921), usual(4))
        self.assertEqual(best(4.5, 0.1, 4, 2019), usual(4))

    def test_a_home_drawn_from_photos_keeps_the_height_they_showed(self):
        class Low:
            def home(self, face):
                return 4.0, 0.1, 50

        face = {"address": "a", "a": [0, 0], "b": [10, 0], "floors": 2, "year": 1900}
        roof = WIDE | {"center": [10, 5], "faces": [face]}
        district = {"buildings": [roof], "heights": [0] * (513 * 449)}
        self.assertEqual(measure(district, Low(), {"a": 12}), 1)
        self.assertEqual(face["h"], 12)
        self.assertEqual(measure(district, Low(), {"a": 7.6}), 0)
        self.assertNotIn("h", face)

    def test_a_shared_roof_is_divided_between_its_homes(self):
        # The street runs along the edge at z = 0 and the homes stand behind it.
        faces = {"a": [({"a": [0, 0], "b": [10, 0]}, 7)], "b": [({"a": [10, 0], "b": [20, 0]}, 10)]}
        homes = volumes(WIDE, faces)
        self.assertEqual({h["h"] for h in homes}, {7, 10})
        for home in homes:
            self.assertAlmostEqual(area(home["rings"]), 100, delta=3)
        parts = leveled(WIDE["rings"], WIDE | {"homes": homes})
        self.assertAlmostEqual(sum(area(p) for p, _ in parts), 200, delta=1)
        self.assertEqual({h for _, h in parts}, {7, 10})

    def test_homes_that_meet_at_a_corner_never_alternate(self):
        fronts = {
            "wide": [({"a": [0, 0], "b": [20, 0]}, 7)],
            "corner": [({"a": [20, 0], "b": [20, 10]}, 10)],
            "above": [({"a": [0.4, 0], "b": [9.6, 0]}, 12)],
        }
        for order in (fronts, dict(reversed(fronts.items()))):
            homes = volumes(WIDE, order)
            self.assertLessEqual(len(homes), 3)
            for home in homes:
                self.assertEqual(len(home["rings"]), 1)
                self.assertLess(len(home["rings"][0]), 9)

    def test_a_home_without_a_roof_takes_the_one_behind_it(self):
        front = {"a": [0, 0], "b": [9, 0], "h": 12}
        settle(WIDE | {"faces": [front], "homes": [{"h": 10, "rings": WIDE["rings"]}]})
        self.assertEqual(front["h"], 10)

    def test_an_even_roof_stays_whole(self):
        self.assertEqual(leveled(WIDE["rings"], WIDE), [(WIDE["rings"], 7)])


class Facts(unittest.TestCase):
    def test_only_what_was_seen_is_kept(self):
        self.assertEqual(known(FACTS), {"brick": "#80534a", "surface": 2, "stair": "left"})
        hidden = FACTS | {"wall": "none", "material": "unsure", "stair": "unsure"}
        self.assertEqual(known(hidden), {})

    def test_facts_reach_every_wall_of_the_home_and_no_other(self):
        faces = [{"address": "a"}, {"address": "a"}, {"address": "b", "seen": {"brick": "#000000"}}]
        carry({"buildings": [{"faces": faces}]}, {"a": FACTS})
        self.assertEqual([f.get("seen", {}).get("stair") for f in faces], ["left", "left", None])


if __name__ == "__main__":
    unittest.main()
