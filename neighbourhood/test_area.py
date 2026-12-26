import os
import subprocess
import sys
import unittest

SHOW = "from neighbourhood import area as a; print(a.SLUG, a.E, a.N, a.MAP.relative_to(a.ROOT), a.PUBLIC.relative_to(a.ROOT))"


def run(**env):
    return subprocess.run([sys.executable, "-c", SHOW], capture_output=True, text=True, env={**os.environ, **env})


class Area(unittest.TestCase):
    def test_villeray_is_built_unless_another_is_named(self):
        env = {k: v for k, v in os.environ.items() if k != "AREA"}
        out = subprocess.run([sys.executable, "-c", SHOW], capture_output=True, text=True, env=env).stdout
        self.assertEqual(out.split(), ["villeray", "295300", "5045000", "data/Villeray.gpkg", "street/public"])

    def test_another_area_never_writes_over_villeray(self):
        out = run(AREA="petite-patrie").stdout.split()
        self.assertEqual(out[3:], ["runs/areas/petite-patrie/data/area.gpkg", "street/public/areas/petite-patrie"])

    def test_an_unknown_name_stops_the_build(self):
        self.assertIn("not in areas.json", run(AREA="atlantis").stderr)

    def test_a_folder_of_its_own_takes_everything_a_build_makes(self):
        show = "from neighbourhood import area as a; print(a.WORK, a.PUBLIC, a.DATA.relative_to(a.ROOT))"
        env = {**os.environ, "AREA": "villeray", "BUILD_FOLDER": "/tmp/try"}
        out = subprocess.run([sys.executable, "-c", show], capture_output=True, text=True, env=env).stdout
        self.assertEqual(out.split(), ["/tmp/try/work", "/tmp/try/public", "data"])

    def test_a_folder_of_its_own_holds_the_view_of_the_neighbours_too(self):
        show = "from neighbourhood import area as a; print(a.BESIDE)"
        env = {**os.environ, "AREA": "villeray", "BUILD_FOLDER": "/tmp/try"}
        out = subprocess.run([sys.executable, "-c", show], capture_output=True, text=True, env=env).stdout
        self.assertEqual(out.strip(), "/tmp/try/beside")

    def test_a_build_can_know_fewer_neighbours_than_are_listed(self):
        show = "from neighbourhood import area as a; print(*a.AREAS)"
        env = {**os.environ, "AREA": "villeray", "LISTED": "parc-extension villeray"}
        out = subprocess.run([sys.executable, "-c", show], capture_output=True, text=True, env=env).stdout
        self.assertEqual(out.split(), ["villeray", "parc-extension"])

    def test_notes_made_by_hand_in_villeray_stay_there(self):
        show = "from neighbourhood.area import hand; print(len(hand('cycling_seen.json', {})) > 0)"
        for slug, found in (("villeray", "True"), ("petite-patrie", "False")):
            env = {**os.environ, "AREA": slug}
            out = subprocess.run([sys.executable, "-c", show], capture_output=True, text=True, env=env).stdout
            self.assertEqual(out.strip(), found)

    def test_a_camera_stands_among_the_buildings_of_its_own_area(self):
        show = """
from neighbourhood import block_projection as p
from neighbourhood.area import E, N
at = {"lon": "-73.6", "lat": "45.54", "captured_at": "1", "computed_compass_angle": "0", "computed_rotation": "[1,1,1]", "camera_type": "spherical"}
(x, y, _), _ = p.camera(at)
print(round(x + E, 2), round(N - y, 2))
"""
        spots = [
            subprocess.run([sys.executable, "-c", show], capture_output=True, text=True, env={**os.environ, "AREA": slug}).stdout
            for slug in ("villeray", "petite-patrie")
        ]
        self.assertTrue(spots[0].strip())
        self.assertEqual(*spots)

    def test_the_photo_reader_takes_the_buildings_of_the_area(self):
        show = "from neighbourhood import blind_inputs as b; print(b.DISTRICT.relative_to(b.ROOT))"
        for slug, found in (("villeray", "runs/district"), ("petite-patrie", "runs/areas/petite-patrie/work")):
            env = {**os.environ, "AREA": slug}
            out = subprocess.run([sys.executable, "-c", show], capture_output=True, text=True, env=env).stdout
            self.assertEqual(out.strip(), found + "/public/district.json")


if __name__ == "__main__":
    unittest.main()
