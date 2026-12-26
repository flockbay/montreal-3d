import json
import unittest

from neighbourhood import ready
from neighbourhood.area import AREAS, ROOT


class ReadyTest(unittest.TestCase):
    def test_reports_what_is_missing_with_the_way_to_get_it(self):
        found = [ready.Need("build", "uv", True, "install uv"), ready.Need("photos", "a key", False, "write it in .env")]
        lines, left = ready.told(found)
        self.assertEqual(left, 1)
        self.assertIn("missing  a key: write it in .env", lines)
        self.assertIn("ok       uv", lines)
        self.assertNotIn("install uv", "\n".join(lines))

    def test_versions_compare_by_number(self):
        self.assertTrue(ready.recent("v24.22.1", (22, 18)))
        self.assertFalse(ready.recent("v22.9.0", (22, 18)))
        self.assertFalse(ready.recent("", (22, 18)))

    def test_everyone_who_claims_claims_a_listed_area_other_than_the_first(self):
        claims = json.loads((ROOT / "neighbourhood/claims.json").read_text())
        self.assertLessEqual(set(claims), set(list(AREAS)[1:]))
        self.assertTrue(all(set(c) == {"by", "since"} for c in claims.values()))


if __name__ == "__main__":
    unittest.main()
