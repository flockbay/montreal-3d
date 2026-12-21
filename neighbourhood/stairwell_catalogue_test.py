import json
import subprocess
import unittest
from pathlib import Path


class CatalogueTest(unittest.TestCase):
    def setUp(self):
        from neighbourhood.stairwell_catalogue import enhance

        self.enhance = enhance
        self.root = Path(__file__).resolve().parents[1]
        self.template = (self.root / "street/architect-study.html").read_text()

    def test_offline_gallery_has_a_single_comparison_and_part_picker(self):
        page = self.enhance(self.template)
        for selector in ['id="parts"', 'id="comparison"', 'id="part"', 'id="spec"']:
            self.assertEqual(page.count(selector), 1)
        script = page.split('<script type="module">')[1].split("</script>")[0]
        subprocess.run(
            ["node", "--input-type=module", "--check"],
            input=script,
            text=True,
            check=True,
        )
        with self.assertRaises(ValueError):
            self.enhance(page)

    def test_camera_frames_an_offset_part_and_respects_photo_edges(self):
        from neighbourhood.stairwell_catalogue import source

        script = (
            """
        import * as T from './street/node_modules/three/build/three.module.js';
        const camera = new T.PerspectiveCamera(40, 1, 0.1, 100);
        camera.position.z = 10;
        camera.updateMatrixWorld();
        """
            + source("js").split("// Catalogue controls")[0]
            + """
        const p = new T.Vector3(2.5,1.5,0.5);
        const orig = p.clone().project(camera);
        const crop = photoFrame([2, 1, 0, 3, 2, 1], camera);
        const close = camera.clone();
        cropCamera(close, crop);
        const projected = p.clone().project(close);
        if (Math.abs(projected.x - orig.x * crop.zoom - crop.x / 50) > 1e-6 ||
            Math.abs(projected.y - orig.y * crop.zoom + crop.y / 50) > 1e-6 ||
            projected.unproject(close).distanceTo(p) > 1e-6) throw Error('Misaligned photo');
        console.log(JSON.stringify([
          photoFrame([-1, -1, 0, 1, 1, 1], camera),
          photoFrame([2, 1, 0, 3, 2, 1], camera),
          photoFrame([-5, -5, 0, 5, 5, 1], camera),
        ]));
        """
        )
        central, offset, large = json.loads(
            subprocess.check_output(
                ["node", "--input-type=module"], input=script, text=True, cwd=self.root
            )
        )
        self.assertGreater(central["zoom"], 2)
        self.assertEqual((central["x"], central["y"]), (0, 0))
        self.assertLess(offset["x"], 0)
        self.assertGreater(offset["y"], 0)
        self.assertLessEqual(abs(offset["x"]), 50 * (offset["zoom"] - 1))
        self.assertEqual(large, {"zoom": 1, "x": 0, "y": 0})
