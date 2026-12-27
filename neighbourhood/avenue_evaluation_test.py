import gzip
import json
import unittest

from neighbourhood.avenue_review import read, WORK
from neighbourhood.avenue_signoff import FOLDER


class Evaluation(unittest.TestCase):
    def test_all_eligible_views_have_distinct_roles_and_valid_eyes(self):
        from neighbourhood.avenue_evaluation import cameras
        from neighbourhood.avenue_audit import inventory

        shots = cameras()
        self.assertEqual(set(shots), set(inventory()))
        for k, item in inventory().items():
            self.assertEqual(list(shots[k]["eyes"]), [*item["review"], item["check"]])
            self.assertEqual(shots[k]["reserved"], item["check"])
            self.assertTrue(all(z > 0 for _, _, z in shots[k]["eyes"].values()))

    def test_photo_grade_and_geometry_have_to_agree(self):
        from neighbourhood.avenue_evaluation import evaluate

        with gzip.open(FOLDER / "preview/district/facades.bin") as f:
            rows = json.load(f)
        plan = read(WORK / "provenance.json")["records"]["7477"]["plan"]
        row = next(r for r in rows if r.get("drive") and r["name"].startswith("7477"))
        self.assertFalse(evaluate(plan, row)["errors"])
        row["boxes"][row["path"]][1] += 1
        self.assertIn("raised entrance walk", evaluate(plan, row)["errors"])
        row["drive"][2] = 0
        self.assertIn("garage floor at street level", evaluate(plan, row)["errors"])
        plan.pop("garageGrade")
        self.assertIn("garage level needs evidence", evaluate(plan, row)["questions"])

    def test_balcony_with_no_outdoor_stair_needs_no_walk(self):
        from neighbourhood.avenue_evaluation import evaluate

        plan = dict(
            wall=[0, 0, 800, 900],
            openings=[["panel", 320, 130, 415, 330]],
            decks=[[280, 480, 330, 1.3, "plain"]],
        )
        result = evaluate(plan, {})
        self.assertFalse(result["errors"])
        self.assertEqual(result["doors"][0]["role"], "balcony")
        self.assertFalse(result["questions"])

    def test_release_requires_evidence_for_every_camera(self):
        from neighbourhood.avenue_signoff import check, SIGNOFF

        payload = (FOLDER / "preview/district/facades.bin").read_bytes()
        decisions = read(SIGNOFF)
        decisions["7477"]["comparison"] = "changed"
        self.assertIn("7477", check(payload, payload, decisions))

    def test_changed_render_with_same_drawing_triggers_review(self):
        from neighbourhood.avenue_signoff import check, SIGNOFF

        payload = (FOLDER / "preview/district/facades.bin").read_bytes()
        decisions = read(SIGNOFF)
        decisions["7477"]["renders"] = {}
        self.assertIn("7477", check(payload, payload, decisions))

    def test_review_packet_records_evidence_without_granting_approval(self):
        from neighbourhood.avenue_signoff import review_packet, SIGNOFF, check

        payload = (FOLDER / "preview/district/facades.bin").read_bytes()
        signed = read(SIGNOFF)
        del signed["7477"]
        queue = review_packet(payload, signed)
        self.assertEqual(list(queue), ["7477"])
        self.assertTrue(queue["7477"]["comparison"])
        self.assertEqual(queue["7477"]["decision"], "pending")
        self.assertEqual(check(payload, payload, signed | queue), ["7477"])
