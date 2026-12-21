import copy
import unittest

from neighbourhood import block_avenue, kit


class SelectionTest(unittest.TestCase):
    def test_camera_separation(self):
        sources = block_avenue.frozen()
        kit.check_cameras(sources, kit.RESERVED)
        for field in ("reserved", "working"):
            changed = dict(kit.RESERVED)
            changed["7477"] = (
                sources["7434"][field]
                if field == "reserved"
                else sources["7434"][field][0]
            )
            with self.assertRaises(ValueError):
                kit.check_cameras(sources, changed)
        with self.assertRaises(ValueError):
            kit.check_cameras(sources, {})

    def test_ambiguous_pairs(self):
        views = [
            {"id": "1", "pose": [0, 2, 10], "registered": True},
            {"id": "2", "pose": [0, 2, 10], "registered": True},
        ]
        self.assertIsNotNone(kit.reason(views, 7))
        views[1]["pose"][0] = 10
        self.assertIsNone(kit.reason(views, 7))
        views[1]["registered"] = False
        self.assertIsNotNone(kit.reason(views, 7))

    def test_geometry_signature(self):
        base = block_avenue.frozen()["7410"]
        w = base["width"]
        plan = base["first"] | base["changes"]
        model = kit.construct(plan, w, {})
        data = copy.deepcopy(model)
        data["boxes"][0][0] += 0.001
        self.assertNotEqual(kit.signature(data), kit.signature(model))

    def test_real_pair(self):
        for key in ("7477", "7410"):
            row = block_avenue.frozen()[key]
            views = kit.working(key, row)
            self.assertEqual([v["id"] for v in views], row["working"][:2])
            self.assertEqual(views[0]["image"].shape[0], 1360)


class AuditTest(unittest.TestCase):
    def test_projection_and_occlusion(self):
        from neighbourhood.kit_review import distances

        view = {"pose": [4, 2.4, 12], "shift": [0, 0]}
        before = [0, 5, 0]
        after = [0.25, 5, 0]
        self.assertEqual(
            distances(view, 8, [(before, after)] * 2, [[625, 760], None]), [[25, 0]]
        )
        with self.assertRaises(ValueError):
            distances(view, 8, [(before, after)], [])

    def test_freeze(self):
        from neighbourhood.kit_review import rebuild

        base = block_avenue.frozen()["7410"]
        fit = {"source": base["signature"], "parts": {}, "model": "stale"}
        with self.assertRaises(ValueError):
            rebuild(base, fit)


class StackTest(unittest.TestCase):
    @unittest.skipUnless(
        (kit.AVENUE / "7489-0.jpg").exists(), "Private working pair required"
    )
    def test_repeated_slab_alignment(self):
        row = block_avenue.frozen()["7489"]
        p = row["first"] | row["changes"]
        result = kit.family("balcony").fit(p, row["width"], kit.working("7489", row))
        self.assertTrue(result["decks"])
        self.assertEqual(len({d["z"] for d in result["decks"]}), 1)

    def test_support_attaches_to_fitted_slab(self):
        s = block_avenue.frozen()["7331"]
        plan = s["first"] | s["changes"]
        prior = plan["decks"][0]
        fit = {
            "decks": [
                {"index": 0, "before": prior, "after": [412, 806, 20, 1.4, "plain"]}
            ]
        }
        kit.family("balcony").apply(plan, s["width"], fit)
        post = next(d for d in plan["details"] if d[3] > 650)
        self.assertEqual(post[1] - post[3] / 2, 20)
        self.assertEqual(post[1] + post[3] / 2, 748)
        self.assertLessEqual(post[4] + post[5] / 2, 140)
