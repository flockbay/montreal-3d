import os
import unittest

import cv2 as cv
import numpy as np

from neighbourhood import kit, kit_duplex


def views(center=590, span=199, blocked=False, doors=True):
    result = []
    for i, x in enumerate([1.0, 7.9]):
        image = np.full((1360, 1200, 3), [78, 84, 146], np.uint8)
        shift = [-40 * i, 5 * i]
        image[: 510 + shift[1]] = 230
        for y in (645, 938):
            for n in (-1, 0, 1):
                if not doors and n == 0:
                    continue
                w = 54 if n else 46
                u = center + span * n + shift[0]
                v = y + shift[1]
                cv.rectangle(
                    image,
                    (u - w, v),
                    (u + w, v + (156 if n else 216)),
                    (36, 29, 24),
                    -1,
                )
        if blocked and not i:
            image[:, : center + 77] = 124
        result.append(
            {
                "pose": [x, 2.4, 12],
                "id": str(i),
                "shift": shift,
                "image": image,
                "registered": True,
            }
        )
    return result


class DuplexTest(unittest.TestCase):
    def test_repeated_bays_recover_shifted_and_obscured_frontage(self):
        for c, s, blocked in [(590, 199, False), (385, 183, True)]:
            grid = kit_duplex.measure(5.0, views(c, s, blocked))
            self.assertIsNotNone(grid)
            self.assertAlmostEqual(grid["center"], c, delta=15)
            self.assertAlmostEqual(grid["span"], s, delta=12)
            np.testing.assert_allclose(grid["heads"], [245, 538], atol=12)
            self.assertAlmostEqual(grid["height"], 156, delta=12)

    def test_pair_of_windows_without_central_opening_abstains(self):
        self.assertIsNone(kit_duplex.measure(5, views(doors=False)))
        a, b = views()
        self.assertIsNone(kit_duplex.measure(5, [a, a]))
        self.assertIsNone(kit_duplex.measure(5, [a, b | {"registered": False}]))
        self.assertIsNone(kit_duplex.measure(12, [a, b]))

    def test_upper_double_door_is_two_openings_with_its_own_centre(self):
        pair = views()
        for v in pair:
            dx, dy = v["shift"]
            im = v["image"]
            cv.rectangle(
                im, (474 + dx, 645 + dy), (704 + dx, 861 + dy), (78, 84, 146), -1
            )
            for x in [532, 648]:
                cv.rectangle(
                    im,
                    (x + dx - 45, 645 + dy),
                    (x + dx + 45, 861 + dy),
                    (36, 29, 24),
                    -1,
                )
        plan = kit_duplex.draw(6.5, pair, 2, 7.5)
        self.assertEqual(len(plan["openings"]), 7)
        self.assertEqual(sum(o[0] == "glazed" for o in plan["openings"]), 2)
        self.assertIsNone(kit_duplex.draw(6.5, pair, 3, 7.5))
        kit.construct(plan, 6.5, {})

    def test_plain_window_rows_do_not_imply_two_door_leaves(self):
        plan = kit_duplex.draw(5, views(), 2, 7.5)
        self.assertEqual(len(plan["openings"]), 6)
        self.assertFalse(plan["decks"])
        self.assertTrue(
            all(
                plan["wall"][0] <= o[1] < o[3] <= plan["wall"][2]
                for o in plan["openings"]
            )
        )

    def test_one_measured_balcony_does_not_imply_a_second(self):
        from neighbourhood import block_architect as arch

        pair = views()
        for v in pair:
            u, y = arch.project(np.array([335, 738]), 450, 1.68, v["pose"], v["shift"])
            x, r = np.rint(u).astype(int)
            y = round(y + 400)
            cv.rectangle(v["image"], (x, y), (r, y + 18), (212, 212, 210), -1)
            for a in [x, r]:
                cv.line(v["image"], (a, y), (a, y - 95), (5, 5, 5), 6)
        plan = kit_duplex.draw(5, pair, 2, 7.5)
        self.assertEqual(len(plan["decks"]), 1)
        a, b, h, z, _ = plan["decks"][0]
        self.assertAlmostEqual(h, 450, delta=12)
        self.assertAlmostEqual(z, 1.68, delta=0.2)
        self.assertAlmostEqual(a, 335, delta=25)
        self.assertAlmostEqual(b, 738, delta=25)
        self.assertTrue(any(o[0] == "glazed" and o[4] == h for o in plan["openings"]))

    def test_unsupported_platform_behind_truck_is_withheld(self):
        from neighbourhood import kit_access, kit_district

        rows, _, _ = kit_access.inputs()
        row = rows["front-021"]
        plan = kit_duplex.draw(
            row["width"], kit_district.working("front-021", row), 2, row["height"]
        )
        self.assertEqual(len(plan["openings"]), 6)
        self.assertFalse(plan["decks"])

    def test_one_landing_can_take_a_stair_and_porch(self):
        from neighbourhood import kit_turn

        plan = kit_duplex.draw(5, views(), 2, 7.5)
        h = next(o[4] for o in plan["openings"] if o[0] == "glazed")
        deck = [350, 735, h, 1.45, "plain"]
        plan["decks"] = [deck]
        fit = {
            "side": "left",
            "flight": kit_turn.flight(deck, "left", 160, 255, 822, 20),
        }
        result = kit_turn.connect(plan, fit, 0)
        self.assertEqual(result["access"], "left")
        self.assertEqual(result["decks"][0][4], "access")
        self.assertEqual(result["decks"][1][4], "low")
        self.assertEqual(plan["decks"], [deck])
        kit.construct(result, 5, {})

    def test_only_three_duplex_grids_across_seven_two_storey_frontages(self):
        from neighbourhood import kit_duplex_trial as trial

        rows, results = trial.replay()
        self.assertEqual(len(rows), 7)
        self.assertEqual(sum(bool(r["plan"]) for r in results.values()), 3)
        self.assertEqual(len({r["reserved"] for r in rows.values()}), 6)
        for r in results.values():
            if r["plan"]:
                self.assertNotEqual(*r["geometry"])

    def test_stoop_follows_offset_ground_door_when_it_fits_inside_the_rail(self):
        from neighbourhood import kit_duplex_trial

        _, results = kit_duplex_trial.replay()
        p = results["front-019"]["plan"]
        door = next(o for o in p["openings"] if o[0] == "panel")
        self.assertEqual(p["entry"][0], (door[1] + door[3]) // 2)

    def test_fallback_is_audit_only_and_selected_by_viewing_angle(self):
        from neighbourhood import kit_duplex_check, kit_duplex_trial

        rows, _ = kit_duplex_trial.replay()
        for k in ["front-019", "front-021"]:
            ids = kit_duplex_check.order(k, rows[k])
            self.assertEqual(ids[:2], [rows[k]["reserved"], "1231739948081778"])
            self.assertFalse(set(ids) & set(rows[k]["face"]["candidate_ids"]))
        self.assertEqual(
            kit_duplex_check.order("front-008", rows["front-008"])[1],
            "1683767242173653",
        )

    @unittest.skipUnless(os.getenv("REPLAY_CROPS"), "Local panoramas required")
    def test_three_frozen_elevations_use_two_separate_check_images(self):
        from neighbourhood import kit_duplex_check

        cards = kit_duplex_check.cards()
        self.assertEqual(len(cards), 3)
        checks = [c["views"][0] for c in cards]
        self.assertEqual(len({v["id"] for v in checks}), 2)
        self.assertEqual(sum("pilot" in v for v in checks), 2)
        self.assertEqual(sum(len(c["failed"]) for c in cards), 1)
        self.assertEqual(sum(sum(c["counts"][1][:2]) for c in cards), 10)
        for c in cards:
            check, *work = c["views"]
            self.assertNotIn(check["id"], [v["id"] for v in work])
            self.assertEqual(sum(c["counts"][0][:2]), sum(c["counts"][1][:2]))
