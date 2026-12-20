import unittest
from pathlib import Path

from neighbourhood.block_inventory import inventory


class InventoryTests(unittest.TestCase):
    def test_inputs(self):
        files = inventory(Path("."))
        self.assertEqual(len(files), len(set(files)))
        self.assertEqual(sum(p.suffix == ".jpg" for p in files), 145)
        self.assertTrue(all(p.suffix in (".jpg", ".json", ".txt") for p in files))
        self.assertNotIn(Path("runs/blocks/download.log"), files)
