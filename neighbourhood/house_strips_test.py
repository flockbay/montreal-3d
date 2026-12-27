"""A narrow strip of mapped wall that stands level with the home next door."""

import tempfile
import unittest
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import house_strips as hs
from neighbourhood.house_colour import lab
from neighbourhood.house_views import MARGIN


def row(key, left, right, out=0.0, **more):
    """A mapped wall seen from the street, which lies towards positive y."""
    return dict(id=key, name=key[:2], roof=1, a=[float(right), out], b=[float(left), out], width=float(right - left), **more)


def plan(brick, top, **more):
    return dict(
        wall=[200, top, 900, 860], brick=brick, cornice=False, surface="cut_stone", openings=[], decks=[], garageFloors=[],
        details=[[550.0, 840, 700.0, 40, 0.5, 3, "#777777", 6]], **more,
    )


class HouseStripsTest(unittest.TestCase):
    def setUp(self):
        self.rows = [row("f1", 0, 7), row("f1q0", 7, 7.9, 2.0, parent="f1"), row("f2", 7.9, 15, 2.0)]
        self.plans = {
            "f1": plan("#aa0000", 60), "f1q0": plan("#aa0000", 60),
            "f2": plan("#00bb00", 160, eaves=[[200, 900, 160, 35, 91, "#111111"]], bands=[
                dict(left=200, right=900, top=200, bottom=210, color="#222222"), dict(left=500, right=900, top=300, bottom=310, color="#333333"),
            ], roofline=dict(steps=[], piers=[dict(x=890, width=20, rise=40)], cap="#444444")),
        }

    def dressed(self):
        hs.dress(self.rows, self.plans, {r["id"]: r for r in self.rows})
        return self.plans["f1q0"]

    def test_it_looks_like_the_wall_it_continues(self):
        strip = self.dressed()
        self.assertEqual((strip["brick"], strip["wall"]), ("#00bb00", [200, 160, 290, 860]))
        self.assertEqual(strip["eaves"], [[200, 290, 160, 35, 91, "#111111"]])

    def test_it_keeps_its_own_look_where_the_photo_shows_its_own_colour(self):
        # Found on 5855 Christophe-Colomb, whose grey end was drawn in the brown brick of the next home.
        for seen, brick in (("#a80808", "#aa0000"), ("#08b808", "#00bb00"), ("#555555", "#00bb00"), (None, "#00bb00")):
            self.setUp()
            hs.dress(self.rows, self.plans, {r["id"]: r for r in self.rows}, lambda key: seen and lab(seen))
            self.assertEqual(self.plans["f1q0"]["brick"], brick)

    def test_colour_of_a_strip_is_read_where_the_photo_shows_the_home(self):
        # The photo shows this home 1 m to the right of its place on the map: its last metre is blue.
        image = np.full((400, 700, 3), 255, np.uint8)
        x = lambda metres: round((metres + 1 + MARGIN) * 50)
        image[:, x(0):x(8)], image[:, x(7):x(8)] = (0, 0, 170), (170, 0, 0)
        house = dict(width=8.0, scale=50, origin=-4.0, size=[700, 400], views={}, walls=[["f1", 0.0, 7.0, 0.0], ["f1q0", 7.0, 8.0, 2.0]])
        reading = dict(edges=dict(left=x(0), right=x(8), roof=20, ground=380), openings=[])
        with tempfile.TemporaryDirectory() as folder:
            cv.imwrite(f"{folder}/front.jpg", image, [cv.IMWRITE_JPEG_QUALITY, 100])
            self.assertLess(np.linalg.norm(hs.photographed(Path(folder), house, reading, "f1q0") - lab("#0000aa")), 6)
            hidden = {**reading, "edges": {**reading["edges"], "right": None}}
            self.assertIsNone(hs.photographed(Path(folder), house, hidden, "f1q0"))
        self.assertIsNone(hs.photographed(Path(folder), house, reading, "f1q0"))

    def test_only_what_reaches_the_shared_end_goes_on_across_it(self):
        strip = self.dressed()
        self.assertEqual(strip["bands"], [dict(left=200, right=290, top=200, bottom=210, color="#222222")])
        self.assertEqual(strip["details"], [[245.0, 840, 90, 40, 0.5, 3, "#777777", 6]])
        self.assertNotIn("roofline", strip)

    def test_beside_a_gable_it_is_as_high_as_the_eave(self):
        self.plans["f2"]["gable"] = dict(eave=250)
        self.assertEqual(self.dressed()["wall"][1], 250)

    def test_a_strip_level_with_its_own_front_stays_as_read(self):
        self.rows[1]["a"][1] = self.rows[1]["b"][1] = self.rows[2]["a"][1] = self.rows[2]["b"][1] = 0.1
        self.assertEqual(self.dressed()["brick"], "#aa0000")

    def test_a_strip_away_from_the_next_wall_stays_as_read(self):
        self.rows[2]["a"][1] = self.rows[2]["b"][1] = 0.0
        self.assertEqual(self.dressed()["brick"], "#aa0000")

    def test_a_strip_with_a_door_or_a_wider_section_stays_as_read(self):
        self.plans["f1q0"]["openings"] = [["glazed", 210, 600, 280, 860]]
        self.assertEqual(self.dressed()["brick"], "#aa0000")
        self.plans["f1q0"]["openings"] = []
        self.rows[1] = row("f1q0", 6, 7.9, 2.0, parent="f1")
        self.assertEqual(self.dressed()["brick"], "#aa0000")

    def test_a_strip_whose_neighbour_was_not_read_stays_as_read(self):
        del self.plans["f2"]
        self.assertEqual(self.dressed()["brick"], "#aa0000")


if __name__ == "__main__":
    unittest.main()
