import assert from "node:assert/strict";
import test from "node:test";
import { apart, lifted } from "./app/villeray/apart.ts";

const slab = (x, y, z, w, h, depth, look, turn = 0) => ({ x, y, z, w, h, depth, look, turn });
const front = (s) => s.z + s.depth / 2;

test("a plate in the plane of a wall comes out, and the wall stays", () => {
  const [wall, plate] = apart([slab(0, 0, 0, 5, 3, 0.2, "brick"), slab(1, 0, 0.05, 0.4, 0.2, 0.1, "steel")]);
  assert.equal(front(wall), 0.1);
  assert.ok(Math.abs(front(plate) - 0.1 - lifted) < 1e-9);
  // Its back, buried in the wall, stays where it was.
  assert.ok(Math.abs(plate.z - plate.depth / 2) < 1e-9);
});
test("the smaller one comes out, whichever was made first", () => {
  const [plate, wall] = apart([slab(1, 0, 0.05, 0.4, 0.2, 0.1, "steel"), slab(0, 0, 0, 5, 3, 0.2, "brick")]);
  assert.ok(front(plate) > front(wall));
});
test("each of several in one plane finds a depth of its own", () => {
  const made = apart([slab(0, 0, 0, 5, 3, 0.2, "a"), slab(0, 0, 0, 2, 2, 0.2, "b"), slab(0, 0, 0, 1, 1, 0.2, "c")]);
  const [a, b, c] = made.map(front);
  assert.ok(b - a > 0.001 && c - b > 0.001 && c - a < 0.01);
});
test("what does not overlap, looks the same or lies apart stays", () => {
  const before = [
    slab(0, 0, 0, 1, 1, 0.2, "a"),
    slab(1, 0, 0, 1, 1, 0.2, "b"),
    slab(0.2, 0, 0, 0.3, 0.3, 0.2, "a"),
    slab(0.1, 0, 0.01, 0.2, 0.2, 0.2, "c"),
  ];
  assert.deepEqual(apart(structuredClone(before)), before);
});
test("boxes of a turned wall come apart along that wall", () => {
  const turn = 0.6,
    out = 0.05;
  const [, plate] = apart([slab(0, 0, 0, 5, 3, 0.2, "brick", turn), slab(out * Math.sin(turn), 0, out * Math.cos(turn), 0.4, 0.2, 0.1, "steel", turn)]);
  assert.ok(Math.abs(Math.hypot(plate.x, plate.z) + plate.depth / 2 - 0.1 - lifted) < 1e-9);
});
test("without a look, two boxes always count as different", () => {
  const [a, b] = apart([slab(0, 0, 0, 5, 3, 0.2), slab(0, 0, 0, 1, 1, 0.2)]);
  assert.ok(front(b) > front(a));
});
