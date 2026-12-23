import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from neighbourhood import orthophoto


class Orthophoto(unittest.TestCase):
    def test_a_box_becomes_whole_pixels_of_the_sheet(self):
        self.assertEqual(orthophoto.pixels(orthophoto.DISTRICT), [39416, 35380, 61416, 54880])

    def test_a_shortened_sheet_ends_after_a_packet_header(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "sheet"
            path.write_bytes(b"a\xff\x92body\xff\x92more and more")
            head = orthophoto.beginning(path, 14)
        self.assertTrue(head.startswith(b"a\xff\x92body\xff\x92\x00\xff\x92\x00\xff\x92"))


if __name__ == "__main__":
    unittest.main()
