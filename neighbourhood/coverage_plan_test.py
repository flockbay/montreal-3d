"""Local Mapillary metadata and district geometry integration checks."""

import unittest

from neighbourhood import coverage_plan as cp


@unittest.skipUnless(
    cp.TILE.is_file(), "requires the local Mapillary coverage snapshot"
)
class DroletCoverage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.report, cls.links = cp.plan()

    def test_scope_is_the_single_saved_tile(self):
        scope = self.report["scope"]
        self.assertEqual(scope["tile_flags"], 12997)
        self.assertAlmostEqual(scope["district_km2"], 5.674, places=3)
        self.assertAlmostEqual(scope["measured_km2"], 2.578, places=3)
        self.assertEqual(scope["district_fronts"], 9428)
        self.assertLess(len(self.links), scope["district_fronts"])
        self.assertEqual(
            len(self.links), len({(row["address"], row["roof"]) for row in self.links})
        )

    def test_remaining_tiles_account_for_unmeasured_fronts(self):
        scope = self.report["scope"]
        self.assertEqual(len(scope["missing_tiles"]), 6)
        self.assertEqual(scope["missing_tiles"]["14/4840/5858"], 1942)
        self.assertEqual(
            scope["unknown"], scope["tile_edge"] + sum(scope["missing_tiles"].values())
        )
        self.assertEqual(self.report["storage"]["candidate_outside_district"], 159)

    def test_front_facing_real_screened_view_is_retained(self):
        (home,) = [r for r in self.links if r["address"] == "7473–7477 rue Drolet"]
        self.assertIn("860792009375719", home["candidate_ids"])
        self.assertNotIn("860792009375719", home["frontal_ids"])
        self.assertIn("1242918966754150", home["frontal_ids"])
        self.assertTrue(home["two_stations"])
        self.assertEqual(self.report["drolet"]["comparable"], 48)
        self.assertEqual(self.report["drolet"]["screened_links"], 75)
        self.assertEqual(self.report["drolet"]["near"], 70)
        self.assertEqual(self.report["drolet"]["frontal"], 58)
        self.assertGreater(
            self.report["drolet"]["candidate"], self.report["drolet"]["frontal"]
        )
        self.assertTrue(
            all(set(r["candidate_ids"]) <= set(r["near_ids"]) for r in self.links)
        )

    def test_projection_matches_drolet_camera_metadata(self):
        check = self.report["drolet"]
        self.assertEqual(check["positions_checked"], 43)
        self.assertLess(check["max_coordinate_difference_m"], 0.51)
        self.assertLess(check["median_coordinate_difference_m"], 0.4)

    def test_storage_deduplicates_images_across_facades(self):
        n = len({key for row in self.links for key in row["candidate_ids"]})
        costs = self.report["storage"]
        self.assertEqual(n, costs["candidate_images"])
        self.assertLess(n, sum(len(r["candidate_ids"]) for r in self.links))
        self.assertEqual(costs["pilot_bytes"], 100298133)
        self.assertEqual(costs["pilot_images"], 43)
        self.assertEqual(costs["candidate_GB"], round(n * 100298133 / 43 / 1e9, 2))
