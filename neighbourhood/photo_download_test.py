import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from neighbourhood import photo_download as download
from neighbourhood.block_projection import camera, solved

ANSWER = {
    "id": "7", "captured_at": 1570202070000, "sequence": "s", "camera_type": "perspective",
    "creator": {"username": "someone", "id": "1"}, "computed_compass_angle": 289.15,
    "computed_rotation": [1.349, 0.9597, -0.9594], "camera_parameters": [0.5698, -0.0027, -0.005],
    "geometry": {"type": "Point", "coordinates": [-73.62, 45.53]},
    "computed_geometry": {"type": "Point", "coordinates": [-73.6201, 45.5392]}, "width": 3840, "height": 2160,
}


class Record(unittest.TestCase):
    def test_reads_like_the_saved_camera_records(self):
        found = download.record(ANSWER)
        self.assertEqual((found["lon"], found["lat"]), (-73.6201, 45.5392))
        self.assertEqual(json.loads(found["creator"])["username"], "someone")
        self.assertEqual(found["captured_at"], "1570202070000")
        self.assertTrue(solved(found))
        self.assertAlmostEqual(camera(found)[1], 289.15)

    def test_falls_back_to_the_recorded_place_of_an_unsolved_photo(self):
        found = download.record({k: v for k, v in ANSWER.items() if not k.startswith(("computed", "camera_p"))})
        self.assertEqual(found["lon"], -73.62)
        self.assertFalse(solved(found))


class Token(unittest.TestCase):
    def test_comes_from_the_environment_or_else_from_the_env_file(self):
        with tempfile.TemporaryDirectory() as folder, mock.patch.dict(os.environ):
            env = Path(folder) / ".env"
            env.write_text("OTHER=1\nMAPILLARY_KEY='from-file'\n")
            os.environ.pop(download.VARIABLE, None)
            self.assertEqual(download.token(env), "from-file")
            os.environ[download.VARIABLE] = "from-shell"
            self.assertEqual(download.token(env), "from-shell")


if __name__ == "__main__":
    unittest.main()
