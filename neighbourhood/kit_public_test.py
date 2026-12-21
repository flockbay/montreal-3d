import json
import unittest

from neighbourhood import kit_public


class PublicFacades(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows, cls.sources = kit_public.export()

    def test_frozen_atlas(self):
        self.assertEqual(len(self.rows), 46)
        self.assertEqual(len({f["name"] for f in self.rows}), 46)
        self.assertEqual(sum(bool(f["flight"]) for f in self.rows), 24)
        self.assertEqual(sum("path" in f for f in self.rows), 18)
        self.assertEqual(sum(bool(f.get("projection")) for f in self.rows), 2)
        self.assertGreater(len(self.sources), 10)
        for f in self.rows:
            self.assertEqual(
                set(f) - {"projection", "path"},
                {
                    "name",
                    "roof",
                    "a",
                    "b",
                    "wall",
                    "boxes",
                    "rods",
                    "flight",
                    "brick",
                    "iron",
                    "height",
                },
            )
            self.assertTrue(all(len(b) == 7 and min(b[3:6]) > 0 for b in f["boxes"]))
            self.assertNotIn("data:", json.dumps(f))

    def test_local_frame(self):
        for f in self.rows:
            # The municipal edge runs from right to left in a street photo.
            # The cap is centred and the threshold datum is the local terrain.
            self.assertAlmostEqual(f["boxes"][0][0], 0, places=3)
            self.assertAlmostEqual(f["boxes"][1][1], 0.18, places=3)
            self.assertGreater(min(b[2] - b[5] / 2 for b in f["boxes"][1:]), -0.20)
            self.assertAlmostEqual(
                min(c[0] for c in f["wall"]), -max(c[1] for c in f["wall"]), places=3
            )
