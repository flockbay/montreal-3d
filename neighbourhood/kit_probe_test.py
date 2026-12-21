import unittest

from neighbourhood import block_architect as arch
from neighbourhood import kit_probe


class ProbeTest(unittest.TestCase):
    def cameras(self, baseline):
        return [
            {"pose": [x, 2.4, d], "shift": [x * 3, -5], "registered": True}
            for x, d in [(-2, 16), (baseline - 2, 17)]
        ]

    def points(self, views):
        return [
            [u, v + 400]
            for u, v in (
                arch.project(300, 150, 1.45, c["pose"], c["shift"]) for c in views
            )
        ]

    def test_depth_accounts_for_offsets_and_obliqueness(self):
        views = self.cameras(11)
        result = kit_probe.stereo(views, self.points(views))
        self.assertAlmostEqual(result["projection"], 1.45, places=3)
        self.assertAlmostEqual(result["mismatch"], 0, places=3)
        self.assertGreater(result["baseline"], 0.5)

    def test_no_depth_without_clear_correspondence(self):
        views = self.cameras(0.2)
        self.assertIsNone(kit_probe.stereo(views, self.points(views)))
        views = self.cameras(12)
        points = self.points(views)
        self.assertIsNone(kit_probe.stereo(views, [None, points[1]]))
        points[1][1] += 30
        self.assertIsNone(kit_probe.stereo(views, points))
        views[0]["registered"] = False
        self.assertIsNone(kit_probe.stereo(views, self.points(views)))
