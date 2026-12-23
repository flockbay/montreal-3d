import unittest

from neighbourhood import house_drawing as hd
from neighbourhood.house_drawing_test import HOUSE, opening, px, py, reading
from neighbourhood.house_lane import corrected, lanes


def seen(lane, **changes):
    """The reading of a home whose camera stood `lane` times as far as recorded."""
    front = HOUSE["views"]["front"]
    eye = px(front["x"] - HOUSE["origin"])

    def moved(box):
        return [eye + (box[0] - eye) / lane, py(2.4) + (box[1] - py(2.4)) / lane, eye + (box[2] - eye) / lane, py(2.4) + (box[3] - py(2.4)) / lane]

    r = reading(openings=[opening("w", "window", "window", 5, 6, 1, 2.5), opening("d", "solid_door", "entrance", 2, 3, 0, 2.2)], **changes)
    l, t, right, g = moved([r["edges"]["left"], r["edges"]["roof"], r["edges"]["right"], r["edges"]["ground"]])
    return {**r, "edges": dict(left=l, roof=t, right=right, ground=g), "openings": [{**o, "box": moved(o["box"])} for o in r["openings"]]}


def home(number, street="Rue Boyer", drive="a"):
    views = {k: {**v, "drive": drive} for k, v in HOUSE["views"].items()}
    return {**HOUSE, "name": f"{number} {street}", "views": views}


class HouseLaneTest(unittest.TestCase):
    def test_a_drive_closer_than_recorded_no_longer_enlarges_the_homes(self):
        true, _ = hd.draw(HOUSE, seen(1))
        for lane in (0.85, 1.15):
            plans, notes = hd.draw(corrected(home(101), lane), seen(lane))
            self.assertEqual(plans["f1"]["wall"], true["f1"]["wall"])
            for a, b in zip(plans["f1"]["openings"], true["f1"]["openings"], strict=True):
                self.assertEqual(a[0], b[0])
                for u, v in zip(a[1:], b[1:]):
                    self.assertAlmostEqual(u, v, delta=2)
            self.assertAlmostEqual(notes["stretch"], 1, places=2)

    def test_lanes_come_from_the_same_side_and_drive(self):
        homes = [(n, home(n), seen(0.88 if n % 2 else 1.07)) for n in range(100, 114)]
        homes += [(n, home(n, drive="b"), seen(1.2)) for n in range(101, 104, 2)]
        found = lanes(homes + [(999, home(115), {**seen(1), "edges": {**seen(1)["edges"], "left": None}})])
        self.assertAlmostEqual(found[105], 0.88, places=2)
        self.assertAlmostEqual(found[104], 1.07, places=2)
        self.assertAlmostEqual(found[999], 0.88, places=2)
        misread = [(n, home(n), seen(0.75 if n % 4 == 1 else 0.95)) for n in range(101, 120, 2)]
        survey = {h["name"]: 7.7 for _, h, _ in misread}
        near = lanes([(n, h, {**r, "edges": {**r["edges"], "ground": py(0), "roof": py(8 / 0.95)}}) for n, h, r in misread], survey)
        self.assertAlmostEqual(near[109], 0.95, places=2)
        self.assertEqual(lanes([(1, home(1, "Rue Seule"), seen(0.8))]), {})

    def test_homes_share_a_ground_line_whatever_the_drive(self):
        size = {"size": [900, 900]}
        level = hd.street_level({"a": HOUSE | size}, {"a": seen(1)})
        eye = HOUSE["views"]["front"]["h"]
        for lane in (0.8, 1.4):
            reading = seen(lane)
            # The camera height is known, so only the wall's distance below it scales.
            ground = 900 - (eye - (eye - level) / lane + hd.BELOW) * HOUSE["scale"]
            reading["edges"] = {**reading["edges"], "ground": ground}
            house = corrected(home(101) | size, lane)
            self.assertAlmostEqual(hd.street_level({"a": house}, {"a": reading}), level, places=2)
            self.assertAlmostEqual(hd.Frame(house, reading, level).ground, ground, delta=1)


if __name__ == "__main__":
    unittest.main()
