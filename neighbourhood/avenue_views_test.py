import unittest


class AvenueViewsTest(unittest.TestCase):
    def test_all_visible_cameras_are_kept_and_check_separated(self):
        from neighbourhood.avenue_views import catalogue

        records = catalogue()
        self.assertEqual(len(records), 53)
        for row in records.values():
            self.assertEqual(len(row["inventory"]), row["total"])
            self.assertNotIn(row["check"], row["review"])
        sample = records["7469"]
        self.assertGreater(len(sample["review"]), 10)
        self.assertIn("1355518841929900", sample["review"])
        self.assertIn("1078642113655381", sample["review"])
        self.assertEqual(sample["check"], "2951994478288243")
        self.assertIn("867775238825798", sample["review"])
        self.assertIn("2761307914073920", sample["review"])
        self.assertEqual(records["7300"]["check"], "2304887416539887")

    def test_reserved_views_have_separate_projection_files(self):
        from neighbourhood.avenue_views import projections, OUT
        import json

        records = json.loads((OUT / "inventory.json").read_text())
        for key, row in records.items():
            files = dict(projections(key, row))
            self.assertEqual(set(files), {*row["review"], row["check"]})
            self.assertEqual(files[row["check"]].parent, OUT.parent / "audit/check")
            for camera in row["review"]:
                self.assertEqual(files[camera].parent, OUT)
            self.assertTrue(all(file.is_file() for file in files.values()))
