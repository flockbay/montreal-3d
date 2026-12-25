import unittest

import numpy as np

from neighbourhood.wall_textures import SIZE, SURFACES, draw, encode, figures


def linear(image):
    v = image / 255
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)


class Surfaces(unittest.TestCase):
    def test_every_surface_keeps_the_walls_own_colour(self):
        for name in SURFACES:
            image = encode(draw(name)[0])
            self.assertEqual(image.shape, (SIZE, SIZE, 3))
            for channel in linear(image).mean((0, 1)):
                self.assertAlmostEqual(channel, 0.5, delta=0.012, msg=name)

    def test_edges_meet_without_a_seam(self):
        for name in SURFACES:
            image = draw(name)[0].mean(2)
            for surface in (image, image.T):
                # A joint may fall on the edge, so compare with the strongest line inside.
                steps = np.abs(np.diff(surface, axis=0)).mean(axis=1)
                self.assertLess(np.abs(surface[0] - surface[-1]).mean(), 1.25 * steps.max(), name)

    def test_joints_lie_deeper_than_what_they_part(self):
        for name in SURFACES:
            colour, height = draw(name)
            self.assertEqual(height.shape, (SIZE, SIZE), name)
            self.assertGreater(height.std(), 0.02, name)
        height = draw("rough_brick")[1]
        self.assertLess(np.percentile(height, 10), 0.15)
        self.assertGreater(np.median(height), 0.6)

    def test_a_house_number_has_ten_figures(self):
        shapes, _ = figures()
        cells = [shapes[r * 170 : r * 170 + 170, c * 128 : c * 128 + 128, 0].mean() for r in range(3) for c in range(4)]
        self.assertTrue(min(cells[:10]) > 0.05 and max(cells[10:]) == 0)


if __name__ == "__main__":
    unittest.main()
