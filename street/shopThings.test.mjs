import assert from "node:assert/strict";
import test from "node:test";
import { postsIn, shopThings } from "./app/villeray/driving/shopThings.ts";
import { setOut } from "./app/villeray/terraces.ts";

const front = (seed, kind) => ({
  kind, name: "Café", known: false, civic: "1", seed, opening: [-4, 4, 0.1, 2.7],
  panes: [[-4, 0, 0.5, 2.6]], door: [0, 1, 0.1, 2.2], frame: "#222222", signed: true, busy: [],
});
const laid = (seed, kind) => {
  const all = [];
  setOut(front(seed, kind), { width: 6, taken: () => false, winter: false }, (shape, u, v, z, w, h, d) => all.push({ shape, u, v, z, w, h, d }));
  return all;
};
const seeds = Array.from({ length: 40 }, (_, i) => i * 17 + 1);

test("tables, chairs, tubs and stalls of a shop each give way for themselves, with all that is on them", () => {
  const seen = new Set();
  for (const kind of ["cafe", "fruit", "flowers", "hair"])
    for (const seed of seeds) {
      const parts = laid(seed, kind),
        things = shopThings(parts);
      assert.deepEqual(things.flatMap((t) => t.parts).sort((a, b) => a - b), parts.map((_, n) => n), "every part belongs to one thing");
      for (const { stuff, parts: own, room } of things) {
        seen.add(stuff);
        assert.ok(own.some((n) => parts[n].v < 0.1), `${stuff} stands on the ground`);
        if (stuff === "chair") assert.equal(own.length, 1);
        if (stuff === "bistro") assert.ok(room[1] - room[0] < 0.9 && !own.some((n) => parts[n].shape === "chair"));
      }
    }
  assert.deepEqual([...seen].sort(), ["bench", "bicycle", "bistro", "chair", "pots", "stall"].filter((s) => seen.has(s)));
  for (const s of ["bistro", "chair", "pots", "stall"]) assert.ok(seen.has(s), s);
});

test("posts fill the room of a long thing without a gap for a car", () => {
  const row = postsIn([0, 4.5, 0.1, 1]);
  assert.ok(row.length > 3);
  row.forEach(([u, z, r], i) => {
    assert.ok(u - r > -1e-9 && u + r < 4.5 + 1e-9 && Math.abs(z - 0.55) < 1e-9);
    if (i) assert.ok(u - row[i - 1][0] < 2 * r + 0.5);
  });
  assert.equal(postsIn([0, 0.4, 0, 0.4]).length, 1);
});
