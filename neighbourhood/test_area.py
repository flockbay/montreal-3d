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


if __name__ == "__main__":
    unittest.main()
