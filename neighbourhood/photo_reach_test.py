import json
import unittest

from neighbourhood import photo_reach as reach
from neighbourhood.block_projection import MTM

# A front eight metres wide that looks south onto the street.
FACE = {"a": [4, 0], "b": [-4, 0], "width": 8, "height": 9}


def photo(x, y, **other):
    lon, lat = MTM.transform(295300 + x, 5045000 - y, direction="INVERSE")
    return {
        "lon": lon, "lat": lat, "captured_at": "1570202070000", "camera_type": "spherical",
        "computed_rotation": "[1.5707963, 0, 0]", "computed_compass_angle": 0, "width": "400", "height": "300", **other,
    }


def block(x0, y0, x1, y1):
    return {"rings": [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]]}


HOME = block(-4, -12, 4, 0)


class ReachTest(unittest.TestCase):
    def views(self, metas, *others):
        return [v["id"] for v in reach.Reach(metas, [HOME, *others]).views(FACE)]

    def test_a_building_between_hides_the_home(self):
        metas = {"open": photo(-1, 12), "behind": photo(1, -20)}
        self.assertEqual(self.views(metas), ["open"])
        self.assertEqual(self.views(metas, block(-9, 3, 9, 8)), [])

    def test_the_attached_neighbour_hides_nothing(self):
        self.assertEqual(self.views({"open": photo(-9, 10)}, block(-14, -12, -4, 0.6)), ["open"])

    def test_a_flat_photo_must_point_at_the_home(self):
        turned = {"camera_type": "perspective", "camera_parameters": "[0.5, 0, 0]"}
        north = photo(0, 14, **turned, computed_rotation=json.dumps([1.5707963, 0.0001, 0]))
        south = photo(0, 14, **turned, computed_rotation=json.dumps([0.0001, 2.2214, -2.2214]))
        self.assertEqual(self.views({"north": north, "south": south}), ["north"])


if __name__ == "__main__":
    unittest.main()
