import unittest

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import kit_depth as depth


def views(plan, z, uniform=False):
    l, r, h, *_ = plan["decks"][0]
    pair = []
    for side, x in enumerate((-2.5, 12.3)):
        pose, shift = [x, 2.4, 14.0], [side * 26, side * -4]
        image = np.full((1360, 1200, 3), 70, np.uint8)

        def project(x, y, d=z, pose=pose, shift=shift):
            u, v = arch.project(x, y, d, pose, shift)
            return round(u), round(v + 400)

        posts = np.linspace(l, r, 17)
        if not uniform:
            posts = posts[[0, 1, 3, 4, 5, 7, 10, 11, 12, 14, 16]]
        for post in posts:
            cv.line(image, project(post, h - 98), project(post, h), (225, 225, 225), 3)
        cv.line(image, project(l, h - 98), project(r, h - 98), (220, 220, 220), 4)
        cv.rectangle(image, project(l, h), project(r, h + 18), (240, 240, 240), -1)
        if not uniform:
            for trim in [l + 29, l + 48, l + 117, l + 277]:
                cv.line(
                    image, project(trim, h), project(trim, h + 18), (115, 115, 115), 4
                )
        edge = (l, r)[side]
        poly = np.array(
            [
                project(edge, h),
                project(edge, h + 18),
                project(edge, h + 18, 0),
                project(edge, h, 0),
            ]
        )
        cv.fillConvexPoly(image, poly, (180, 180, 180))
        pair.append(
            {
                "image": image,
                "pose": pose,
                "shift": shift,
                "registered": True,
                "id": str(side),
            }
        )
    return pair


class DepthTest(unittest.TestCase):
    def setUp(self):
        self.plan = {
            "decks": [[404, 712, 312, 1.1, "plain"]],
            "wall": [200, 0, 1000, 840],
            "openings": [["glazed", 500, 99, 580, 312]],
            "details": [],
        }

    def test_recovers_side_returns_without_moving_door_or_corners(self):
        pair = views(self.plan, 1.38)
        part = depth.fit(self.plan, 8, pair)
        self.assertIsNotNone(part)
        d = part["decks"][0]
        self.assertEqual(d["before"], self.plan["decks"][0])
        self.assertEqual(d["after"][:3], d["before"][:3])
        self.assertAlmostEqual(d["after"][3], 1.38, delta=0.08)
        self.assertEqual(
            depth.fit(self.plan, 8, pair[::-1])["decks"][0]["after"], d["after"]
        )

    def test_does_not_invent_returns_from_repeated_posts(self):
        pair = views(self.plan, 1.38)
        for view in pair:
            view["image"][:] = 0
            view["image"][:, ::20] = 230
        self.assertIsNone(depth.fit(self.plan, 8, pair))

    def test_rejects_weak_baseline_and_failed_registration(self):
        pair = views(self.plan, 1.38)
        self.assertIsNone(depth.fit(self.plan, 8, pair[:1]))
        self.assertIsNone(depth.fit(self.plan, 8, pair[:1] * 2))
        pair[0]["registered"] = False
        self.assertIsNone(depth.fit(self.plan, 8, pair))

    def test_rejects_no_projection_and_unsupported_posts(self):
        self.assertIsNone(depth.fit(self.plan, 8, views(self.plan, 0)))
        self.plan["details"].append([450, 450, 8, 284, 190, 8, "#aaaabb"])
        self.assertIsNone(depth.fit(self.plan, 8, views(self.plan, 1.38)))

    def test_rejects_repeated_peak_and_diverging_rail(self):
        z = depth.DEPTHS
        first = np.exp(-(((z - 1.0) / 0.05) ** 2))
        second = np.exp(-(((z - 1.4) / 0.05) ** 2))
        geom = np.full_like(z, 0.85)
        for stripes in ([first, second], [first + second, first + second]):
            result, _ = depth.infer(np.array(stripes), geom, 1.2, 0.04)
            self.assertTrue(result["reason"])
            self.assertEqual(result["selected"], 1.2)

    def test_uniform_pickets_without_marks_leave_ambiguous_depth_unchanged(self):
        part, rows = depth.assess(self.plan, 8, views(self.plan, 1.38, uniform=True))
        self.assertIsNone(part)
        self.assertTrue(rows[0]["reason"])
        self.assertEqual(rows[0]["selected"], 1.1)

    def test_depth_is_consistent_with_the_returned_parameters(self):
        part = depth.fit(self.plan, 8, views(self.plan, 1.38))
        z = part["decks"][0]["after"][3]
        self.assertEqual(part["decks"][0]["z"], z)
        self.assertEqual(part["parameters"]["Projection"], f"{z:.2f} m")
        self.assertGreater(part["bounds"][-1], z)

    def test_bad_camera_depth_is_not_evidence(self):
        pair = views(self.plan, 1.38)
        pair[0]["pose"][2] = 1.38
        self.assertIsNone(depth.fit(self.plan, 8, pair))

    def test_all_stacked_decks_use_one_physical_projection(self):
        self.plan["decks"].append([404, 712, 593, 1.1, "plain"])
        self.plan["openings"].append(["glazed", 500, 377, 580, 593])
        pair = views(self.plan, 1.38)
        lower = views({"decks": self.plan["decks"][1:]}, 1.38)
        for v, w in zip(pair, lower, strict=True):
            v["image"] = np.maximum(v["image"], w["image"])
        part = depth.fit(self.plan, 8, pair)
        self.assertIsNotNone(part)
        self.assertEqual([d["z"] for d in part["decks"]], [1.38, 1.38])

    def test_no_partial_move_when_matching_storey_is_hidden(self):
        self.plan["decks"].append([404, 712, 593, 1.1, "plain"])
        self.plan["openings"].append(["glazed", 500, 377, 580, 593])
        self.assertIsNone(depth.fit(self.plan, 8, views(self.plan, 1.38)))


@unittest.skipUnless(
    (depth.kit.AVENUE / "source.json").exists(), "Private source crops required"
)
class FreezeTest(unittest.TestCase):
    def test_reports_every_address_without_modifying_frozen_drawings(self):
        src = depth.kit.avenue.frozen()
        signatures = depth.kit.signature(src)
        result = depth.freeze(src)
        self.assertEqual(signatures, depth.kit.signature(src))
        self.assertEqual(result.keys(), src.keys())
        for k, v in result.items():
            plan = src[k]["first"] | src[k]["changes"]
            self.assertEqual(v["source"], src[k]["signature"])
            self.assertNotEqual(bool(v["reason"]), bool(v["parts"]))
            model = depth.kit.construct(plan, src[k]["width"], v["parts"])
            self.assertEqual(v["model"], depth.kit.signature(model))
