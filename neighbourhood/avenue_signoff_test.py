import gzip
import json
import unittest
from neighbourhood.avenue_review import WORK, read
from neighbourhood.avenue_access import fence_runs


class SignoffTest(unittest.TestCase):
    def test_rendered_yard_has_the_observed_panels(self):
        from neighbourhood.avenue_release import PUBLIC

        with gzip.open(PUBLIC / "district/facades.bin") as f:
            rows = {
                r["name"][:4]: r
                for r in json.load(f)
                if r["name"].endswith("avenue De Chateaubriand")
            }
        left, right = rows["7473"], rows["7469"]
        self.assertEqual(len(list(fence_runs(left))), 2)
        self.assertEqual(len(list(fence_runs(right))), 1)
        self.assertTrue(all(a[0] > 0 for _, _, a, b, *_ in fence_runs(right)))
        self.assertFalse(
            any(
                a[2] > 3 and abs(b[2] - a[2]) > 0.6 and a[0] < 0
                for a, b, *_ in right["rods"]
            )
        )
        import shapely as sh

        front = sh.LineString([right["a"], right["b"]])
        centers = [
            front.project(sh.Point(x, z), normalized=True)
            for x, z, _ in right["hedges"]
        ]
        self.assertTrue(any(0.4 < u < 0.65 for u in centers))
        self.assertTrue(any(u < 0.35 for u in centers))
        self.assertIn("paths", right)

    def test_direct_walk_does_not_claim_the_centre_of_the_lot(self):
        from neighbourhood.avenue_access import stair_exit, point
        import shapely as sh

        with gzip.open(WORK / "fences/before.bin") as f:
            row = next(
                r
                for r in json.load(f)
                if r["name"].startswith("7473") and "Chateaubriand" in r["name"]
            )
        from neighbourhood.avenue_release import PUBLIC

        with gzip.open(PUBLIC / "district/district.bin") as f:
            district = json.load(f)
        walks = sh.STRtree([sh.Polygon(p[0], p[1:]) for p in district["walk"]])
        exit = stair_exit(row, walks)
        self.assertTrue(exit.contains(sh.Point(point(row, [-3.28, 0, 4.55]))))
        self.assertFalse(exit.contains(sh.Point(point(row, [-1.4, 0, 4.55]))))

    def test_missing_or_stale_review_blocks_publication(self):
        from neighbourhood.avenue_signoff import pending

        before = {"a": "stable", "b": "earlier"}
        candidate = {"a": "stable", "b": "changed", "c": "new"}
        self.assertEqual(pending(before, candidate, {}), ["b", "c"])
        self.assertEqual(
            pending(
                before, candidate, {"b": {"drawing": "earlier", "decision": "accept"}}
            ),
            ["b", "c"],
        )
        self.assertEqual(
            pending(
                before, candidate, {"b": {"drawing": "changed", "decision": "revise"}}
            ),
            ["b", "c"],
        )
        self.assertEqual(
            pending(
                before, candidate, {"b": {"drawing": "changed", "decision": "accept"}}
            ),
            ["c"],
        )

    def test_capture_matches_the_reviewed_district(self):
        from neighbourhood.avenue_review import digest

        folder = WORK / "grade/final"
        receipt = read(folder / "renders.json")
        self.assertEqual(
            receipt["facades"], digest(WORK / "grade/preview/district/facades.bin")
        )
        for k, v in read(folder / "answer.json").items():
            for suffix in ["", "-garden"]:
                name = f"{k}-{v['city']}{suffix}.png"
                self.assertEqual(
                    receipt["images"][name], digest(folder / "compare" / name)
                )

    def test_review_covers_actual_photos_and_both_viewer_layers(self):
        from neighbourhood.avenue_signoff import check, SIGNOFF

        before = gzip.compress(b"[]")
        after = (WORK / "grade/preview/district/facades.bin").read_bytes()
        decisions = read(SIGNOFF)
        self.assertEqual(check(before, after, decisions), [])
        decisions["7469"]["renders"] = {}
        decisions["7473"]["evidence"] = []
        self.assertEqual(check(before, after, decisions), ["7469", "7473"])

    def test_randomized_labels_change_neither_the_image_nor_its_layer(self):
        from neighbourhood.avenue_signoff import same_views

        images = {"site-A.png": "bare", "site-A-garden.png": "planted"}
        self.assertTrue(
            same_views(images, {"site-B.png": "bare", "site-B-garden.png": "planted"})
        )
        self.assertFalse(
            same_views(images, {"site-B.png": "planted", "site-B-garden.png": "bare"})
        )
