import json
import unittest
from collections import Counter

import shapely as sh

from neighbourhood.district import OUT
from neighbourhood.level_export import approved, sections
from neighbourhood.roof_levels import DEST, world


class LevelExport(unittest.TestCase):
    def test_requires_measured_gain_over_both_reference_heights(self):
        self.assertFalse(approved({"levels": [0.3], "flat": [1], "served": [0.15]}))
        self.assertFalse(approved({"levels": [0.3], "flat": [0.32], "served": [0.7]}))
        self.assertTrue(approved({"levels": [0.3], "flat": [1], "served": [0.7]}))

    def test_drolet_preserves_footprint_and_each_address_and_front(self):
        data = json.loads((OUT / "district.json").read_text())
        proposals = json.loads((DEST / "proposals.json").read_text())
        for fid in (44, 50):
            source = next(b for b in data["buildings"] if b["id"] == fid)
            parts = sections(source, proposals[str(fid)])
            self.assertGreater(len(parts), 1)
            self.assertEqual(
                Counter(a for p in parts for a in p["addresses"]),
                Counter(source["addresses"]),
            )
            self.assertEqual(
                Counter(str(f) for p in parts for f in p["faces"]),
                Counter(map(str, source["faces"])),
            )
            polys = [world(p["rings"]) for p in parts]
            self.assertLess(
                sh.union_all(polys).symmetric_difference(world(source["rings"])).area,
                0.001,
            )
            self.assertLess(
                abs(sum(p.area for p in polys) - world(source["rings"]).area), 0.001
            )
            for p in parts:
                self.assertEqual(len(p["sites"]), len(p["addresses"]))
                self.assertEqual(p["id"], fid)

    def test_sections_take_colour_from_their_own_interior(self):
        import numpy as np
        from affine import Affine

        from neighbourhood.level_export import surface_colour

        tile = np.zeros((10, 20, 3), dtype=np.uint8)
        tile[:, :10] = [124, 102, 97]
        tile[:, 10:] = [184, 192, 201]
        transform = Affine.translation(0, 10) @ Affine.scale(1, -1)
        self.assertEqual(
            surface_colour(sh.box(0, 0, 10, 10), transform, tile), "#7c6661"
        )
        self.assertEqual(
            surface_colour(sh.box(10, 0, 20, 10), transform, tile), "#b8c0c9"
        )
        tile[:] = [0, 255, 0]
        self.assertIsNone(surface_colour(sh.box(0, 0, 10, 10), transform, tile))
