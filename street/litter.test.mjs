import { test } from "node:test";
import assert from "node:assert/strict";
import { litter } from "./app/villeray/litter.ts";

const box = (a, b, c, d) => [
  [
    [a, b],
    [c, b],
    [c, d],
    [a, d],
  ],
];
// A street along x: eight metres of road, then a walk on each side.
const street = {
  road: [box(-50, -4, 50, 4)],
  walk: [box(-50, 4, 50, 7), box(-50, -7, 50, -4)],
  heights: Array(513 * 449).fill(0),
};
const tree = { x: 0, z: 5.5, radius: 6, lost: 1 };

test("Fallen leaves lie around their tree and gather along the kerb", () => {
  const patches = litter(street)(tree, 4);
  assert.ok(patches.length > 40);
  for (const p of patches) assert.ok(Math.hypot(p.x - tree.x, p.z - tree.z) < 1.4 * tree.radius);
  const road = patches.filter((p) => Math.abs(p.z) < 4);
  assert.ok(road.filter((p) => p.z > 2.9).length > road.length * 0.5);
  for (const p of road) assert.ok(p.y < 0.03, `${p.y}`);
  for (const p of patches) if (Math.abs(p.z) > 4) assert.ok(p.y > 0.1);
});
test("The leaves on a roadway pile up within reach of a broom from the kerb", () => {
  const swept = litter(street)(tree, 4).filter((p) => Math.abs(p.z) < 4);
  assert.ok(swept.length > 14, `${swept.length}`);
  assert.ok(swept.filter((p) => p.z > 3.3).length > swept.length * 0.8);
});
test("A tree that lost more leaves has more of them around it", () => {
  const lay = litter(street);
  assert.deepEqual(lay(tree, 4), lay(tree, 4));
  assert.ok(lay({ ...tree, lost: 1.5 }, 4).length > lay({ ...tree, lost: 0.7 }, 4).length);
});
