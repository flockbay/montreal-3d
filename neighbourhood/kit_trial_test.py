import unittest

from neighbourhood import kit_trial as trial


class DrawingTest(unittest.TestCase):
    def test_door_cannot_be_matched_twice_or_count_as_window(self):
        truth = [
            ["wood", 0, 0, 100, 200],
            ["glazed", 105, 0, 205, 200],
            ["pair", 300, 0, 400, 120],
        ]
        found = [["dark", 12, 0, 191, 200], ["glazed", 300, 0, 400, 120]]
        score = trial.match(truth, found)
        self.assertEqual(
            (score["door"]["correct"], score["door"]["extra"], score["door"]["missed"]),
            (1, 1, 1),
        )
        self.assertEqual(score["window"]["missed"], 1)
        self.assertEqual(trial.match(truth, [])["door"]["missed"], 2)

    def test_camera_cannot_leak_across_addresses(self):
        rows = {
            "a": {"views": [{"id": "1"}, {"id": "2"}], "reserved": "3"},
            "b": {"views": [{"id": "3"}, {"id": "4"}], "reserved": "5"},
        }
        with self.assertRaises(ValueError):
            trial.check_rows(rows)
        rows["b"]["views"][0]["id"] = "6"
        trial.check_rows(rows)
        rows["a"]["views"][0]["id"] = "2"
        with self.assertRaises(ValueError):
            trial.check_rows(rows)

    def test_qa_boxes(self):
        import json
        from pathlib import Path

        from neighbourhood.block_architect import construct

        labels = json.loads(Path(__file__).with_name("kit_controls.json").read_text())
        for k, s in labels.items():
            plan = trial.control(s)
            model = construct(plan, 9)
            self.assertEqual(len(model["panels"]), len(s["openings"]), k)


class TrialTest(unittest.TestCase):
    def test_seal_covers_both_drawing_and_camera_split(self):

        from neighbourhood import kit

        rows = {"a": {"views": [{"id": "1"}, {"id": "2"}], "reserved": "3"}}
        plans = {"a": {"auto": None, "review": None}}
        frozen = {
            "source": kit.signature(rows),
            "results": plans,
            "signature": kit.signature(plans),
        }
        self.assertEqual(trial.verify(rows, frozen), plans)
        plans["a"]["review"] = {}
        with self.assertRaises(ValueError):
            trial.verify(rows, frozen)
        plans["a"]["review"] = None
        rows["a"]["reserved"] = "4"
        with self.assertRaises(ValueError):
            trial.verify(rows, frozen)

    def test_deck_attachment_preserves_entry(self):
        plan = {
            "decks": [
                [250, 650, 102, 1.5, "plain"],
                [250, 650, 423, 1.6, "plain"],
                [200, 710, 740, 1, "low"],
            ],
            "flight": [19, 90, [[650, 423, 75], [840, 860, 400]]],
        }
        pieces = {"slabs": [{"deck": [266, 635, 413, 1.45, "plain"]}]}
        trial.assemble(plan, pieces)
        self.assertEqual(plan["decks"][1], pieces["slabs"][0]["deck"])
        self.assertEqual(plan["decks"][2], [200, 710, 740, 1, "low"])
        self.assertEqual(plan["flight"][2][0][:2], [635, 413])
        self.assertEqual(plan["flight"][2][-1], [840, 860, 400])
        with self.assertRaises(ValueError):
            trial.assemble(plan, {"slabs": [{"deck": [224, 500, 740, 1.3, "plain"]}]})

    def test_right_stair_has_no_barrier_across_the_landing(self):
        from neighbourhood.block_architect import construct

        plan = {
            "decks": [[250, 650, 102, 1.5, "access"]],
            "wall": [200, 0, 800, 860],
            "openings": [],
            "access": "right",
            "brick": "#abcdef",
            "trim": "#abcdef",
            "iron": "#abcdef",
            "stone": "#abcdef",
        }
        rods = construct(plan, 6)["rods"]
        rails = [a[0] for a, b, *_ in rods if a[0] == b[0] and a[2] != b[2]]
        self.assertIn(0.54, rails)
        self.assertNotIn(4.46, rails)

    def test_automatic_results_include_abstentions_in_totals(self):
        from neighbourhood.kit_crosscheck import counts

        reference = {"openings": [["wood", 200, 400, 295, 600]]}
        rows = {
            "a": {"auto": None, "review": reference},
            "b": {"auto": reference, "review": reference},
            "c": {"auto": None, "review": None},
        }
        self.assertEqual(
            counts(rows, "auto")["door"], {"correct": 1, "extra": 0, "missed": 1}
        )

    def test_check_requires_frozen_geometry(self):
        from neighbourhood.kit_crosscheck import reconstruct

        row = {"width": 8, "height": 10}
        result = {
            "auto": None,
            "review": None,
            "library": {},
            "parts": {},
            "geometry": "wrong",
        }
        with self.assertRaises(ValueError):
            reconstruct(row, result)

    def test_depth_comparison_preserves_other_dimensions(self):
        from neighbourhood.kit_crosscheck import slab_errors

        view = {"pose": [0, 2.4, 12], "shift": [0, 0], "registered": True}
        self.assertEqual(
            slab_errors(
                view, 8, [{"deck": [300, 600, 520, 2, "plain"]}], [[320, 900], None]
            )[0][1],
            0,
        )
        view["registered"] = False
        self.assertEqual(
            slab_errors(
                view, 8, [{"deck": [300, 600, 520, 2, "plain"]}], [[320, 900], None]
            ),
            [],
        )

    def test_preview_pairs_only_compatible_references(self):
        from neighbourhood.kit_crosscheck import baseline

        row = {"auto": None, "review": None, "parts": {}, "library": {}}
        control = {"auto": None, "review": {"openings": []}, "parts": {}, "library": {}}
        with self.assertRaises(ValueError):
            baseline({}, row, control)
