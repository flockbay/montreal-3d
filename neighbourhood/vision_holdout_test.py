import unittest

from neighbourhood.vision_holdout import select


def block(street, first, seq):
    ids = [f"{street}{n}" for n in range(4)]
    photos = {k: {"sequence": n % seq} for n, k in enumerate(ids)}
    rows = [
        {
            "address": f"{i} {street}",
            "roof": i,
            "candidate_ids": ids,
            "frontal_ids": ids,
        }
        for i in range(first, first + 12)
    ]
    return rows, photos


class Holdout(unittest.TestCase):
    def test_prefer_diverse_passes(self):
        rows, a = block("one", 7100, 1)
        other, b = block("two", 7200, 2)
        self.assertEqual(select(rows + other, a | b, set()), ("two", 7200))

    def test_prior_camera_disqualifies_whole_street(self):
        rows, p = block("one", 7100, 1)
        with self.assertRaises(ValueError):
            select(
                [*rows, dict(rows[0], address="7300 one", candidate_ids=["seen"])],
                p,
                {"seen"},
            )

    def test_sparse_address_cannot_be_dropped(self):
        rows, p = block("one", 7100, 1)
        with self.assertRaises(ValueError):
            select([*rows, dict(rows[0], address="7177 one", frontal_ids=[])], p, set())

    def test_replacement_payload_and_changed_camera_split_are_rejected(self):
        from neighbourhood.vision_holdout import verify

        seal = {"links": {"a": "b"}, "jpeg": {"k": "first"}}
        verify(seal, dict(seal))
        for field in seal:
            with self.assertRaises(ValueError):
                verify(seal, {**seal, field: {}})

    def test_missing_originals_block_freeze(self):
        from pathlib import Path
        from tempfile import TemporaryDirectory

        from neighbourhood.vision_holdout import fingerprint

        with TemporaryDirectory() as folder, self.assertRaises(ValueError):
            fingerprint({"ids": ["unavailable"]}, Path(folder))

    def test_three_digit_addresses_cannot_enter_a_four_digit_cohort(self):
        rows, p = block("one", 710, 1)
        for i, row in enumerate(rows):
            row["address"] = f"{710 + i // 2}{'A' if i % 2 else 'B'} one"
        with self.assertRaises(ValueError):
            select(rows, p, set())
