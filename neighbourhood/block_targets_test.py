import unittest

from neighbourhood import block_targets as blocks


class BatchTests(unittest.TestCase):
    def test_first_sample(self):
        rows = blocks.targets()
        self.assertEqual(len(rows), 193)
        self.assertEqual(len({r["address"] for r in rows}), len(rows))
        for row in rows:
            self.assertGreater(len(row["candidate_ids"]), 0)
            self.assertNotIn("Drolet", row["address"])
            self.assertGreater(row["h"], 0)
        self.assertLessEqual(len({k for r in rows for k in r["candidate_ids"]}), 60)

    def test_holdout(self):
        rows = blocks.targets(check=True)
        base = blocks.targets()
        self.assertEqual([r["address"] for r in rows], [r["address"] for r in base])
        self.assertFalse(
            {k for r in rows for k in r["candidate_ids"]}
            & {k for r in base for k in r["candidate_ids"]}
        )
        self.assertGreater(sum(bool(r["candidate_ids"]) for r in rows), 170)

    def test_second_pass_keeps_the_check_images_out(self):
        sparse = blocks.targets()
        reserved = blocks.targets(check=True)
        more = blocks.dense(sparse, reserved)

        def ids(rows):
            return {k for r in rows for k in r["candidate_ids"]}

        self.assertFalse(ids(more) & ids(reserved))
        self.assertTrue(ids(sparse) < ids(more))
        self.assertLessEqual(len(ids(more) - ids(sparse)), len(ids(sparse)))
        self.assertTrue(
            all(
                set(a["candidate_ids"]) <= set(b["candidate_ids"])
                for a, b in zip(sparse, more, strict=True)
            )
        )
