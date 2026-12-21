import unittest

import numpy as np

from neighbourhood import blind_inputs as inputs


class MunicipalInputs(unittest.TestCase):
    def setUp(self):
        self.face = {"address": "100 rue Test", "a": [4, 0], "b": [-4, 0]}

    def test_longest_mapped_edge_for_each_civic_range(self):
        roof = {
            "id": 12,
            "h": 8,
            "faces": [
                dict(self.face, b=[0, 0]),
                self.face,
                dict(self.face, address="101 rue Test"),
                dict(self.face, address="100 rue Test Nord"),
            ],
        }
        rows = inputs.fronts([roof], "rue Test", 100, 100)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["width"], 8)
        self.assertEqual(rows[0]["height"], 8)
        self.assertNotIn("100", rows[0]["id"])

    def test_camera_split_is_global_and_order_independent(self):
        face = dict(self.face, width=8)
        poses = {str(i): [i, 10, 2.4] for i in range(-8, 10, 2)}
        poses["behind"] = [1, -10, 2]
        faces = [face, dict(face, a=[10, 0], b=[2, 0])]
        splits = inputs.split(faces, poses)
        self.assertEqual(splits, inputs.split(faces, dict(reversed(poses.items()))))
        working = {v["id"] for views, _ in splits for v in views}
        checks = {check["id"] for _, check in splits}
        self.assertFalse(working & checks)
        self.assertNotIn("behind", working | checks)
        for centre, (views, check) in zip((0, 6), splits, strict=True):
            self.assertGreaterEqual(len(views), 2)
            self.assertEqual(check["z"], 10)
            self.assertEqual(views[0]["x"], int(views[0]["id"]) - centre)

    def test_grade_and_centre_rays(self):
        xy, z = inputs.grid(dict(self.face, width=8))
        self.assertEqual(xy.shape, (480, 2))
        self.assertEqual(z.shape, (520, 1))
        np.testing.assert_allclose(xy[[120, 240, 360]], [[-4, 0], [0, 0], [4, 0]])
        self.assertEqual(z[476], 0)
        self.assertEqual(z[446], 1)

    def test_camera_evidence_cannot_be_reused_for_a_check(self):
        face = dict(self.face, width=8, id="a")
        with self.assertRaisesRegex(ValueError, "Insufficient cameras"):
            inputs.split([face], {"one": [0, 10, 2]})

    def test_split_audit_includes_candidates_outside_the_final_selection(self):
        import tempfile
        from pathlib import Path

        with tempfile.TemporaryDirectory(dir=inputs.ROOT) as tmp:
            p = Path(tmp) / "1.json"
            p.write_text("{}")
            initial = inputs.inventory_digest({"1": p})
            p.write_text('{"lon": -73}')
            self.assertNotEqual(initial, inputs.inventory_digest({"1": p}))
            self.assertEqual(initial["1"]["path"], str(p.relative_to(inputs.ROOT)))

    def test_registered_subset_matches_targets_and_excludes_cached_cameras(self):
        target = {"name": "100 rue Test", "roof": 2, "cameras": ["7", "8"]}
        registered = {
            "street": "rue Test",
            "targets": [target],
            "ids": ["7", "8"],
            "cached": ["1"],
        }
        self.assertEqual(inputs.allowed(registered, "rue Test", [target]), {"7", "8"})
        for change in [
            {"ids": ["7", "8", "9"]},
            {"cached": ["8"]},
            {"street": "rue Nord"},
            {"targets": [dict(target, roof=3)]},
        ]:
            with self.assertRaises(ValueError):
                inputs.allowed(registered | change, "rue Test", [target])

    def test_camera_selection_ignores_unregistered_files_and_rejects_missing_ids(self):
        import tempfile
        from pathlib import Path

        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / "1.json").write_text("Unreadable")
            (folder / "1.jpg").touch()
            with self.assertRaisesRegex(ValueError, "Missing registered"):
                list(inputs.metadata_files([folder], {"2"}))
            self.assertEqual(
                list(inputs.metadata_files([folder], {"1"})), [folder / "1.json"]
            )
