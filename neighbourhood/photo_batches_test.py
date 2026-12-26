import unittest
from datetime import UTC, datetime

from neighbourhood import photo_batches as pb


def photo(month, camera="spherical"):
    return {"captured_at": str(int(datetime(2024, month, 15, 12, tzinfo=UTC).timestamp() * 1000)), "camera_type": camera}


def view(key, x, z=10):
    return {"id": key, "x": x, "z": z, "h": 2.4}


class PhotoBatchesTest(unittest.TestCase):
    def test_three_photos_without_leaves_keep_those_with_leaves_out(self):
        views = [view(f"s{i}", i * 1.5) for i in range(6)] + [view(f"w{i}", i * 2) for i in range(3)]
        records = {v["id"]: photo(7 if v["id"][0] == "s" else 1) for v in views}
        self.assertEqual({v["id"] for v in pb.chosen(views, records)}, {"w0", "w1", "w2"})

    def test_leaves_fill_up_where_too_few_photos_go_without(self):
        views = [view(f"s{i}", i * 1.5) for i in range(6)] + [view("w", 2)]
        records = {v["id"]: photo(7 if v["id"][0] == "s" else 1) for v in views}
        self.assertEqual(len(pb.chosen(views, records)), 7)

    def test_flat_photos_serve_where_no_panorama_does(self):
        views = [view("flat", 0), *(view(f"p{i}", i * 2) for i in range(4))]
        records = {v["id"]: photo(1, "perspective" if v["id"] == "flat" else "spherical") for v in views}
        self.assertNotIn("flat", {v["id"] for v in pb.chosen(views, records)})
        self.assertEqual([v["id"] for v in pb.chosen(views[:1], records)], ["flat"])

    def test_chosen_photos_come_from_the_middle_and_both_sides(self):
        views = [view(f"m{i}", i * 0.1) for i in range(20)] + [view(f"l{i}", -6 - i) for i in range(4)] + [view(f"r{i}", 6 + i) for i in range(4)]
        found = pb.spread(views, 12)
        self.assertEqual(len(found), 12)
        self.assertGreaterEqual(sum(v["x"] < -5 for v in found), 3)
        self.assertGreaterEqual(sum(v["x"] > 5 for v in found), 3)
        self.assertEqual(len({v["id"] for v in found}), 12)

    def test_neighbours_share_photos(self):
        views = [view("a", 0.2), view("b", -0.2)]
        self.assertEqual(pb.spread(views, 1, {"a"})[0]["id"], "a")
        self.assertEqual(pb.spread(views, 1, {"b"})[0]["id"], "b")

    def test_short_streets_stay_whole_and_long_ones_are_cut_by_number(self):
        names = [f"{n} rue A" for n in range(1, 31)] + [f"{n} rue B" for n in range(1, 31)] + [f"{n} rue C" for n in range(1, 101)]
        parts = list(pb.batches(names, 50))
        self.assertEqual(sorted(n for p in parts for n in p), sorted(names))
        for street in "AB":
            self.assertEqual(sum(any(n.endswith(street) for n in p) for p in parts), 1)
        self.assertLessEqual(max(map(len, parts)), 58)

    def test_fragments_of_one_front_count_together(self):
        def wall(a, b):
            return {"a": a, "b": b, "address": "1 rue A", "use": "residential", "projected": False}
        roof = {"id": 1, "h": 8, "faces": [wall([3, 0], [0, 0]), wall([6, 0], [3, 0])]}
        found = pb.homes([roof], {})
        self.assertEqual(len(found["1 rue A"]), 2)
        self.assertEqual(pb.homes([{**roof, "faces": roof["faces"][:1]}], {}), {})


if __name__ == "__main__":
    unittest.main()
