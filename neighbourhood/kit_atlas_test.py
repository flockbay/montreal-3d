import unittest

from neighbourhood import kit_atlas as atlas


class Atlas(unittest.TestCase):
    def test_visible_warnings_keep_drafts_distinct_from_checked_facades(self):
        self.assertIn("1.35 m", atlas.warning(["no street door"]))
        self.assertIn("platform", atlas.warning(["unsupported upper door"]))
        self.assertIn("unverified", atlas.warning([]))

    def test_mutated_render_is_not_accepted(self):
        from neighbourhood import kit

        model = {"boxes": []}
        plan = {"openings": []}
        d = {
            "model": model,
            "plan": plan,
            "drawing": kit.signature(plan),
            "geometry": kit.signature(model),
        }
        atlas.verify(d)
        model["boxes"].append([2])
        with self.assertRaises(ValueError):
            atlas.verify(d)

    def test_envelope_and_route_warnings_never_call_a_one_storey_shell_complete(self):
        shell = {
            "issues": [],
            "height": 10.48,
            "plan": {"wall": [200, 296, 845, 800], "openings": []},
        }
        self.assertIn("height", atlas.cautions(shell))
        high = shell | {
            "plan": {
                "wall": [100, -274, 802, 790],
                "openings": [["glazed", 350, 160, 432, 409]],
                "decks": [[277, 800, 409, 1.4, "plain"]],
            }
        }
        self.assertIn("route", atlas.cautions(high))

    def test_height_overrun_is_reported_in_built_atlas(self):
        self.assertIn(
            "height",
            atlas.cautions(
                {
                    "height": 10.48,
                    "issues": [],
                    "plan": {"wall": [203, -437, 965, 838], "openings": []},
                }
            ),
        )
