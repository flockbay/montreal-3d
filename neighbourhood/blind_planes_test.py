import unittest

from neighbourhood import blind_planes as planes


class WallPlanes(unittest.TestCase):
    def setUp(self):
        self.face = {"address": "1 rue Test", "a": [4, 0], "b": [0, 0]}
        self.extra = dict(self.face, a=[7, 2], b=[4, 2])
        self.roof = {"id": 31, "faces": [self.face, self.extra]}
        self.eye = {"id": "10", "x": 0, "z": 9, "h": 2.4}
        self.master = {
            "id": "a",
            "roof": 31,
            "name": self.face["address"],
            "width": 4,
            "height": 8,
            "a": self.face["a"],
            "b": self.face["b"],
            "views": [self.eye],
            "reserved": dict(self.eye, id="11", x=2),
        }

    def test_extra_views_follow_shifted_wall_without_camera_reassignment(self):
        rows, rejected = planes.extend([self.master], [self.roof])
        master, extra = rows
        self.assertIs(master, self.master)
        self.assertEqual(extra["id"], "ap1")
        self.assertEqual(extra["parent"], "a")
        self.assertEqual(extra["width"], 3)
        self.assertEqual(extra["views"], [dict(self.eye, x=-3.5, z=7)])
        self.assertEqual(extra["reserved"], dict(self.eye, id="11", x=-1.5, z=7))
        self.assertFalse(rejected)

    def test_only_distinct_same_facing_segments_on_matching_roof_and_address(self):
        self.roof["faces"].extend(
            [
                self.extra,
                dict(self.extra, address="3 rue Test"),
                dict(self.extra, a=[4, 5]),
                dict(self.extra, a=[1, 2]),
                dict(self.extra, a=[10, 2], b=[7, 2]),
            ]
        )
        second = dict(self.master, id="b", name="2 rue Test")
        rows, _ = planes.extend(
            [self.master, second], [self.roof, dict(self.roof, id=32)]
        )
        self.assertEqual([r["id"] for r in rows], ["a", "b", "ap1", "ap2"])

    def test_impossible_cameras_are_counted_and_never_replaced(self):
        self.master["views"].append(dict(self.eye, id="12", z=1))
        self.master["reserved"]["z"] = 2
        rows, rejected = planes.extend([self.master], [self.roof])
        self.assertEqual(len(rejected), 2)
        self.assertEqual([v["id"] for v in rows[1]["views"]], ["10"])
        self.assertIsNone(rows[1]["reserved"])

    def test_no_usable_working_camera_leaves_parent_alone(self):
        self.master["views"][0]["z"] = 1
        rows, rejected = planes.extend([self.master], [self.roof])
        self.assertEqual(rows, [self.master])
        self.assertEqual(len(rejected), 1)
