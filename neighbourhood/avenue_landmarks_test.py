import json
import unittest

from neighbourhood.avenue_review import WORK


class LandmarkTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from neighbourhood.avenue_landmarks import prepare

        prepare([("7469", "7465"), ("7352", "7358")])

    def test_camera_geometry_and_sign(self):
        from neighbourhood.avenue_landmarks import triangulate
        import numpy as np

        for z in [-1.2, 0, 0.7]:
            a, b = (-7, 15), (8, 12)
            x1, x2 = [(2 * d - c * z) / (d - z) for c, d in (a, b)]
            self.assertAlmostEqual(
                triangulate(np.array([x1]), np.array([x2]), a, b)[0], z
            )

    def test_three_pairs_share_a_chain_and_keep_both_checks_out(self):
        from neighbourhood.avenue_landmarks import pairs, cameras

        rows = json.loads((WORK / "avenue.json").read_bytes())
        inventory = json.loads((WORK / "angles/inventory.json").read_bytes())
        links = dict(pairs(rows))
        for l, r in [("7342", "7352"), ("7352", "7358"), ("7358", "7364")]:
            self.assertEqual(links[l], r)
            train, check = cameras(l, r, inventory)
            self.assertEqual(check, {inventory[k]["check"] for k in (l, r)})
            self.assertFalse(train & check)
            self.assertEqual(
                train | check,
                set(inventory[l]["review"] + inventory[r]["review"]) | check,
            )

    def test_photos_recover_known_reverse_without_manual_marks(self):
        from neighbourhood.avenue_landmarks import measure

        result = measure("7469", "7465")
        self.assertGreaterEqual(len(result["used"]), 4)
        self.assertLess(result["photo"], -0.5)
        self.assertGreater(result["photo"], -1.6)

    def test_high_window_matches_exclude_the_projecting_entrance(self):
        from neighbourhood.avenue_landmarks import measure

        fit = measure("7352", "7358")
        self.assertTrue(fit["fit"])
        for vote in fit["fit"]:
            for side in vote["sides"]:
                self.assertTrue(all(max(p[1], p[3]) <= 242 for p in side["points"]))
        self.assertTrue(fit["lower"])

    def test_only_consistent_neighbours_can_move_a_wall(self):
        import gzip, math
        import shapely as sh
        from neighbourhood.avenue_landmarks import assess, joint, CACHE
        from neighbourhood.avenue_seams import recess, end_returns
        from neighbourhood.avenue_release import partition, PUBLIC

        chain = [
            json.loads((CACHE / f"{k}.json").read_bytes())
            for k in ["7342-7352", "7352-7358", "7358-7364"]
        ]
        self.assertFalse(assess(chain[0])["supported"])
        self.assertEqual(joint(chain[:2]), {})
        self.assertEqual(joint([chain[1], dict(chain[2], validation=[])]), {})
        result = joint(chain)
        self.assertEqual(list(result), ["7358"])
        self.assertTrue(0.23 < result["7358"]["recess"] < 0.45)
        for pair in chain:
            self.assertFalse(set(pair["checks"]) & set(result["7358"]["sources"]))
        rows = [
            d
            for d in json.loads((WORK / "avenue.json").read_bytes())
            if d["roof"] == 594
        ]
        district = json.loads(
            gzip.decompress((PUBLIC / "district/district.bin").read_bytes())
        )
        roof = next(f for f in district["buildings"] if f["id"] == 594)
        recess(rows, result)
        partition(rows, roof)
        for key in ("7352", "7358"):
            d = next(f for f in rows if f["name"].startswith(key))
            tip = end_returns(d, roof, rows)["a"]
            self.assertGreater(math.dist(d["a"], tip), 0.4)
            self.assertLess(sh.Polygon(d["upper"][0]).distance(sh.Point(tip)), 0.02)
            if key == "7358":
                self.assertAlmostEqual(
                    math.dist(d["survey"][1], d["b"]), result[key]["recess"]
                )
                self.assertLess(
                    sh.LineString([d["b"], tip])
                    .difference(sh.Polygon(d["upper"][0]).buffer(0.01))
                    .length,
                    0.02,
                )

    def test_review_shows_corresponding_points_on_both_cameras(self):
        from neighbourhood.avenue_landmarks import CACHE, evidence, W, H

        row = json.loads((CACHE / "7352-7358.json").read_bytes())
        image, ids = evidence(row)
        self.assertEqual(image.shape, (2 * H, W, 3))
        self.assertEqual(len(ids), 2)
        self.assertFalse(set(ids) & set(row["checks"]))
        for half in (image[:H], image[H:]):
            self.assertGreater((half[:, :, 2] != half[:, :, 0]).sum(), 20)
        self.assertIsNone(evidence(dict(row, fit=[])))
