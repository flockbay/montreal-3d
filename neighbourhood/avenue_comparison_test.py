import unittest
from neighbourhood.avenue_comparison import comparisons


class Comparison(unittest.TestCase):
    def test_private_pairs_have_valid_earlier_vote_and_final_cameras(self):
        rows = comparisons()
        self.assertEqual(len(rows), 53)
        shop = next(row for row in rows if row["stop"] == 98)
        self.assertGreaterEqual(len(shop["images"]), 2)
        self.assertEqual([row["stop"] for row in rows], list(range(47, 100)))
        from neighbourhood.avenue_review import WORK, read

        overlap = read(WORK / "overlaps.json")
        for row in rows:
            self.assertIn(
                row["verdict"], {"Base model", "Municipal model", "Tie", "Unclear"}
            )
            self.assertEqual(
                row["overlap"], bool(overlap.get(row["name"], {}).get("review"))
            )
            self.assertEqual(len(row["angles"]), len(row["geometry"]))
        for r in rows:
            self.assertNotEqual(r["old"], r["city"])
            for path in [r["old"], r["city"], *r["images"]]:
                self.assertTrue(path.startswith("file:///"))

    def test_full_review_links_all_working_angles(self):
        row = next(r for r in comparisons() if r["name"].startswith("7469"))
        self.assertGreater(len(row["angles"]), 10)
        self.assertTrue(all("2951994478288243" not in uri for uri in row["angles"]))

    def test_garden_and_unobstructed_renders_are_available(self):
        from pathlib import Path
        from urllib.parse import urlparse

        row = next(r for r in comparisons() if r["name"].startswith("7469"))

        def load(key):
            return Path(urlparse(row[key]).path).read_bytes()

        self.assertNotEqual(load("city"), load("bare"))
        self.assertNotEqual(load("city"), load("prior"))

    def test_measured_wall_links_and_adjustment_are_both_visible(self):
        rows = {r["name"][:4]: r for r in comparisons()}
        self.assertEqual(len(rows["7358"]["pairs"]), 2)
        self.assertEqual(len(rows["7490"]["pairs"]), 0)
        self.assertTrue(
            all(e["example"].startswith("file:///") for e in rows["7358"]["pairs"])
        )
        self.assertTrue(all(e["supported"] for e in rows["7358"]["pairs"]))
        self.assertGreater(rows["7358"]["recess"], 0.2)

    def test_garden_comparison_separates_raw_runs_and_release(self):
        rows = {r["name"][:4]: r for r in comparisons()}
        pilot = rows["7469"]["yard"]
        self.assertEqual(len(pilot["images"]), 29)
        self.assertEqual(len(pilot["beds"]), 2)
        self.assertTrue(pilot["automatic"].endswith("/automatic.png"))
        self.assertFalse(pilot["applied"])
        self.assertTrue(0 <= pilot["overlap"]["beds"]["iou"] <= 1)
        self.assertTrue(rows["7437"]["yard"]["applied"])
        self.assertNotEqual(rows["7437"]["previous"], rows["7437"]["city"])

    def test_joint_plan_and_site_comparison(self):
        rows = {r["name"][:4]: r for r in comparisons()}
        self.assertTrue(all("fit" in r["yard"] for r in rows.values()))
        trial = rows["7469"]["yard"]
        self.assertTrue(trial["preview"].endswith("/pilot.png"))
        self.assertEqual(len(trial["fit"]["routes"]), 2)
        self.assertTrue(rows["7397"]["yard"]["connection"])
        self.assertNotEqual(rows["7397"]["previous"], rows["7397"]["city"])

    def test_approaches_that_overrun_the_sidewalk_are_flagged(self):
        rows = {r["name"][:4]: r for r in comparisons()}
        self.assertLess(rows["7462"]["yard"]["fit"]["access"][0]["clearance"], -0.9)
        self.assertTrue(rows["7462"]["yard"]["checkPhoto"].endswith(".jpg"))

    def test_review_shows_the_published_candidate_and_preceding_drawing(self):
        for row in comparisons():
            if row["name"][:4] in {"7469", "7473"}:
                self.assertIn("/audit/final/", row["previous"])
                self.assertIn("/grade/final/", row["city"])
                self.assertTrue(row["yard"]["signoff"])
                self.assertIn("/angles/", row["images"][0])
                self.assertTrue(row["images"][0] in row["angles"])

    def test_reserve_and_published_versions_are_distinct(self):
        for row in comparisons():
            self.assertIn("/audit/check/", row["yard"]["reserved"])
            self.assertIn("/grade/final/", row["city"])
            self.assertIn("/audit/final/", row["previous"])
            self.assertTrue(row["yard"]["signoff"])
