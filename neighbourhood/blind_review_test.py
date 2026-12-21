import subprocess
import sys
import unittest

import cv2 as cv
import numpy as np


class BlindReview(unittest.TestCase):
    def test_compiler_imports_no_address_studies(self):
        subprocess.run(
            [
                sys.executable,
                "-c",
                "from neighbourhood import kit_public; import sys; assert 'neighbourhood.kit' not in sys.modules and 'neighbourhood.kit_batch' not in sys.modules",
            ],
            check=True,
        )

    def test_working_set_excludes_identifiers_and_reserved_camera_on_other_lots(self):
        from neighbourhood.blind_review import working

        row = {
            "name": "foo",
            "id": "first",
            "roof": 42,
            "width": 8,
            "height": 7,
            "views": [{"id": "w"}],
            "reserved": {"id": "r"},
        }
        self.assertEqual(set(working([row])["first"]), {"width", "height", "views"})
        with self.assertRaises(ValueError):
            working([row, dict(row, id="other", views=[{"id": "r"}])])

    def test_real_mesh_and_photo_score(self):
        from neighbourhood.blind_review import compile_mesh, score

        p = {
            "wall": [200, 160, 1000, 860],
            "brick": "#992233",
            "cap": "#664433",
            "iron": "#333333",
            "trim": "#efefef",
            "stone": "#999999",
            "openings": [["sash", 260, 335, 380, 495]],
            "decks": [],
            "details": [],
        }
        d = compile_mesh(
            {"id": "a", "a": [4, 0], "b": [-4, 0], "width": 8, "roof": 1}, p
        )
        self.assertGreater(len(d["boxes"]), 1)
        img = np.full((360, 480, 3), 155, np.uint8)
        cv.rectangle(img, (138, 159), (174, 206), (42, 48, 46), -1)

        def compare(dx):
            return score(img, np.roll(img, dx, axis=1), 8, 7)

        self.assertGreater(compare(1), compare(25))
        self.assertIsNone(score(np.zeros_like(img), img, 8, 7))

    def test_ambiguous_or_isolated_vote_stays_at_baseline(self):
        from neighbourhood.blind_review import choose

        self.assertEqual(
            choose(
                [[0.4, 0.3, 0.3], [0.3, 0.8, 0.3]], [[0.4, 0.3, 0.3], [0.3, 0.8, 0.3]]
            ),
            0,
        )
        self.assertEqual(
            choose(
                [[0.4, 0.3, 0.3], [0.5, 0.4, 0.5]], [[0.4, 0.3, 0.3], [0.5, 0.4, 0.5]]
            ),
            1,
        )
        self.assertEqual(choose([[None], [0.8]], [[None], [0.8]]), 0)

    def test_score_includes_top_of_tall_camera_above_mapped_height(self):
        from neighbourhood.blind_review import score

        img = np.full((520, 480, 3), 155, np.uint8)
        cv.rectangle(img, (188, 127), (224, 146), (42, 48, 46), -1)
        self.assertEqual(score(img, img, 6, 7), 1.0)
        self.assertEqual(
            score(np.roll(img, 285, axis=0), np.roll(img, 285, axis=0), 6, 7), 1.0
        )

    def test_extra_edges_must_have_photographic_support(self):
        from neighbourhood.blind_review import choose

        scores = [[0.25, 0.3], [0.4, 0.42]]
        self.assertEqual(choose(scores, [[0.7, 0.68], [0.43, 0.44]]), 0)
        self.assertEqual(choose(scores, [[0.7, 0.68], [0.73, 0.72]]), 1)
