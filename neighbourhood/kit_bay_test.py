import unittest

from neighbourhood import kit_bay as kb
from neighbourhood import kit_district as dk


@unittest.skipUnless(
    (dk.DIST / "vi1855-0.jpg").is_file(), "Private working crops required"
)
class BayTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = dk.examples()
        cls.parts = dk.library()

    def test_glass_blocks(self):
        self.compare("sd7497")

    def test_asymmetric(self):
        self.compare("vi1855")

    def compare(self, key):
        r = self.rows[key]
        source = self.parts[key]["bay"]
        result = kb.fit(r["width"], dk.working(key, r), r["height"])
        self.assertIsNotNone(result)
        self.assertEqual(result["columns"], source["columns"])
        self.assertEqual(result["material"], source["material"])
        for x, y in zip(result["opening"], source["opening"], strict=True):
            self.assertLess(abs(x - y), 15)
        for x, y in zip(result["levels"], source["levels"], strict=True):
            self.assertLess(abs(x - y), 0.025)

    def test_missing_camera(self):
        r = self.rows["vi1855"]
        a, b = dk.working("vi1855", r)
        for views in (
            [a],
            [a, a],
            [a, b | {"registered": False}],
            [a, b | {"image": b["image"][:-10]}],
        ):
            self.assertIsNone(kb.fit(r["width"], views))

    def test_other_cases(self):
        for k, r in self.rows.items():
            if "bay" not in self.parts[k]:
                with self.subTest(key=k):
                    self.assertIsNone(kb.fit(r["width"], dk.working(k, r)))

    def test_camera_perturbations(self):
        import cv2 as cv

        for key in ("sd7497", "vi1855"):
            row = self.rows[key]
            a, b = dk.working(key, row)
            for delta in (-5, 5):
                shifted = b | {"shift": [b["shift"][0] + delta, b["shift"][1]]}
                with self.subTest(key=key, offset=delta):
                    self.assertIsNotNone(kb.fit(row["width"], [a, shifted]))
            for gain in (0.85, 1.1):
                darker = [
                    v
                    | {
                        "image": cv.convertScaleAbs(
                            v["image"], alpha=gain, beta=7 if gain < 1 else -8
                        )
                    }
                    for v in (a, b)
                ]
                with self.subTest(key=key, gain=gain):
                    self.assertIsNotNone(kb.fit(row["width"], darker))

    def test_avenue_collateral(self):
        from neighbourhood import block_avenue, kit

        for key, row in block_avenue.frozen().items():
            with self.subTest(key=key):
                self.assertIsNone(kb.fit(row["width"], kit.working(key, row)))

    def test_blank_side_rejected(self):
        import numpy as np

        for key in ("vi1855", "sd7497"):
            row = self.rows[key]
            a, b = dk.working(key, row)
            blank = b | {"image": np.zeros_like(b["image"])}
            self.assertIsNone(kb.fit(row["width"], [a, blank]))
