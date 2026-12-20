import unittest

import numpy as np

from neighbourhood import block_road as align
from neighbourhood.block_targets import ROOT


class Road(unittest.TestCase):
    def test_boyer_ground_map(self):
        work = ROOT / "runs/blocks-older"
        rows = align.fronts(work, "rue Boyer")
        frame = align.street_frame(rows)
        self.assertAlmostEqual(np.linalg.det(frame), -1)
        roads = align.Roads()
        center = np.mean([r["a"] for r in rows], axis=0)
        tile = roads.tile(center, frame)
        self.assertGreater((tile > 0).sum(), 100)
        self.assertGreater((tile < 0).sum(), 1000)
        self.assertGreater((tile == 0).sum(), 1000)
        self.assertIn(-1, tile[:, tile.shape[1] // 2])
        self.assertIn(1, tile[:, tile.shape[1] // 2])

    def test_known_road_offset_recovered_at_a_real_intersection(self):
        work = ROOT / "runs/blocks-older"
        rows = align.fronts(work, "rue Boyer")
        frame = align.street_frame(rows)
        center = np.mean([r["a"] for r in rows], axis=0)
        roads = align.Roads()
        tile = roads.tile(center + 47 * frame[0], frame)
        y, x = np.array(tile.shape) // 2
        # Select a crop covering the cross street, displaced from the nominal station.
        observed = tile[y - 64 + 4 : y + 65 + 4, x - 64 - 45 : x + 65 - 45]
        score = align.scores(tile, observed)
        i, j = np.unravel_index(score.argmax(), score.shape)
        self.assertEqual((i - score.shape[0] // 2, j - score.shape[1] // 2), (4, -45))

    def test_crossing_can_be_seen_from_camera(self):
        work = ROOT / "runs/blocks-older"
        rows = align.fronts(work, "rue Boyer")
        axes = align.street_frame(rows)
        origin = np.mean([r["a"] for r in rows], axis=0)
        frames = align.walls.segment(work, rows, False)
        camera = min(
            frames,
            key=lambda f: abs(
                (np.array(align.walls.camera(f)[0][:2]) - origin) @ axes[0] - 36
            ),
        )
        observed = align.observation(work, camera, axes)
        self.assertEqual(observed.shape, (129, 129))
        self.assertLess(observed.min(), -0.5)
        self.assertGreater(observed.max(), 0.5)

    def test_real_opposing_stripes_anchor_separate_visits(self):
        for group, key, expected in [
            ("older", "352691487864507", 7),
            ("newer", "956322436295494", -10),
            ("newer", "918537743033465", None),
        ]:
            work = ROOT / ("runs/blocks-" + group)
            rows = align.fronts(work, "rue Boyer")
            meta = next(
                m for m in align.walls.segment(work, rows, False) if m["id"] == key
            )
            result = align.stripes(work, meta, align.street_frame(rows))
            if expected is None:
                self.assertIsNone(result)
            else:
                self.assertIsNotNone(result)
                self.assertLess(abs(result[0] - expected), 2)

    def test_alignment_requires_a_common_unambiguous_junction(self):
        base = align.ROOT / "runs"
        axes = align.street_frame(align.fronts(base / "blocks-older", "rue Boyer"))
        keys = ("352691487864507", "956322436295494")
        records = []
        for group, key in zip(("older", "newer"), keys, strict=True):
            folder = base / ("blocks-" + group)
            rows = align.fronts(folder, "rue Boyer")
            camera = next(
                m for m in align.walls.segment(folder, rows, False) if m["id"] == key
            )
            records.append(
                align.crossing_anchor(folder, camera, axes, align.intersections())
            )
        earlier, later = records
        self.assertTrue(abs(earlier["correction"][0]) < 3)
        self.assertLess(later["correction"][0], -15)
        delta = align.relative(earlier, later, axes)
        self.assertLess(delta @ axes[0], -14)
        self.assertLess(abs(delta @ axes[1]), 1)
        with self.assertRaises(ValueError):
            align.relative(earlier, {**later, "junction": [0, 0]}, axes)
